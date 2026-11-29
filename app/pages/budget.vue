<script setup lang="ts">
import { computed, h, ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { type ColumnDef } from '@tanstack/vue-table'
import { ArrowRightLeft, FileSpreadsheet, Plus, ShieldAlert, X } from 'lucide-vue-next'
import { useAppStore } from '~/stores/app'
import { useServerTableQuery } from '~/composables/useServerTableQuery'
import {
  extractApiError,
  useApiClient,
  type Budget,
  type BudgetLine,
  type BudgetTransfer,
  type PaginatedBudgetLines,
  type PaginatedBudgets,
  type PaginatedBudgetTransfers,
  type PaginationMeta,
} from '~/composables/useApiClient'
import { formatMoney, parseDecimal, resolveDisplayMoney } from '~/composables/useCurrencyFormat'
import type { ServerTableTab } from '~/components/ui/ServerDataTable.vue'
import UiBadge from '~/components/ui/Badge.vue'

type BudgetViewMode = 'lines' | 'budgets' | 'transfers' | 'forecast'

const { t } = useI18n()
const appStore = useAppStore()
const api = useApiClient()

const viewMode = ref<BudgetViewMode>('lines')
const selectedBudgetId = ref<string>('')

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

// Fetch Budgets list (both for filter dropdown and Budgets tab)
const budgetsQuery = useQuery<PaginatedBudgets>({
  queryKey: [
    'budgets',
    tableQuery.apiQueryParams,
    currencyParam,
    () => appStore.activeCompanyId,
  ],
  queryFn: async () => {
    const qState = tableQuery.state.value
    const { data, error } = await api.GET('/api/v1/budgets', {
      params: {
        query: {
          tab: viewMode.value === 'budgets' ? qState.tab : 'all',
          dept: qState.dept !== 'all' ? qState.dept : appStore.activeDepartment,
          q: viewMode.value === 'budgets' ? (qState.q || undefined) : undefined,
          currency: currencyParam.value,
          page: viewMode.value === 'budgets' ? qState.page : 1,
          pageSize: viewMode.value === 'budgets' ? qState.pageSize : 50,
          sortBy: viewMode.value === 'budgets' ? qState.sortBy : 'created_at',
          sortDir: viewMode.value === 'budgets' ? qState.sortDir : 'desc',
        },
      },
    })
    if (error || !data) {
      throw new Error(extractApiError(error, t('table.error')).message)
    }
    return data
  },
})

// Fetch Budget Lines
const linesQuery = useQuery<PaginatedBudgetLines>({
  queryKey: [
    'budget-lines',
    tableQuery.apiQueryParams,
    selectedBudgetId,
    currencyParam,
    () => appStore.activeDepartment,
    () => appStore.activeCompanyId,
  ],
  queryFn: async () => {
    const qState = tableQuery.state.value
    const { data, error } = await api.GET('/api/v1/budget-lines', {
      params: {
        query: {
          tab: viewMode.value === 'lines' ? qState.tab : 'all',
          dept: qState.dept !== 'all' ? qState.dept : appStore.activeDepartment,
          q: viewMode.value === 'lines' ? (qState.q || undefined) : undefined,
          currency: currencyParam.value,
          budget_id: selectedBudgetId.value || undefined,
          page: viewMode.value === 'lines' ? qState.page : 1,
          pageSize: viewMode.value === 'lines' ? qState.pageSize : 50,
          sortBy: viewMode.value === 'lines' ? qState.sortBy : 'category_code',
          sortDir: viewMode.value === 'lines' ? qState.sortDir : 'asc',
        },
      },
    })
    if (error || !data) {
      throw new Error(extractApiError(error, t('table.error')).message)
    }
    return data
  },
})

// Fetch Budget Transfers
const transfersQuery = useQuery<PaginatedBudgetTransfers>({
  queryKey: [
    'budget-transfers',
    tableQuery.apiQueryParams,
    currencyParam,
    () => appStore.activeCompanyId,
  ],
  enabled: () => viewMode.value === 'transfers',
  queryFn: async () => {
    const qState = tableQuery.state.value
    const { data, error } = await api.GET('/api/v1/budget-transfers', {
      params: {
        query: {
          tab: qState.tab,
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

const budgetsList = computed<Budget[]>(() => budgetsQuery.data.value?.data ?? [])
const linesList = computed<BudgetLine[]>(() => linesQuery.data.value?.data ?? [])
const transfersList = computed<BudgetTransfer[]>(() => transfersQuery.data.value?.data ?? [])

function emptyMeta(): PaginationMeta {
  return {
    page: tableQuery.state.value.page,
    pageSize: tableQuery.state.value.pageSize,
    total: 0,
    totalPages: 1,
    tabCounts: {},
    aggregates: {},
  }
}

const linesMeta = computed<PaginationMeta>(() => linesQuery.data.value?.meta ?? emptyMeta())
const budgetsMeta = computed<PaginationMeta>(() => budgetsQuery.data.value?.meta ?? emptyMeta())
const transfersMeta = computed<PaginationMeta>(() => transfersQuery.data.value?.meta ?? emptyMeta())

function formatLineAmount(baseAmount: string, row: BudgetLine): string {
  const resolved = resolveDisplayMoney({
    originalAmount: baseAmount,
    originalCurrencyCode: row.currency_code,
    baseAmount,
    baseCurrencyCode: row.base_currency_code,
    displayMode: appStore.activeCurrency === 'ORIGINAL' ? row.currency_code : appStore.activeCurrency,
    currencies: appStore.currencies,
  })
  return formatMoney(resolved.amount, resolved.currencyCode, appStore.currencies)
}

function guardrailVariant(mode: string): 'accent' | 'crimson' {
  return mode === 'HARD_BLOCK' ? 'crimson' : 'accent'
}

const lineTabs = computed<ServerTableTab[]>(() => [
  { id: 'all', label: t('table.tabs.all'), countKey: 'all' },
  { id: 'SOFT_WARNING', label: 'SOFT_WARNING', countKey: 'SOFT_WARNING' },
  { id: 'HARD_BLOCK', label: 'HARD_BLOCK', countKey: 'HARD_BLOCK' },
])

const budgetTabs = computed<ServerTableTab[]>(() => [
  { id: 'all', label: t('table.tabs.all'), countKey: 'all' },
  { id: 'APPROVED', label: t('budget.tabs.approved'), countKey: 'APPROVED' },
  { id: 'DRAFT', label: t('budget.tabs.draft'), countKey: 'DRAFT' },
  { id: 'CLOSED', label: t('budget.tabs.closed'), countKey: 'CLOSED' },
])

const lineColumns = computed<ColumnDef<BudgetLine, unknown>[]>(() => [
  {
    id: 'category_code',
    accessorKey: 'category_code',
    header: () => t('budget.columns.categoryCode'),
    cell: ({ row }) =>
      h('span', { class: 'font-mono text-xs font-semibold tabular-nums' }, row.original.category_code),
  },
  {
    id: 'name',
    accessorKey: 'name',
    header: () => t('budget.columns.lineName'),
    cell: ({ row }) =>
      h('span', { class: 'font-medium text-[var(--jl-text)]' }, row.original.name),
  },
  {
    id: 'effective_guardrail_mode',
    accessorKey: 'effective_guardrail_mode',
    enableSorting: false,
    header: () => t('budget.columns.guardrail'),
    cell: ({ row }) =>
      h(
        UiBadge,
        { variant: guardrailVariant(row.original.effective_guardrail_mode) },
        () => row.original.effective_guardrail_mode,
      ),
  },
  {
    id: 'approved_base_amount',
    accessorKey: 'approved_base_amount',
    header: () => t('budget.columns.approved'),
    cell: ({ row }) =>
      h(
        'span',
        { class: 'block text-right font-mono text-xs tabular-nums' },
        appStore.activeCurrency === 'ORIGINAL'
          ? formatMoney(row.original.approved_amount, row.original.currency_code, appStore.currencies)
          : formatLineAmount(row.original.approved_base_amount, row.original),
      ),
  },
  {
    id: 'committed_base',
    accessorKey: 'committed_base',
    enableSorting: false,
    header: () => t('budget.columns.committed'),
    cell: ({ row }) =>
      h(
        'span',
        { class: 'block text-right font-mono text-xs tabular-nums' },
        formatLineAmount(row.original.committed_base, row.original),
      ),
  },
  {
    id: 'paid_base',
    accessorKey: 'paid_base',
    enableSorting: false,
    header: () => t('budget.columns.paid'),
    cell: ({ row }) =>
      h(
        'span',
        { class: 'block text-right font-mono text-xs tabular-nums' },
        formatLineAmount(row.original.paid_base, row.original),
      ),
  },
  {
    id: 'available_base',
    accessorKey: 'available_base',
    enableSorting: false,
    header: () => t('budget.columns.available'),
    cell: ({ row }) => {
      const avail = parseDecimal(row.original.available_base)
      return h(
        'span',
        {
          class: `block text-right font-mono text-xs font-semibold tabular-nums ${
            avail <= 0 ? 'text-[var(--jl-accent)]' : 'text-[var(--jl-text)]'
          }`,
        },
        formatLineAmount(row.original.available_base, row.original),
      )
    },
  },
])

const budgetColumns = computed<ColumnDef<Budget, unknown>[]>(() => [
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
    header: () => t('budget.columns.budgetName'),
    cell: ({ row }) =>
      h('span', { class: 'font-medium text-[var(--jl-text)]' }, row.original.name),
  },
  {
    id: 'fiscal_year',
    accessorKey: 'fiscal_year',
    header: () => t('dashboard.fiscalYear'),
    cell: ({ row }) =>
      h('span', { class: 'font-mono text-xs tabular-nums' }, String(row.original.fiscal_year)),
  },
  {
    id: 'guardrail_mode',
    accessorKey: 'guardrail_mode',
    header: () => t('budget.columns.guardrail'),
    cell: ({ row }) =>
      h(
        UiBadge,
        { variant: guardrailVariant(row.original.guardrail_mode) },
        () => row.original.guardrail_mode,
      ),
  },
  {
    id: 'total_approved_amount',
    accessorKey: 'total_approved_amount',
    header: () => t('budget.columns.approved'),
    cell: ({ row }) =>
      h(
        'span',
        { class: 'block text-right font-mono text-xs font-semibold tabular-nums' },
        formatMoney(row.original.total_approved_amount, row.original.currency_code, appStore.currencies),
      ),
  },
  {
    id: 'status',
    accessorKey: 'status',
    header: () => t('table.columns.status'),
    cell: ({ row }) =>
      h(
        UiBadge,
        { variant: row.original.status === 'APPROVED' ? 'default' : 'muted' },
        () => row.original.status,
      ),
  },
])

const transferColumns = computed<ColumnDef<BudgetTransfer, unknown>[]>(() => [
  {
    id: 'created_at',
    accessorKey: 'created_at',
    header: () => t('budget.columns.transferDate'),
    cell: ({ row }) =>
      h('span', { class: 'text-xs tabular-nums' }, new Date(row.original.created_at).toLocaleDateString()),
  },
  {
    id: 'reason',
    accessorKey: 'reason',
    header: () => t('budget.columns.transferReason'),
    cell: ({ row }) =>
      h('span', { class: 'text-sm text-[var(--jl-text)]' }, row.original.reason),
  },
  {
    id: 'amount',
    accessorKey: 'amount',
    header: () => t('budget.columns.transferAmount'),
    cell: ({ row }) =>
      h(
        'span',
        { class: 'block text-right font-mono text-xs font-semibold tabular-nums' },
        formatMoney(row.original.amount, row.original.currency_code, appStore.currencies),
      ),
  },
  {
    id: 'status',
    accessorKey: 'status',
    header: () => t('table.columns.status'),
    cell: ({ row }) =>
      h(
        UiBadge,
        { variant: row.original.status === 'APPROVED' ? 'default' : 'muted' },
        () => row.original.status,
      ),
  },
])

// Create Budget / Line / Transfer forms
const activeModal = ref<'none' | 'create-budget' | 'create-line' | 'transfer'>('none')
const formError = ref<string | null>(null)
const formSuccess = ref<string | null>(null)
const formSubmitting = ref(false)

const newBudget = ref({
  department_id: '',
  fiscal_year: new Date().getFullYear(),
  code: '',
  name: '',
  currency_code: 'USD',
  status: 'APPROVED' as 'DRAFT' | 'APPROVED',
  guardrail_mode: 'SOFT_WARNING' as 'SOFT_WARNING' | 'HARD_BLOCK',
})

const newLine = ref({
  budget_id: '',
  department_id: '',
  category_code: '',
  name: '',
  currency_code: 'USD',
  approved_amount: '',
  guardrail_mode: '' as '' | 'SOFT_WARNING' | 'HARD_BLOCK',
})

const transferForm = ref({
  from_budget_line_id: '',
  to_budget_line_id: '',
  currency_code: 'USD',
  amount: '',
  reason: '',
})

function openModal(mode: 'create-budget' | 'create-line' | 'transfer'): void {
  activeModal.value = mode
  formError.value = null
  formSuccess.value = null
  if (mode === 'create-line' && !newLine.value.budget_id && budgetsList.value[0]) {
    newLine.value.budget_id = budgetsList.value[0].id
  }
}

async function handleCreateBudget(): Promise<void> {
  formError.value = null
  formSubmitting.value = true
  try {
    const year = newBudget.value.fiscal_year
    const { error } = await api.POST('/api/v1/budgets', {
      body: {
        department_id: newBudget.value.department_id || null,
        fiscal_year: year,
        period_start: `${year}-01-01T00:00:00.000Z`,
        period_end: `${year}-12-31T23:59:59.000Z`,
        code: newBudget.value.code.trim(),
        name: newBudget.value.name.trim(),
        currency_code: newBudget.value.currency_code,
        status: newBudget.value.status,
        guardrail_mode: newBudget.value.guardrail_mode,
      },
    })
    if (error) {
      formError.value = extractApiError(error, t('table.error')).message
      return
    }
    activeModal.value = 'none'
    newBudget.value.code = ''
    newBudget.value.name = ''
    formSuccess.value = t('budget.messages.budgetCreated')
    await Promise.all([budgetsQuery.refetch(), linesQuery.refetch()])
  } finally {
    formSubmitting.value = false
  }
}

async function handleCreateLine(): Promise<void> {
  formError.value = null
  formSubmitting.value = true
  try {
    const { error } = await api.POST('/api/v1/budget-lines', {
      body: {
        budget_id: newLine.value.budget_id,
        department_id: newLine.value.department_id || null,
        category_code: newLine.value.category_code.trim(),
        name: newLine.value.name.trim(),
        currency_code: newLine.value.currency_code,
        approved_amount: newLine.value.approved_amount.trim(),
        guardrail_mode: newLine.value.guardrail_mode || null,
      },
    })
    if (error) {
      formError.value = extractApiError(error, t('table.error')).message
      return
    }
    activeModal.value = 'none'
    newLine.value.category_code = ''
    newLine.value.name = ''
    newLine.value.approved_amount = ''
    formSuccess.value = t('budget.messages.lineCreated')
    await Promise.all([budgetsQuery.refetch(), linesQuery.refetch()])
  } finally {
    formSubmitting.value = false
  }
}

async function handleTransfer(): Promise<void> {
  formError.value = null
  formSubmitting.value = true
  try {
    const { error } = await api.POST('/api/v1/budget-transfers', {
      body: {
        from_budget_line_id: transferForm.value.from_budget_line_id,
        to_budget_line_id: transferForm.value.to_budget_line_id,
        currency_code: transferForm.value.currency_code,
        amount: transferForm.value.amount.trim(),
        reason: transferForm.value.reason.trim(),
      },
    })
    if (error) {
      formError.value = extractApiError(error, t('table.error')).message
      return
    }
    activeModal.value = 'none'
    transferForm.value.amount = ''
    transferForm.value.reason = ''
    formSuccess.value = t('budget.messages.transferCreated')
    await Promise.all([linesQuery.refetch(), transfersQuery.refetch()])
  } finally {
    formSubmitting.value = false
  }
}

// Slide-Over Drawer for Budget Line Inspection
const drawerOpen = ref(false)
const selectedLine = ref<BudgetLine | null>(null)

function handleLineClick(row: BudgetLine): void {
  selectedLine.value = row
  drawerOpen.value = true
}

function handleBudgetClick(row: Budget): void {
  selectedBudgetId.value = row.id
  viewMode.value = 'lines'
}

function openTransferFromLine(line: BudgetLine): void {
  transferForm.value.from_budget_line_id = line.id
  transferForm.value.currency_code = line.currency_code
  drawerOpen.value = false
  openModal('transfer')
}
</script>

<template>
  <div class="space-y-6">
    <!-- Header -->
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 class="text-xl font-semibold tracking-tight text-[var(--jl-text)]">
          {{ t('workspaces.budget.title') }}
        </h1>
        <p class="mt-1 text-sm text-[var(--jl-text-muted)]">
          {{ t('workspaces.budget.subtitle') }}
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <NuxtLink to="/imports?entity=BUDGET_LINE">
          <UiButton variant="outline" size="md">
            <FileSpreadsheet class="h-4 w-4" />
            {{ t('imports.quickBudget') }}
          </UiButton>
        </NuxtLink>

        <template v-if="viewMode === 'lines'">
          <UiButton variant="outline" size="md" @click="openModal('transfer')">
            <ArrowRightLeft class="h-4 w-4" />
            {{ t('budget.actions.transfer') }}
          </UiButton>
          <UiButton variant="default" size="md" @click="openModal('create-line')">
            <Plus class="h-4 w-4" />
            {{ t('budget.actions.newLine') }}
          </UiButton>
        </template>

        <template v-else-if="viewMode === 'budgets'">
          <UiButton variant="default" size="md" @click="openModal('create-budget')">
            <Plus class="h-4 w-4" />
            {{ t('budget.actions.newBudget') }}
          </UiButton>
        </template>

        <template v-else-if="viewMode === 'transfers'">
          <UiButton variant="outline" size="md" @click="openModal('create-line')">
            <Plus class="h-4 w-4" />
            {{ t('budget.actions.newLine') }}
          </UiButton>
          <UiButton variant="default" size="md" @click="openModal('transfer')">
            <ArrowRightLeft class="h-4 w-4" />
            {{ t('budget.actions.transfer') }}
          </UiButton>
        </template>

        <template v-else>
          <UiButton variant="default" size="md" @click="openModal('create-budget')">
            <Plus class="h-4 w-4" />
            {{ t('budget.actions.newBudget') }}
          </UiButton>
        </template>
      </div>
    </div>

    <!-- View Mode Switcher & Budget Filter -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <UiTabs
        :model-value="viewMode"
        variant="pill"
        :tabs="[
          { id: 'lines', label: t('budget.views.lines') },
          { id: 'budgets', label: t('budget.views.budgets') },
          { id: 'transfers', label: t('budget.views.transfers') },
          { id: 'forecast', label: t('forecast.tabLabel') },
        ]"
        @update:model-value="viewMode = $event as BudgetViewMode"
      />

      <UiSelect
        v-if="viewMode === 'lines'"
        :model-value="selectedBudgetId || '__all__'"
        size="sm"
        :aria-label="t('budget.filterByBudget')"
        :options="[
          { value: '__all__', label: t('budget.allBudgets') },
          ...budgetsList.map((b) => ({ value: b.id, label: `${b.code} — ${b.name}` })),
        ]"
        class="w-64"
        @update:model-value="selectedBudgetId = $event === '__all__' ? '' : $event"
      />
    </div>

    <UiAlert
      v-if="formSuccess"
      variant="default"
      dismissible
      @dismiss="formSuccess = null"
    >
      {{ formSuccess }}
    </UiAlert>

    <!-- Modal / Inline Panel: Create Budget -->
    <form
      v-if="activeModal === 'create-budget'"
      class="jl-card rounded-lg p-5 space-y-4"
      @submit.prevent="handleCreateBudget"
    >
      <div class="flex items-center justify-between border-b border-[var(--jl-border)] pb-3">
        <h2 class="text-sm font-semibold">{{ t('budget.actions.newBudget') }}</h2>
        <UiButton type="button" variant="ghost" size="icon" @click="activeModal = 'none'">
          <X class="h-4 w-4" />
        </UiButton>
      </div>

      <UiAlert v-if="formError" variant="destructive">
        {{ formError }}
      </UiAlert>

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('table.columns.code') }}</label>
          <UiInput v-model="newBudget.code" placeholder="BUD-2026-FIN" />
        </div>
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('budget.columns.budgetName') }}</label>
          <UiInput v-model="newBudget.name" placeholder="FY2026 Operating Budget" />
        </div>
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('nav.departments') }}</label>
          <UiSelect
            :model-value="newBudget.department_id || '__all__'"
            :options="[
              { value: '__all__', label: t('departments.all') },
              ...appStore.departments.map((d) => ({ value: d.id, label: `${d.name} (${d.code})` })),
            ]"
            @update:model-value="newBudget.department_id = $event === '__all__' ? '' : $event"
          />
        </div>
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('dashboard.fiscalYear') }}</label>
          <UiInput
            :model-value="String(newBudget.fiscal_year)"
            type="number"
            class="tabular-nums"
            @update:model-value="newBudget.fiscal_year = Number($event) || new Date().getFullYear()"
          />
        </div>
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('budget.columns.guardrail') }}</label>
          <UiSelect
            :model-value="newBudget.guardrail_mode"
            :options="[
              { value: 'SOFT_WARNING', label: 'SOFT_WARNING' },
              { value: 'HARD_BLOCK', label: 'HARD_BLOCK' },
            ]"
            @update:model-value="newBudget.guardrail_mode = $event as 'SOFT_WARNING' | 'HARD_BLOCK'"
          />
        </div>
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('header.currency') }}</label>
          <UiSelect
            v-model="newBudget.currency_code"
            :options="appStore.activeCurrencies.map((c) => ({ value: c.code, label: c.code }))"
          />
        </div>
      </div>

      <div class="flex justify-end gap-2">
        <UiButton type="button" variant="outline" size="sm" @click="activeModal = 'none'">
          {{ t('common.cancel') }}
        </UiButton>
        <UiButton type="submit" size="sm" :disabled="formSubmitting">
          {{ formSubmitting ? t('common.saving') : t('budget.actions.newBudget') }}
        </UiButton>
      </div>
    </form>

    <!-- Modal / Inline Panel: Create Budget Line -->
    <form
      v-if="activeModal === 'create-line'"
      class="jl-card rounded-lg p-5 space-y-4"
      @submit.prevent="handleCreateLine"
    >
      <div class="flex items-center justify-between border-b border-[var(--jl-border)] pb-3">
        <h2 class="text-sm font-semibold">{{ t('budget.actions.newLine') }}</h2>
        <UiButton type="button" variant="ghost" size="icon" @click="activeModal = 'none'">
          <X class="h-4 w-4" />
        </UiButton>
      </div>

      <UiAlert v-if="formError" variant="destructive">
        {{ formError }}
      </UiAlert>

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('budget.views.budgets') }}</label>
          <UiSelect
            v-model="newLine.budget_id"
            :options="budgetsList.map((b) => ({ value: b.id, label: `${b.code} — ${b.name}` }))"
          />
        </div>
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('budget.columns.categoryCode') }}</label>
          <UiInput v-model="newLine.category_code" placeholder="RAW-MAT" class="font-mono" />
        </div>
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('budget.columns.lineName') }}</label>
          <UiInput v-model="newLine.name" placeholder="Raw Materials & Packaging" />
        </div>
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('budget.columns.approved') }}</label>
          <UiInput v-model="newLine.approved_amount" placeholder="10000.00" class="font-mono tabular-nums" />
        </div>
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('header.currency') }}</label>
          <UiSelect
            v-model="newLine.currency_code"
            :options="appStore.activeCurrencies.map((c) => ({ value: c.code, label: c.code }))"
          />
        </div>
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('budget.columns.guardrail') }}</label>
          <UiSelect
            :model-value="newLine.guardrail_mode || '__inherit__'"
            :options="[
              { value: '__inherit__', label: t('budget.inheritBudget') },
              { value: 'SOFT_WARNING', label: 'SOFT_WARNING' },
              { value: 'HARD_BLOCK', label: 'HARD_BLOCK' },
            ]"
            @update:model-value="newLine.guardrail_mode = $event === '__inherit__' ? '' : ($event as 'SOFT_WARNING' | 'HARD_BLOCK')"
          />
        </div>
      </div>

      <div class="flex justify-end gap-2">
        <UiButton type="button" variant="outline" size="sm" @click="activeModal = 'none'">
          {{ t('common.cancel') }}
        </UiButton>
        <UiButton type="submit" size="sm" :disabled="formSubmitting">
          {{ formSubmitting ? t('common.saving') : t('budget.actions.newLine') }}
        </UiButton>
      </div>
    </form>

    <!-- Modal / Inline Panel: Budget Transfer -->
    <form
      v-if="activeModal === 'transfer'"
      class="jl-card rounded-lg p-5 space-y-4"
      @submit.prevent="handleTransfer"
    >
      <div class="flex items-center justify-between border-b border-[var(--jl-border)] pb-3">
        <h2 class="text-sm font-semibold">{{ t('budget.actions.transfer') }}</h2>
        <UiButton type="button" variant="ghost" size="icon" @click="activeModal = 'none'">
          <X class="h-4 w-4" />
        </UiButton>
      </div>

      <UiAlert v-if="formError" variant="destructive">
        {{ formError }}
      </UiAlert>

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('budget.transfer.fromLine') }}</label>
          <UiSelect
            :model-value="transferForm.from_budget_line_id || '__none__'"
            :options="[
              { value: '__none__', label: '—' },
              ...linesList.map((l) => ({
                value: l.id,
                label: `${l.category_code} — ${l.name} (${l.available_base} ${l.base_currency_code})`,
              })),
            ]"
            @update:model-value="transferForm.from_budget_line_id = $event === '__none__' ? '' : $event"
          />
        </div>
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('budget.transfer.toLine') }}</label>
          <UiSelect
            :model-value="transferForm.to_budget_line_id || '__none__'"
            :options="[
              { value: '__none__', label: '—' },
              ...linesList.map((l) => ({
                value: l.id,
                label: `${l.category_code} — ${l.name}`,
              })),
            ]"
            @update:model-value="transferForm.to_budget_line_id = $event === '__none__' ? '' : $event"
          />
        </div>
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('budget.columns.transferAmount') }}</label>
          <UiInput v-model="transferForm.amount" placeholder="500.00" class="font-mono tabular-nums" />
        </div>
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('budget.columns.transferReason') }}</label>
          <UiInput v-model="transferForm.reason" :placeholder="t('budget.transfer.reasonPlaceholder')" />
        </div>
      </div>

      <div class="flex justify-end gap-2">
        <UiButton type="button" variant="outline" size="sm" @click="activeModal = 'none'">
          {{ t('common.cancel') }}
        </UiButton>
        <UiButton type="submit" size="sm" :disabled="formSubmitting">
          {{ formSubmitting ? t('common.saving') : t('budget.actions.executeTransfer') }}
        </UiButton>
      </div>
    </form>

    <!-- Main Backend-Driven ServerDataTable -->
    <UiServerDataTable
      v-if="viewMode === 'lines'"
      page-key="budget-lines"
      :columns="lineColumns"
      :data="linesList"
      :meta="linesMeta"
      :table-query="tableQuery"
      :tabs="lineTabs"
      :is-loading="linesQuery.isLoading.value"
      :is-error="linesQuery.isError.value"
      @row-click="handleLineClick"
      @retry="linesQuery.refetch()"
    />

    <UiServerDataTable
      v-else-if="viewMode === 'budgets'"
      page-key="budgets"
      :columns="budgetColumns"
      :data="budgetsList"
      :meta="budgetsMeta"
      :table-query="tableQuery"
      :tabs="budgetTabs"
      :is-loading="budgetsQuery.isLoading.value"
      :is-error="budgetsQuery.isError.value"
      @row-click="handleBudgetClick"
      @retry="budgetsQuery.refetch()"
    />

    <UiServerDataTable
      v-else-if="viewMode === 'transfers'"
      page-key="budget-transfers"
      :columns="transferColumns"
      :data="transfersList"
      :meta="transfersMeta"
      :table-query="tableQuery"
      :is-loading="transfersQuery.isLoading.value"
      :is-error="transfersQuery.isError.value"
      @retry="transfersQuery.refetch()"
    />

    <FinanceCashFlowForecastPanel v-else />

    <!-- Budget Line Inspection Drawer -->
    <UiSlideOverDrawer
      :open="drawerOpen"
      :title="selectedLine?.name ?? t('drawer.title')"
      :subtitle="selectedLine?.category_code"
      @update:open="drawerOpen = $event"
    >
      <template #metadata>
        <template v-if="selectedLine">
          <div class="flex items-center justify-between rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] px-4 py-3 text-xs">
            <span class="flex items-center gap-1.5 font-medium">
              <ShieldAlert class="h-4 w-4 text-[var(--jl-accent)]" />
              {{ t('budget.columns.guardrail') }}
            </span>
            <UiBadge :variant="guardrailVariant(selectedLine.effective_guardrail_mode)">
              {{ selectedLine.effective_guardrail_mode }}
            </UiBadge>
          </div>

          <dl class="divide-y divide-[var(--jl-border)] rounded-md border border-[var(--jl-border)]">
            <div class="flex items-center justify-between px-4 py-2.5 text-xs">
              <dt class="text-[var(--jl-text-subtle)]">{{ t('budget.columns.approved') }} (Original)</dt>
              <dd class="font-mono font-semibold tabular-nums">
                {{ formatMoney(selectedLine.approved_amount, selectedLine.currency_code, appStore.currencies) }}
              </dd>
            </div>
            <div class="flex items-center justify-between px-4 py-2.5 text-xs">
              <dt class="text-[var(--jl-text-subtle)]">{{ t('budget.columns.approved') }} ({{ selectedLine.base_currency_code }})</dt>
              <dd class="font-mono tabular-nums">
                {{ formatMoney(selectedLine.approved_base_amount, selectedLine.base_currency_code, appStore.currencies) }}
              </dd>
            </div>
            <div class="flex items-center justify-between px-4 py-2.5 text-xs">
              <dt class="text-[var(--jl-text-subtle)]">{{ t('budget.columns.committed') }}</dt>
              <dd class="font-mono tabular-nums">
                {{ formatMoney(selectedLine.committed_base, selectedLine.base_currency_code, appStore.currencies) }}
              </dd>
            </div>
            <div class="flex items-center justify-between px-4 py-2.5 text-xs">
              <dt class="text-[var(--jl-text-subtle)]">{{ t('dashboard.kpi.approvedNotCommitted') }}</dt>
              <dd class="font-mono tabular-nums">
                {{ formatMoney(selectedLine.approved_not_committed_base, selectedLine.base_currency_code, appStore.currencies) }}
              </dd>
            </div>
            <div class="flex items-center justify-between px-4 py-2.5 text-xs">
              <dt class="text-[var(--jl-text-subtle)]">{{ t('budget.columns.paid') }}</dt>
              <dd class="font-mono tabular-nums">
                {{ formatMoney(selectedLine.paid_base, selectedLine.base_currency_code, appStore.currencies) }}
              </dd>
            </div>
            <div class="flex items-center justify-between px-4 py-2.5 text-xs">
              <dt class="text-[var(--jl-text-subtle)]">{{ t('budget.columns.available') }}</dt>
              <dd class="font-mono font-semibold tabular-nums text-[var(--jl-text)]">
                {{ formatMoney(selectedLine.available_base, selectedLine.base_currency_code, appStore.currencies) }}
              </dd>
            </div>
            <div class="flex items-center justify-between px-4 py-2.5 text-xs">
              <dt class="text-[var(--jl-text-subtle)]">{{ t('dashboard.kpi.remainingToPay') }}</dt>
              <dd class="font-mono tabular-nums">
                {{ formatMoney(selectedLine.remaining_to_pay_base, selectedLine.base_currency_code, appStore.currencies) }}
              </dd>
            </div>
          </dl>

          <div class="flex justify-end">
            <UiButton size="sm" variant="outline" @click="openTransferFromLine(selectedLine)">
              <ArrowRightLeft class="h-3.5 w-3.5" />
              {{ t('budget.actions.transferFromLine') }}
            </UiButton>
          </div>
        </template>
      </template>
    </UiSlideOverDrawer>
  </div>
</template>
