<script setup lang="ts">
import { computed, h, onBeforeUnmount, ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { type ColumnDef } from '@tanstack/vue-table'
import { FileText } from 'lucide-vue-next'
import { useAppStore } from '~/stores/app'
import { useServerTableQuery } from '~/composables/useServerTableQuery'
import {
  useApiClient,
  type Department,
  type PaginationMeta,
} from '~/composables/useApiClient'
import UiBadge from '~/components/ui/Badge.vue'

interface DepartmentsResponse {
  data: Department[]
  meta: PaginationMeta
}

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

const { data, isLoading, isError, refetch } = useQuery<DepartmentsResponse>({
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
        { variant: row.original.status === 'ACTIVE' ? 'success' : 'default' },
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

const drawerOpen = ref(false)
const selectedRow = ref<Department | null>(null)
const pdfUrl = ref<string | null>(null)
const pdfLoading = ref(false)
const pdfError = ref<string | null>(null)

function handleRowClick(row: Department): void {
  selectedRow.value = row
  drawerOpen.value = true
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

      <UiServerDataTable
        :columns="columns"
        :data="tableRows"
        :meta="tableMeta"
        :table-query="tableQuery"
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
        <dl
          v-if="selectedRow"
          class="divide-y divide-[var(--jl-border)] rounded-md border border-[var(--jl-border)]"
        >
          <div class="flex items-center justify-between px-4 py-2.5 text-xs">
            <dt class="text-[var(--jl-text-subtle)]">{{ t('drawer.departmentId') }}</dt>
            <dd class="font-mono text-[var(--jl-text)]">{{ selectedRow.id }}</dd>
          </div>
          <div class="flex items-center justify-between px-4 py-2.5 text-xs">
            <dt class="text-[var(--jl-text-subtle)]">{{ t('drawer.departmentCode') }}</dt>
            <dd class="font-mono font-semibold text-[var(--jl-text)]">
              {{ selectedRow.code }}
            </dd>
          </div>
          <div class="flex items-center justify-between px-4 py-2.5 text-xs">
            <dt class="text-[var(--jl-text-subtle)]">{{ t('drawer.tenantId') }}</dt>
            <dd class="font-mono text-[var(--jl-text)]">
              {{ selectedRow.company_id }}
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
