<script setup lang="ts">
import { computed, h, onBeforeUnmount, ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { type ColumnDef } from '@tanstack/vue-table'
import { FileText, Plus, X } from 'lucide-vue-next'
import { useAppStore } from '~/stores/app'
import { useServerTableQuery } from '~/composables/useServerTableQuery'
import {
  useApiClient,
  type CreateDepartmentRequest,
  type Department,
  type PaginatedDepartments,
  type PaginationMeta,
} from '~/composables/useApiClient'
import type {
  ServerTablePreset,
  ServerTableTab,
} from '~/components/ui/ServerDataTable.vue'
import UiBadge from '~/components/ui/Badge.vue'

type DepartmentStatus = NonNullable<CreateDepartmentRequest['status']>

const { t } = useI18n()
const appStore = useAppStore()
const api = useApiClient()

const tableQuery = useServerTableQuery({
  tab: 'all',
  dept: 'all',
  q: '',
  page: 1,
  pageSize: 20,
  sortBy: 'created_at',
  sortDir: 'asc',
})

const { data, isLoading, isError, refetch } = useQuery<PaginatedDepartments>({
  queryKey: ['departments', tableQuery.apiQueryParams, () => appStore.activeCompanyId],
  queryFn: async () => {
    const qState = tableQuery.state.value
    const { data: payload, error } = await api.GET('/api/v1/departments', {
      params: {
        query: {
          tab: qState.tab,
          dept: qState.dept,
          q: qState.q || undefined,
          page: qState.page,
          pageSize: qState.pageSize,
          sortBy: qState.sortBy,
          sortDir: qState.sortDir,
        },
      },
    })
    if (error || !payload) {
      throw new Error(error?.error.message ?? 'Failed to fetch departments')
    }
    return payload
  },
})

const tableRows = computed<Department[]>(() => data.value?.data ?? [])
const tableMeta = computed<PaginationMeta>(
  () =>
    data.value?.meta ?? {
      page: tableQuery.state.value.page,
      pageSize: tableQuery.state.value.pageSize,
      total: 0,
      totalPages: 1,
      tabCounts: {},
      aggregates: {},
    },
)

const departmentTabs = computed<ServerTableTab[]>(() => [
  { id: 'all', label: t('table.tabs.all'), countKey: 'all' },
  { id: 'ACTIVE', label: t('table.tabs.active'), countKey: 'ACTIVE' },
  { id: 'INACTIVE', label: t('table.tabs.inactive'), countKey: 'INACTIVE' },
  { id: 'ARCHIVED', label: t('table.tabs.archived'), countKey: 'ARCHIVED' },
])

const departmentPresets = computed<ServerTablePreset[]>(() => [
  {
    id: 'all',
    label: t('table.tabs.all'),
    patch: { tab: 'all', sortBy: 'created_at', sortDir: 'asc' },
  },
  {
    id: 'activeAlpha',
    label: t('table.presets.activeAlpha'),
    patch: { tab: 'ACTIVE', sortBy: 'name', sortDir: 'asc' },
  },
  {
    id: 'latestUpdated',
    label: t('table.presets.latestUpdated'),
    patch: { tab: 'all', sortBy: 'created_at', sortDir: 'desc' },
  },
])

function statusBadgeVariant(status: Department['status']): 'success' | 'warning' | 'default' {
  if (status === 'ACTIVE') return 'success'
  if (status === 'INACTIVE') return 'warning'
  return 'default'
}

const columns = computed<ColumnDef<Department, unknown>[]>(() => [
  {
    id: 'code',
    accessorKey: 'code',
    header: () => t('table.columns.code'),
    cell: ({ row }) =>
      h('span', { class: 'font-mono text-xs font-semibold tabular-nums' }, row.original.code),
  },
  {
    id: 'name',
    accessorKey: 'name',
    header: () => t('table.columns.name'),
    cell: ({ row }) =>
      h('span', { class: 'font-medium text-[var(--jl-text)]' }, row.original.name),
  },
  {
    id: 'status',
    accessorKey: 'status',
    header: () => t('table.columns.status'),
    cell: ({ row }) =>
      h(
        UiBadge,
        { variant: statusBadgeVariant(row.original.status) },
        () => row.original.status,
      ),
  },
  {
    id: 'created_at',
    accessorKey: 'created_at',
    header: () => t('table.columns.updatedAt'),
    cell: ({ row }) =>
      h(
        'span',
        { class: 'text-xs text-[var(--jl-text-subtle)] tabular-nums' },
        new Date(row.original.updated_at).toLocaleDateString(),
      ),
  },
])

const createOpen = ref(false)
const createCode = ref('')
const createName = ref('')
const createStatus = ref<DepartmentStatus>('ACTIVE')
const createSubmitting = ref(false)
const createError = ref<string | null>(null)
const createSuccess = ref<string | null>(null)

function openCreateForm(): void {
  createOpen.value = true
  createError.value = null
  createSuccess.value = null
}

function closeCreateForm(): void {
  createOpen.value = false
  createError.value = null
}

async function handleCreateDepartment(): Promise<void> {
  createError.value = null
  createSuccess.value = null
  const code = createCode.value.trim()
  const name = createName.value.trim()
  if (!code || !name) {
    createError.value = t('overview.newDepartment.errorRequired')
    return
  }

  createSubmitting.value = true
  try {
    const { data: payload, error } = await api.POST('/api/v1/departments', {
      body: {
        code,
        name,
        status: createStatus.value,
      },
    })
    if (error || !payload) {
      createError.value = error?.error.message ?? t('table.error')
      return
    }
    createCode.value = ''
    createName.value = ''
    createStatus.value = 'ACTIVE'
    createOpen.value = false
    createSuccess.value = t('overview.newDepartment.success')
    await refetch()
  } catch {
    createError.value = t('table.error')
  } finally {
    createSubmitting.value = false
  }
}

const drawerOpen = ref(false)
const selectedRow = ref<Department | null>(null)
const detailLoading = ref(false)
const detailError = ref<string | null>(null)
const latestDetailRequestId = ref(0)
const pdfUrl = ref<string | null>(null)
const pdfLoading = ref(false)
const pdfError = ref<string | null>(null)

async function handleRowClick(row: Department): Promise<void> {
  selectedRow.value = row
  drawerOpen.value = true
  detailError.value = null
  detailLoading.value = true
  const requestId = ++latestDetailRequestId.value

  try {
    const { data: payload, error } = await api.GET('/api/v1/departments/{id}', {
      params: {
        path: {
          id: row.id,
        },
      },
    })
    if (requestId !== latestDetailRequestId.value) return
    if (error || !payload) {
      detailError.value = error?.error.message ?? t('table.error')
      return
    }
    selectedRow.value = payload.data
  } catch {
    if (requestId !== latestDetailRequestId.value) return
    detailError.value = t('table.error')
  } finally {
    if (requestId === latestDetailRequestId.value) {
      detailLoading.value = false
    }
  }
}

async function generateKhmerPdfPreview(): Promise<void> {
  pdfLoading.value = true
  pdfError.value = null
  try {
    const { data: blob, error } = await api.POST('/api/v1/exports/khmer-pdf-preview', {
      body: {
        departmentName: selectedRow.value?.name ?? appStore.activeCompany.name,
        voucherNumber: 'JL-M0-PREVIEW-001',
        payeeName: appStore.activeCompany.name,
        description: 'ការត្រួតពិនិត្យពុម្ពអក្សរខ្មែរ Noto Sans Khmer និង Inter',
        currencyCode: appStore.activeCurrency === 'KHR' ? 'KHR' : 'USD',
        amount: appStore.activeCurrency === 'KHR' ? '410000' : '100.00',
      },
      parseAs: 'blob',
    })
    if (error || !blob) {
      throw new Error('PDF generation failed')
    }
    if (pdfUrl.value) {
      URL.revokeObjectURL(pdfUrl.value)
    }
    pdfUrl.value = URL.createObjectURL(blob as Blob)
    if (!drawerOpen.value) {
      if (!selectedRow.value && tableRows.value[0]) {
        selectedRow.value = tableRows.value[0]
      }
      drawerOpen.value = true
    }
  } catch {
    pdfError.value = t('drawer.pdfError')
  } finally {
    pdfLoading.value = false
  }
}

onBeforeUnmount(() => {
  if (pdfUrl.value) {
    URL.revokeObjectURL(pdfUrl.value)
  }
})
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 class="text-xl font-semibold tracking-tight text-[var(--jl-text)]">
          {{ t('overview.title') }}
        </h1>
        <p class="mt-1 text-sm text-[var(--jl-text-muted)]">
          {{ t('overview.subtitle') }}
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <UiButton
          variant="outline"
          size="md"
          @click="createOpen ? closeCreateForm() : openCreateForm()"
        >
          <Plus class="h-4 w-4" />
          {{ t('overview.newDepartment.button') }}
        </UiButton>

        <UiButton
          variant="default"
          size="md"
          :disabled="pdfLoading"
          @click="generateKhmerPdfPreview"
        >
          <FileText class="h-4 w-4" />
          {{ pdfLoading ? t('drawer.generatingPdf') : t('overview.khmerPdfButton') }}
        </UiButton>
      </div>
    </div>

    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <div class="jl-card rounded-lg p-4">
        <div class="text-xs font-medium text-[var(--jl-text-subtle)]">
          {{ t('overview.kpiDepartments') }}
        </div>
        <div class="mt-1.5 text-2xl font-semibold tabular-nums">
          {{ tableMeta.total }}
        </div>
      </div>

      <div class="jl-card rounded-lg p-4">
        <div class="text-xs font-medium text-[var(--jl-text-subtle)]">
          {{ t('overview.kpiBaseCurrency') }}
        </div>
        <div class="mt-1.5 text-2xl font-semibold tabular-nums">
          {{ appStore.activeCompany.baseCurrency }}
        </div>
      </div>

      <div class="jl-card rounded-lg p-4">
        <div class="text-xs font-medium text-[var(--jl-text-subtle)]">
          {{ t('overview.kpiIsolation') }}
        </div>
        <div class="mt-1.5 text-base font-semibold">
          {{ t('overview.kpiIsolationValue') }}
        </div>
      </div>

      <div class="jl-card rounded-lg p-4">
        <div class="text-xs font-medium text-[var(--jl-text-subtle)]">
          {{ t('overview.kpiFoundation') }}
        </div>
        <div class="mt-1.5 text-base font-semibold text-[var(--jl-accent)]">
          {{ t('overview.kpiFoundationValue') }}
        </div>
      </div>
    </div>

    <div class="space-y-3">
      <div>
        <h2 class="text-sm font-semibold text-[var(--jl-text)]">
          {{ t('overview.tableTitle') }}
        </h2>
        <p class="text-xs text-[var(--jl-text-subtle)]">
          {{ t('overview.tableDescription') }}
        </p>
      </div>

      <div
        v-if="createSuccess"
        class="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
      >
        <span>{{ createSuccess }}</span>
        <button
          type="button"
          class="text-emerald-700 hover:text-emerald-900 dark:text-emerald-300 dark:hover:text-emerald-100 cursor-pointer"
          @click="createSuccess = null"
        >
          <X class="h-3.5 w-3.5" />
        </button>
      </div>

      <form
        v-if="createOpen"
        class="jl-card rounded-lg p-4 space-y-4"
        @submit.prevent="handleCreateDepartment"
      >
        <div class="flex items-center justify-between border-b border-[var(--jl-border)] pb-3">
          <h3 class="text-sm font-semibold text-[var(--jl-text)]">
            {{ t('overview.newDepartment.title') }}
          </h3>
          <button
            type="button"
            class="inline-flex h-7 w-7 items-center justify-center rounded border border-[var(--jl-border)] text-[var(--jl-text-muted)] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            :aria-label="t('overview.newDepartment.cancel')"
            @click="closeCreateForm"
          >
            <X class="h-3.5 w-3.5" />
          </button>
        </div>

        <div
          v-if="createError"
          class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
        >
          {{ createError }}
        </div>

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div class="space-y-1.5">
            <label
              for="new-dept-code"
              class="block text-xs font-medium text-[var(--jl-text-muted)]"
            >
              {{ t('overview.newDepartment.codeLabel') }}
            </label>
            <UiInput
              id="new-dept-code"
              v-model="createCode"
              :placeholder="t('overview.newDepartment.codePlaceholder')"
              :disabled="createSubmitting"
              class="font-mono tabular-nums"
            />
          </div>

          <div class="space-y-1.5">
            <label
              for="new-dept-name"
              class="block text-xs font-medium text-[var(--jl-text-muted)]"
            >
              {{ t('overview.newDepartment.nameLabel') }}
            </label>
            <UiInput
              id="new-dept-name"
              v-model="createName"
              :placeholder="t('overview.newDepartment.namePlaceholder')"
              :disabled="createSubmitting"
            />
          </div>

          <div class="space-y-1.5">
            <label
              for="new-dept-status"
              class="block text-xs font-medium text-[var(--jl-text-muted)]"
            >
              {{ t('overview.newDepartment.statusLabel') }}
            </label>
            <select
              id="new-dept-status"
              v-model="createStatus"
              :disabled="createSubmitting"
              class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 py-1.5 text-sm text-[var(--jl-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--jl-ring)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <option value="ACTIVE">ACTIVE</option>
              <option value="INACTIVE">INACTIVE</option>
              <option value="ARCHIVED">ARCHIVED</option>
            </select>
          </div>
        </div>

        <div class="flex items-center justify-end gap-2 pt-1">
          <UiButton
            type="button"
            variant="outline"
            size="sm"
            :disabled="createSubmitting"
            @click="closeCreateForm"
          >
            {{ t('overview.newDepartment.cancel') }}
          </UiButton>
          <UiButton type="submit" variant="default" size="sm" :disabled="createSubmitting">
            {{
              createSubmitting
                ? t('overview.newDepartment.creating')
                : t('overview.newDepartment.submit')
            }}
          </UiButton>
        </div>
      </form>

      <UiServerDataTable
        :columns="columns"
        :data="tableRows"
        :meta="tableMeta"
        :table-query="tableQuery"
        :tabs="departmentTabs"
        :presets="departmentPresets"
        :is-loading="isLoading"
        :is-error="isError"
        @row-click="handleRowClick"
        @retry="refetch()"
      />
    </div>

    <UiSlideOverDrawer
      :open="drawerOpen"
      :title="selectedRow?.name ?? t('drawer.title')"
      :subtitle="selectedRow?.code"
      :pdf-url="pdfUrl"
      :pdf-loading="pdfLoading"
      :pdf-error="pdfError"
      @update:open="drawerOpen = $event"
      @preview-pdf="generateKhmerPdfPreview"
    >
      <template #metadata>
        <div
          v-if="detailError"
          class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
        >
          {{ detailError }}
        </div>

        <div
          v-if="detailLoading"
          class="text-xs text-[var(--jl-text-subtle)]"
        >
          {{ t('table.loading') }}
        </div>

        <dl
          v-if="selectedRow"
          class="divide-y divide-[var(--jl-border)] rounded-md border border-[var(--jl-border)]"
        >
          <div class="flex items-center justify-between px-4 py-2.5 text-xs">
            <dt class="text-[var(--jl-text-subtle)]">{{ t('drawer.departmentId') }}</dt>
            <dd class="font-mono tabular-nums text-[var(--jl-text)]">{{ selectedRow.id }}</dd>
          </div>
          <div class="flex items-center justify-between px-4 py-2.5 text-xs">
            <dt class="text-[var(--jl-text-subtle)]">{{ t('drawer.departmentCode') }}</dt>
            <dd class="font-mono font-semibold tabular-nums text-[var(--jl-text)]">
              {{ selectedRow.code }}
            </dd>
          </div>
          <div class="flex items-center justify-between px-4 py-2.5 text-xs">
            <dt class="text-[var(--jl-text-subtle)]">{{ t('table.columns.status') }}</dt>
            <dd>
              <UiBadge :variant="statusBadgeVariant(selectedRow.status)">
                {{ selectedRow.status }}
              </UiBadge>
            </dd>
          </div>
          <div class="flex items-center justify-between px-4 py-2.5 text-xs">
            <dt class="text-[var(--jl-text-subtle)]">{{ t('drawer.tenantId') }}</dt>
            <dd class="font-mono tabular-nums text-[var(--jl-text)]">
              {{ selectedRow.company_id }}
            </dd>
          </div>
          <div class="flex items-center justify-between px-4 py-2.5 text-xs">
            <dt class="text-[var(--jl-text-subtle)]">{{ t('drawer.createdAt') }}</dt>
            <dd class="tabular-nums text-[var(--jl-text)]">
              {{ selectedRow.created_at }}
            </dd>
          </div>
          <div class="flex items-center justify-between px-4 py-2.5 text-xs">
            <dt class="text-[var(--jl-text-subtle)]">{{ t('drawer.updatedAt') }}</dt>
            <dd class="tabular-nums text-[var(--jl-text)]">
              {{ selectedRow.updated_at }}
            </dd>
          </div>
        </dl>
      </template>
    </UiSlideOverDrawer>
  </div>
</template>
