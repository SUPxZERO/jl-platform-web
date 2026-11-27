<script setup lang="ts">
import { computed, h, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useQuery } from '@tanstack/vue-query'
import { type ColumnDef } from '@tanstack/vue-table'
import { ArrowRight, Plus, X } from 'lucide-vue-next'
import { useAppStore } from '~/stores/app'
import { useServerTableQuery } from '~/composables/useServerTableQuery'
import {
  extractApiError,
  useApiClient,
  type BudgetLine,
  type PaginatedBudgetLines,
  type PaginatedPayees,
  type PaginatedPlanItems,
  type PaginatedRequestTypes,
  type PaginationMeta,
  type Payee,
  type PlanItem,
  type RequestType,
} from '~/composables/useApiClient'
import { formatMoney, resolveDisplayMoney, sumManualTax } from '~/composables/useCurrencyFormat'
import type { ServerTableTab } from '~/components/ui/ServerDataTable.vue'
import UiBadge from '~/components/ui/Badge.vue'

const { t } = useI18n()
const router = useRouter()
const appStore = useAppStore()
const api = useApiClient()

const tableQuery = useServerTableQuery({
  tab: 'all',
  dept: 'all',
  q: '',
  page: 1,
  pageSize: 20,
  sortBy: 'created_at',
  sortDir: 'desc',
})

const currencyParam = computed(() =>
  appStore.activeCurrency === 'ORIGINAL'
    ? 'ORIGINAL'
    : appStore.activeCurrency,
)

const planQuery = useQuery<PaginatedPlanItems>({
  queryKey: [
    'plan-items',
    tableQuery.apiQueryParams,
    currencyParam,
    () => appStore.activeDepartment,
    () => appStore.activeCompanyId,
  ],
  queryFn: async () => {
    const qState = tableQuery.state.value
    const { data, error } = await api.GET('/api/v1/plan-items', {
      params: {
        query: {
          tab: qState.tab,
          dept: qState.dept !== 'all' ? qState.dept : appStore.activeDepartment,
          q: qState.q || undefined,
          currency: currencyParam.value,
          page: qState.page,
          pageSize: qState.pageSize,
          sortBy: qState.sortBy,
          sortDir: qState.sortDir,
        },
      },
    })
    if (error || !data) {
      throw new Error(extractApiError(error, t('table.error')).message)
    }
    return data
  },
})

const budgetLinesQuery = useQuery<PaginatedBudgetLines>({
  queryKey: ['plan-budget-lines', () => appStore.activeCompanyId],
  queryFn: async () => {
    const { data, error } = await api.GET('/api/v1/budget-lines', {
      params: { query: { pageSize: 100 } },
    })
    if (error || !data) return { data: [], meta: { page: 1, pageSize: 100, total: 0, totalPages: 1, tabCounts: {}, aggregates: {} } }
    return data
  },
})

const requestTypesQuery = useQuery<PaginatedRequestTypes>({
  queryKey: ['plan-request-types', () => appStore.activeCompanyId],
  queryFn: async () => {
    const { data, error } = await api.GET('/api/v1/request-types', {
      params: { query: { pageSize: 50 } },
    })
    if (error || !data) return { data: [], meta: { page: 1, pageSize: 50, total: 0, totalPages: 1, tabCounts: {}, aggregates: {} } }
    return data
  },
})

const payeesQuery = useQuery<PaginatedPayees>({
  queryKey: ['plan-payees', () => appStore.activeCompanyId],
  queryFn: async () => {
    const { data, error } = await api.GET('/api/v1/payees', {
      params: { query: { pageSize: 100 } },
    })
    if (error || !data) return { data: [], meta: { page: 1, pageSize: 100, total: 0, totalPages: 1, tabCounts: {}, aggregates: {} } }
    return data
  },
})

const tableRows = computed<PlanItem[]>(() => planQuery.data.value?.data ?? [])
const tableMeta = computed<PaginationMeta>(
  () =>
    planQuery.data.value?.meta ?? {
      page: tableQuery.state.value.page,
      pageSize: tableQuery.state.value.pageSize,
      total: 0,
      totalPages: 1,
      tabCounts: {},
      aggregates: {},
    },
)

const budgetLines = computed<BudgetLine[]>(() => budgetLinesQuery.data.value?.data ?? [])
const requestTypes = computed<RequestType[]>(() => requestTypesQuery.data.value?.data ?? [])
const payees = computed<Payee[]>(() => payeesQuery.data.value?.data ?? [])

const planTabs = computed<ServerTableTab[]>(() => [
  { id: 'all', label: t('table.tabs.all'), countKey: 'all' },
  { id: 'PLANNED', label: t('plan.tabs.planned'), countKey: 'PLANNED' },
  { id: 'CONVERTED', label: t('plan.tabs.converted'), countKey: 'CONVERTED' },
  { id: 'CANCELLED', label: t('plan.tabs.cancelled'), countKey: 'CANCELLED' },
])

function statusVariant(status: PlanItem['status']): 'default' | 'success' | 'destructive' {
  if (status === 'CONVERTED') return 'success'
  if (status === 'CANCELLED') return 'destructive'
  return 'default'
}

function formatPlanMoney(row: PlanItem): string {
  const resolved = resolveDisplayMoney({
    originalAmount: row.estimated_amount,
    originalCurrencyCode: row.currency_code,
    baseAmount: row.estimated_base_amount,
    baseCurrencyCode: appStore.baseCurrencyCode,
    displayMode: appStore.activeCurrency,
    currencies: appStore.currencies,
  })
  return formatMoney(resolved.amount, resolved.currencyCode, appStore.currencies)
}

const columns = computed<ColumnDef<PlanItem, unknown>[]>(() => [
  {
    id: 'title',
    accessorKey: 'title',
    header: () => t('plan.columns.title'),
    cell: ({ row }) =>
      h('span', { class: 'font-medium text-[var(--jl-text)]' }, row.original.title),
  },
  {
    id: 'planned_quarter',
    accessorKey: 'planned_quarter',
    header: () => t('plan.columns.quarter'),
    cell: ({ row }) =>
      h('span', { class: 'font-mono text-xs tabular-nums' }, row.original.planned_quarter ?? '—'),
  },
  {
    id: 'target_date',
    accessorKey: 'target_date',
    header: () => t('plan.columns.targetDate'),
    cell: ({ row }) =>
      h(
        'span',
        { class: 'text-xs tabular-nums text-[var(--jl-text-muted)]' },
        row.original.target_date ? new Date(row.original.target_date).toLocaleDateString() : '—',
      ),
  },
  {
    id: 'estimated_amount',
    accessorKey: 'estimated_amount',
    header: () => t('plan.columns.estimated'),
    cell: ({ row }) =>
      h(
        'span',
        { class: 'block text-right font-mono text-xs font-semibold tabular-nums' },
        formatPlanMoney(row.original),
      ),
  },
  {
    id: 'status',
    accessorKey: 'status',
    header: () => t('table.columns.status'),
    cell: ({ row }) =>
      h(UiBadge, { variant: statusVariant(row.original.status) }, () => row.original.status),
  },
])

// Create Plan Item Form
const createOpen = ref(false)
const createSubmitting = ref(false)
const createError = ref<string | null>(null)
const actionBanner = ref<{ text: string; requestId?: string } | null>(null)

const form = ref({
  department_id: '',
  budget_line_id: '',
  title: '',
  description: '',
  planned_quarter: '2026-Q1',
  target_date: '',
  currency_code: 'USD',
  estimated_amount: '',
})

async function handleCreatePlanItem(): Promise<void> {
  createError.value = null
  const deptId = form.value.department_id || appStore.departments[0]?.id || ''
  if (!deptId || !form.value.title.trim() || !form.value.estimated_amount.trim()) {
    createError.value = t('plan.errors.required')
    return
  }

  createSubmitting.value = true
  try {
    const { error } = await api.POST('/api/v1/plan-items', {
      body: {
        department_id: deptId,
        budget_line_id: form.value.budget_line_id || null,
        title: form.value.title.trim(),
        description: form.value.description.trim() || null,
        planned_quarter: form.value.planned_quarter.trim() || null,
        target_date: form.value.target_date ? new Date(form.value.target_date).toISOString() : null,
        currency_code: form.value.currency_code,
        estimated_amount: form.value.estimated_amount.trim(),
      },
    })
    if (error) {
      createError.value = extractApiError(error, t('table.error')).message
      return
    }
    createOpen.value = false
    form.value.title = ''
    form.value.description = ''
    form.value.estimated_amount = ''
    actionBanner.value = { text: t('plan.messages.created') }
    await planQuery.refetch()
  } finally {
    createSubmitting.value = false
  }
}

// Slide-Over Drawer & 1-Click Convert to Request
const drawerOpen = ref(false)
const selectedPlan = ref<PlanItem | null>(null)
const converting = ref(false)
const convertError = ref<string | null>(null)

const convertForm = ref({
  request_type_id: '',
  payee_id: '',
  subtotal_amount: '',
  tax_amount: '0.00',
  total_amount: '',
  tax_invoice_no: '',
})

function handleRowClick(row: PlanItem): void {
  selectedPlan.value = row
  convertError.value = null
  convertForm.value = {
    request_type_id: requestTypes.value[0]?.id ?? '',
    payee_id: '',
    subtotal_amount: row.estimated_amount,
    tax_amount: '0.00',
    total_amount: row.estimated_amount,
    tax_invoice_no: '',
  }
  drawerOpen.value = true
}

function updateConvertTaxTotal(): void {
  convertForm.value.total_amount = sumManualTax(
    convertForm.value.subtotal_amount,
    convertForm.value.tax_amount,
  )
}

async function handleConvertToRequest(): Promise<void> {
  if (!selectedPlan.value) return
  converting.value = true
  convertError.value = null
  try {
    const { data, error } = await api.POST('/api/v1/plan-items/{id}/convert', {
      params: { path: { id: selectedPlan.value.id } },
      body: {
        request_type_id: convertForm.value.request_type_id || null,
        payee_id: convertForm.value.payee_id || null,
        subtotal_amount: convertForm.value.subtotal_amount.trim() || undefined,
        tax_amount: convertForm.value.tax_amount.trim() || undefined,
        total_amount: convertForm.value.total_amount.trim() || undefined,
        tax_invoice_no: convertForm.value.tax_invoice_no.trim() || null,
      },
    })
    if (error || !data) {
      convertError.value = extractApiError(error, t('table.error')).message
      return
    }
    drawerOpen.value = false
    actionBanner.value = {
      text: `${t('plan.messages.convertedPrefix')} ${data.data.requestNo}`,
      requestId: data.data.requestId,
    }
    await planQuery.refetch()
  } finally {
    converting.value = false
  }
}
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 class="text-xl font-semibold tracking-tight text-[var(--jl-text)]">
          {{ t('workspaces.plan.title') }}
        </h1>
        <p class="mt-1 text-sm text-[var(--jl-text-muted)]">
          {{ t('workspaces.plan.subtitle') }}
        </p>
      </div>

      <UiButton variant="default" size="md" @click="createOpen = !createOpen">
        <Plus class="h-4 w-4" />
        {{ t('plan.actions.newItem') }}
      </UiButton>
    </div>

    <div
      v-if="actionBanner"
      class="flex flex-wrap items-center justify-between gap-3 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
    >
      <span>{{ actionBanner.text }}</span>
      <div class="flex items-center gap-2">
        <UiButton
          v-if="actionBanner.requestId"
          size="sm"
          variant="outline"
          @click="router.push({ path: '/expenses', query: { focus: actionBanner.requestId } })"
        >
          {{ t('plan.actions.openRequest') }}
          <ArrowRight class="h-3.5 w-3.5" />
        </UiButton>
        <button type="button" class="cursor-pointer" @click="actionBanner = null">
          <X class="h-3.5 w-3.5" />
        </button>
      </div>
    </div>

    <!-- Create Plan Item Form -->
    <form
      v-if="createOpen"
      class="jl-card rounded-lg p-5 space-y-4"
      @submit.prevent="handleCreatePlanItem"
    >
      <div class="flex items-center justify-between border-b border-[var(--jl-border)] pb-3">
        <h2 class="text-sm font-semibold">{{ t('plan.actions.newItem') }}</h2>
        <button type="button" class="cursor-pointer" @click="createOpen = false">
          <X class="h-4 w-4" />
        </button>
      </div>

      <div
        v-if="createError"
        class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
      >
        {{ createError }}
      </div>

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('nav.departments') }}</label>
          <select
            v-model="form.department_id"
            class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm"
          >
            <option value="">{{ t('common.selectDefault') }}</option>
            <option v-for="d in appStore.departments" :key="d.id" :value="d.id">
              {{ d.name }} ({{ d.code }})
            </option>
          </select>
        </div>
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('budget.views.lines') }}</label>
          <select
            v-model="form.budget_line_id"
            class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm"
          >
            <option value="">—</option>
            <option v-for="l in budgetLines" :key="l.id" :value="l.id">
              {{ l.category_code }} — {{ l.name }}
            </option>
          </select>
        </div>
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('plan.columns.title') }}</label>
          <UiInput v-model="form.title" :placeholder="t('plan.fields.titlePlaceholder')" />
        </div>
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('plan.columns.quarter') }}</label>
          <UiInput v-model="form.planned_quarter" placeholder="2026-Q1" class="font-mono" />
        </div>
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('plan.columns.targetDate') }}</label>
          <input
            v-model="form.target_date"
            type="date"
            class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm"
          />
        </div>
        <div class="grid grid-cols-3 gap-2">
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('header.currency') }}</label>
            <select
              v-model="form.currency_code"
              class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-2 text-sm"
            >
              <option v-for="c in appStore.activeCurrencies" :key="c.code" :value="c.code">
                {{ c.code }}
              </option>
            </select>
          </div>
          <div class="col-span-2 space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('plan.columns.estimated') }}</label>
            <UiInput v-model="form.estimated_amount" placeholder="1200.00" class="font-mono tabular-nums" />
          </div>
        </div>
      </div>

      <div class="flex justify-end gap-2">
        <UiButton type="button" variant="outline" size="sm" @click="createOpen = false">
          {{ t('common.cancel') }}
        </UiButton>
        <UiButton type="submit" size="sm" :disabled="createSubmitting">
          {{ createSubmitting ? t('common.saving') : t('plan.actions.newItem') }}
        </UiButton>
      </div>
    </form>

    <UiServerDataTable
      :columns="columns"
      :data="tableRows"
      :meta="tableMeta"
      :table-query="tableQuery"
      :tabs="planTabs"
      :is-loading="planQuery.isLoading.value"
      :is-error="planQuery.isError.value"
      @row-click="handleRowClick"
      @retry="planQuery.refetch()"
    />

    <!-- Plan Item Inspection & 1-Click Convert Drawer -->
    <UiSlideOverDrawer
      :open="drawerOpen"
      :title="selectedPlan?.title ?? t('drawer.title')"
      :subtitle="selectedPlan?.planned_quarter ?? undefined"
      @update:open="drawerOpen = $event"
    >
      <template #metadata>
        <template v-if="selectedPlan">
          <dl class="divide-y divide-[var(--jl-border)] rounded-md border border-[var(--jl-border)]">
            <div class="flex items-center justify-between px-4 py-2.5 text-xs">
              <dt class="text-[var(--jl-text-subtle)]">{{ t('table.columns.status') }}</dt>
              <dd>
                <UiBadge :variant="statusVariant(selectedPlan.status)">
                  {{ selectedPlan.status }}
                </UiBadge>
              </dd>
            </div>
            <div class="flex items-center justify-between px-4 py-2.5 text-xs">
              <dt class="text-[var(--jl-text-subtle)]">{{ t('plan.columns.estimated') }}</dt>
              <dd class="font-mono font-semibold tabular-nums">
                {{ formatMoney(selectedPlan.estimated_amount, selectedPlan.currency_code, appStore.currencies) }}
              </dd>
            </div>
            <div class="flex items-center justify-between px-4 py-2.5 text-xs">
              <dt class="text-[var(--jl-text-subtle)]">{{ t('expenses.drawer.lockedBaseTotal') }}</dt>
              <dd class="font-mono tabular-nums">
                {{ formatMoney(selectedPlan.estimated_base_amount, appStore.baseCurrencyCode, appStore.currencies) }}
              </dd>
            </div>
          </dl>

          <div
            v-if="selectedPlan.status === 'PLANNED'"
            class="rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-4 space-y-3"
          >
            <h3 class="text-xs font-semibold uppercase tracking-wider text-[var(--jl-text)]">
              {{ t('plan.actions.convertToRequest') }}
            </h3>

            <div
              v-if="convertError"
              class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
            >
              {{ convertError }}
            </div>

            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div class="space-y-1">
                <label class="block text-xs text-[var(--jl-text-muted)]">{{ t('expenses.fields.requestType') }}</label>
                <select
                  v-model="convertForm.request_type_id"
                  class="flex h-8 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-2 text-xs"
                >
                  <option value="">—</option>
                  <option v-for="rt in requestTypes" :key="rt.id" :value="rt.id">
                    {{ rt.name }}
                  </option>
                </select>
              </div>
              <div class="space-y-1">
                <label class="block text-xs text-[var(--jl-text-muted)]">{{ t('expenses.fields.payee') }}</label>
                <select
                  v-model="convertForm.payee_id"
                  class="flex h-8 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-2 text-xs"
                >
                  <option value="">—</option>
                  <option v-for="p in payees" :key="p.id" :value="p.id">
                    {{ p.name }}
                  </option>
                </select>
              </div>
              <div class="space-y-1">
                <label class="block text-xs text-[var(--jl-text-muted)]">{{ t('expenses.fields.subtotal') }}</label>
                <input
                  v-model="convertForm.subtotal_amount"
                  type="text"
                  class="flex h-8 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-2 text-xs font-mono tabular-nums"
                  @input="updateConvertTaxTotal"
                />
              </div>
              <div class="space-y-1">
                <label class="block text-xs text-[var(--jl-text-muted)]">{{ t('expenses.fields.taxAmount') }}</label>
                <input
                  v-model="convertForm.tax_amount"
                  type="text"
                  class="flex h-8 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-2 text-xs font-mono tabular-nums"
                  @input="updateConvertTaxTotal"
                />
              </div>
              <div class="space-y-1">
                <label class="block text-xs text-[var(--jl-text-muted)]">{{ t('expenses.fields.totalAmount') }}</label>
                <input
                  v-model="convertForm.total_amount"
                  type="text"
                  class="flex h-8 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-2 text-xs font-mono tabular-nums"
                />
              </div>
              <div class="space-y-1">
                <label class="block text-xs text-[var(--jl-text-muted)]">{{ t('expenses.fields.taxInvoiceNo') }}</label>
                <input
                  v-model="convertForm.tax_invoice_no"
                  type="text"
                  class="flex h-8 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-2 text-xs font-mono"
                />
              </div>
            </div>

            <div class="flex justify-end pt-1">
              <UiButton size="sm" :disabled="converting" @click="handleConvertToRequest">
                {{ converting ? t('common.saving') : t('plan.actions.convertToRequest') }}
                <ArrowRight class="h-3.5 w-3.5" />
              </UiButton>
            </div>
          </div>

          <div v-else-if="selectedPlan.converted_request_id" class="flex justify-end">
            <UiButton
              size="sm"
              variant="outline"
              @click="router.push({ path: '/expenses', query: { focus: selectedPlan.converted_request_id } })"
            >
              {{ t('plan.actions.openRequest') }}
              <ArrowRight class="h-3.5 w-3.5" />
            </UiButton>
          </div>
        </template>
      </template>
    </UiSlideOverDrawer>
  </div>
</template>
