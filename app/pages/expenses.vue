<script setup lang="ts">
import { computed, h, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useQuery } from '@tanstack/vue-query'
import { type ColumnDef } from '@tanstack/vue-table'
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  Kanban,
  Plus,
  ShieldAlert,
  Table2,
  UploadCloud,
  X,
  XCircle,
} from 'lucide-vue-next'
import { useAppStore } from '~/stores/app'
import { useServerTableQuery } from '~/composables/useServerTableQuery'
import {
  extractApiError,
  useApiClient,
  type BudgetLine,
  type PaginatedBudgetLines,
  type PaginatedPayees,
  type PaginatedPaymentRequests,
  type PaginatedRequestTypes,
  type PaginationMeta,
  type Payee,
  type PaymentRequest,
  type RequestType,
  type RequestsKanbanResponse,
} from '~/composables/useApiClient'
import {
  computeBaseAmount,
  formatMoney,
  parseDecimal,
  resolveDisplayMoney,
  sumManualTax,
} from '~/composables/useCurrencyFormat'
import type {
  ServerTablePreset,
  ServerTableTab,
} from '~/components/ui/ServerDataTable.vue'
import UiBadge from '~/components/ui/Badge.vue'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const appStore = useAppStore()
const api = useApiClient()

const displayView = ref<'table' | 'kanban'>('table')
type RequestKanbanColumn = RequestsKanbanResponse['data']['columns'][number]
const kanbanColumnsOverride = ref<Record<string, RequestKanbanColumn>>({})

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

const requestsQuery = useQuery<PaginatedPaymentRequests>({
  queryKey: [
    'payment-requests',
    tableQuery.apiQueryParams,
    currencyParam,
    () => appStore.activeDepartment,
    () => appStore.activeCompanyId,
  ],
  enabled: () => displayView.value === 'table',
  queryFn: async () => {
    const qState = tableQuery.state.value
    const { data, error } = await api.GET('/api/v1/requests', {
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

const requestsKanbanQuery = useQuery<RequestsKanbanResponse>({
  queryKey: [
    'payment-requests-kanban',
    () => tableQuery.state.value.dept,
    () => tableQuery.state.value.q,
    currencyParam,
    () => appStore.activeDepartment,
    () => appStore.activeCompanyId,
  ],
  enabled: () => displayView.value === 'kanban',
  queryFn: async () => {
    kanbanColumnsOverride.value = {}
    const qState = tableQuery.state.value
    const { data, error } = await api.GET('/api/v1/requests/kanban', {
      params: {
        query: {
          dept: qState.dept !== 'all' ? qState.dept : appStore.activeDepartment,
          q: qState.q || undefined,
          currency: currencyParam.value,
          page: 1,
          pageSize: 10,
        },
      },
    })
    if (error || !data) {
      throw new Error(extractApiError(error, t('table.error')).message)
    }
    return data
  },
})

const kanbanColumns = computed<RequestKanbanColumn[]>(() => {
  const base = requestsKanbanQuery.data.value?.data.columns ?? []
  return base.map((col) => kanbanColumnsOverride.value[col.status] ?? col)
})

async function loadKanbanColumnPage(status: string, nextPage: number): Promise<void> {
  const qState = tableQuery.state.value
  const safePage = Math.max(1, nextPage)
  const { data } = await api.GET('/api/v1/requests/kanban', {
    params: {
      query: {
        dept: qState.dept !== 'all' ? qState.dept : appStore.activeDepartment,
        q: qState.q || undefined,
        currency: currencyParam.value,
        column: status,
        page: safePage,
        pageSize: 10,
      },
    },
  })
  const updated = data?.data.columns.find((c) => c.status === status)
  if (updated) {
    kanbanColumnsOverride.value = {
      ...kanbanColumnsOverride.value,
      [status]: updated,
    }
  }
}

const budgetLinesQuery = useQuery<PaginatedBudgetLines>({
  queryKey: ['expenses-budget-lines', () => appStore.activeCompanyId],
  queryFn: async () => {
    const { data, error } = await api.GET('/api/v1/budget-lines', {
      params: { query: { pageSize: 100 } },
    })
    if (error || !data) {
      return {
        data: [],
        meta: { page: 1, pageSize: 100, total: 0, totalPages: 1, tabCounts: {}, aggregates: {} },
      }
    }
    return data
  },
})

const requestTypesQuery = useQuery<PaginatedRequestTypes>({
  queryKey: ['expenses-request-types', () => appStore.activeCompanyId],
  queryFn: async () => {
    const { data, error } = await api.GET('/api/v1/request-types', {
      params: { query: { pageSize: 50 } },
    })
    if (error || !data) {
      return {
        data: [],
        meta: { page: 1, pageSize: 50, total: 0, totalPages: 1, tabCounts: {}, aggregates: {} },
      }
    }
    return data
  },
})

const payeesQuery = useQuery<PaginatedPayees>({
  queryKey: ['expenses-payees', () => appStore.activeCompanyId],
  queryFn: async () => {
    const { data, error } = await api.GET('/api/v1/payees', {
      params: { query: { pageSize: 100 } },
    })
    if (error || !data) {
      return {
        data: [],
        meta: { page: 1, pageSize: 100, total: 0, totalPages: 1, tabCounts: {}, aggregates: {} },
      }
    }
    return data
  },
})

const tableRows = computed<PaymentRequest[]>(() => requestsQuery.data.value?.data ?? [])
const tableMeta = computed<PaginationMeta>(
  () =>
    requestsQuery.data.value?.meta ?? {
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

const requestTabs = computed<ServerTableTab[]>(() => [
  { id: 'all', label: t('table.tabs.all'), countKey: 'all' },
  { id: 'DRAFT', label: t('expenses.tabs.draft'), countKey: 'DRAFT' },
  { id: 'PENDING_APPROVAL', label: t('expenses.tabs.pending'), countKey: 'PENDING_APPROVAL' },
  { id: 'APPROVED', label: t('expenses.tabs.approved'), countKey: 'APPROVED' },
  { id: 'REJECTED', label: t('expenses.tabs.rejected'), countKey: 'REJECTED' },
  { id: 'COMMITTED', label: t('expenses.tabs.committed'), countKey: 'COMMITTED' },
  { id: 'PAID', label: t('expenses.tabs.paid'), countKey: 'PAID' },
])

const requestPresets = computed<ServerTablePreset[]>(() => [
  {
    id: 'all',
    label: t('table.tabs.all'),
    patch: { tab: 'all', sortBy: 'created_at', sortDir: 'desc' },
  },
  {
    id: 'pending',
    label: t('expenses.presets.myPending'),
    patch: { tab: 'PENDING_APPROVAL', sortBy: 'created_at', sortDir: 'desc' },
  },
  {
    id: 'overdue7d',
    label: t('table.presets.overdue7d'),
    patch: { tab: 'PENDING_APPROVAL', sortBy: 'needed_by_date', sortDir: 'asc' },
  },
  {
    id: 'thisMonthPaid',
    label: t('table.presets.thisMonthPaid'),
    patch: { tab: 'PAID', sortBy: 'updated_at', sortDir: 'desc' },
  },
  {
    id: 'highestAmount',
    label: t('expenses.presets.highestAmount'),
    patch: { tab: 'all', sortBy: 'base_amount', sortDir: 'desc' },
  },
])

function statusVariant(
  status: string,
): 'success' | 'warning' | 'destructive' | 'gold' | 'default' {
  if (status === 'APPROVED' || status === 'PAID') return 'success'
  if (status === 'PENDING_APPROVAL') return 'warning'
  if (status === 'REJECTED' || status === 'CANCELLED') return 'destructive'
  if (status === 'COMMITTED') return 'gold'
  return 'default'
}

function displayRowAmount(row: PaymentRequest): string {
  const resolved = resolveDisplayMoney({
    originalAmount: row.total_amount,
    originalCurrencyCode: row.currency_code,
    baseAmount: row.base_amount,
    baseCurrencyCode: row.base_currency_code,
    displayMode: appStore.activeCurrency,
    currencies: appStore.currencies,
  })
  return formatMoney(resolved.amount, resolved.currencyCode, appStore.currencies)
}

function departmentNameFor(id: string): string {
  return appStore.departments.find((d) => d.id === id)?.name ?? '—'
}

function budgetLineFor(id: string | null): BudgetLine | undefined {
  if (!id) return undefined
  return budgetLines.value.find((l) => l.id === id)
}

function isRowOverBudget(row: PaymentRequest): boolean {
  if (row.over_budget_justification || row.emergency_override_reason) return true
  const line = budgetLineFor(row.budget_line_id)
  if (!line) return false
  return parseDecimal(row.base_amount) > parseDecimal(line.available_base)
}

const columns = computed<ColumnDef<PaymentRequest, unknown>[]>(() => [
  {
    id: 'request_no',
    accessorKey: 'request_no',
    header: () => t('expenses.columns.requestNo'),
    cell: ({ row }) =>
      h('span', { class: 'font-mono text-xs font-semibold tabular-nums' }, row.original.request_no),
  },
  {
    id: 'title',
    accessorKey: 'title',
    header: () => t('expenses.columns.title'),
    cell: ({ row }) =>
      h('div', { class: 'flex items-center gap-2' }, [
        h('span', { class: 'font-medium text-[var(--jl-text)]' }, row.original.title),
        isRowOverBudget(row.original)
          ? h(UiBadge, { variant: 'warning' }, () => t('dashboard.actionQueue.overBudgetBadge'))
          : null,
      ]),
  },
  {
    id: 'tax_invoice_no',
    accessorKey: 'tax_invoice_no',
    enableSorting: false,
    header: () => t('expenses.fields.taxInvoiceNo'),
    cell: ({ row }) =>
      h(
        'span',
        { class: 'font-mono text-xs text-[var(--jl-text-muted)]' },
        row.original.tax_invoice_no || '—',
      ),
  },
  {
    id: 'base_amount',
    accessorKey: 'base_amount',
    header: () => t('expenses.columns.amount'),
    cell: ({ row }) =>
      h('div', { class: 'text-right font-mono text-xs tabular-nums' }, [
        h('div', { class: 'font-semibold text-[var(--jl-text)]' }, displayRowAmount(row.original)),
        h(
          'div',
          { class: 'text-[10px] text-[var(--jl-text-subtle)]' },
          `${formatMoney(row.original.total_amount, row.original.currency_code, appStore.currencies)}`,
        ),
      ]),
  },
  {
    id: 'status',
    accessorKey: 'status',
    header: () => t('table.columns.status'),
    cell: ({ row }) =>
      h(UiBadge, { variant: statusVariant(row.original.status) }, () => row.original.status),
  },
  {
    id: 'created_at',
    accessorKey: 'created_at',
    header: () => t('table.columns.updatedAt'),
    cell: ({ row }) =>
      h(
        'span',
        { class: 'text-xs text-[var(--jl-text-subtle)] tabular-nums' },
        new Date(row.original.created_at).toLocaleDateString(),
      ),
  },
])

// Drawer state + URL deep-link (?focus=<id>)
const drawerOpen = ref(false)
const selectedRequest = ref<PaymentRequest | null>(null)
const focusedMobileId = ref<string | null>(null)

function openRequestDrawer(row: PaymentRequest): void {
  selectedRequest.value = row
  focusedMobileId.value = row.id
  drawerOpen.value = true
}

watch(
  () => route.query.focus,
  (focusId) => {
    if (typeof focusId === 'string' && focusId.length > 0) {
      focusedMobileId.value = focusId
      const found = tableRows.value.find((r) => r.id === focusId) ?? null
      selectedRequest.value = found
      if (typeof window !== 'undefined' && window.innerWidth >= 768) {
        drawerOpen.value = true
      }
    }
  },
  { immediate: true },
)

const focusedMobileRequest = computed<PaymentRequest | null>(() => {
  if (focusedMobileId.value) {
    const exact = tableRows.value.find((r) => r.id === focusedMobileId.value)
    if (exact) return exact
  }
  return tableRows.value.find((r) => r.status === 'PENDING_APPROVAL') ?? tableRows.value[0] ?? null
})

// Mobile 1-Tap Actions
const mobileActionBusy = ref(false)
const mobileError = ref<string | null>(null)
const mobileRejectId = ref<string | null>(null)
const mobileRejectReason = ref('')

async function handleMobileApprove(req: PaymentRequest): Promise<void> {
  mobileActionBusy.value = true
  mobileError.value = null
  try {
    const { error } = await api.POST('/api/v1/requests/{id}/approve', {
      params: { path: { id: req.id } },
      body: { note: null },
    })
    if (error) {
      mobileError.value = extractApiError(error, t('table.error')).message
      return
    }
    await requestsQuery.refetch()
  } finally {
    mobileActionBusy.value = false
  }
}

async function handleMobileRejectConfirm(): Promise<void> {
  if (!mobileRejectId.value || !mobileRejectReason.value.trim()) return
  mobileActionBusy.value = true
  mobileError.value = null
  try {
    const { error } = await api.POST('/api/v1/requests/{id}/reject', {
      params: { path: { id: mobileRejectId.value } },
      body: { note: mobileRejectReason.value.trim() },
    })
    if (error) {
      mobileError.value = extractApiError(error, t('table.error')).message
      return
    }
    mobileRejectId.value = null
    mobileRejectReason.value = ''
    await requestsQuery.refetch()
  } finally {
    mobileActionBusy.value = false
  }
}

// Create New Payment Request Form
const createOpen = ref(false)
const createSubmitting = ref(false)
const createError = ref<string | null>(null)
const createSuccess = ref<string | null>(null)
const stagedReceiptFile = ref<File | null>(null)
const stagedDragActive = ref(false)
const stagedFileInput = ref<HTMLInputElement | null>(null)

const newReq = ref({
  department_id: '',
  budget_line_id: '',
  request_type_id: '',
  payee_id: '',
  title: '',
  description: '',
  currency_code: 'USD',
  subtotal_amount: '',
  tax_amount: '0.00',
  total_amount: '',
  tax_invoice_no: '',
  tax_note: '',
  over_budget_justification: '',
  needed_by_date: '',
  custom_fields: {} as Record<string, unknown>,
})

watch(
  () => route.query.new,
  (val) => {
    if (val === '1') {
      createOpen.value = true
    }
  },
  { immediate: true },
)

function handleSubtotalOrTaxInput(): void {
  newReq.value.total_amount = sumManualTax(
    newReq.value.subtotal_amount,
    newReq.value.tax_amount,
  )
}

const selectedCurrencyMeta = computed(() =>
  appStore.activeCurrencies.find((c) => c.code === newReq.value.currency_code) ??
  appStore.activeCurrencies[0],
)

const liveBasePreviewAmount = computed(() =>
  computeBaseAmount(
    newReq.value.total_amount || newReq.value.subtotal_amount,
    selectedCurrencyMeta.value?.rate_to_base ?? '1',
  ),
)

const selectedBudgetLineObj = computed(() =>
  budgetLines.value.find((l) => l.id === newReq.value.budget_line_id),
)

const willExceedBudget = computed(() => {
  const line = selectedBudgetLineObj.value
  if (!line) return false
  return liveBasePreviewAmount.value > parseDecimal(line.available_base)
})

function handleStagedFileDrop(event: DragEvent): void {
  stagedDragActive.value = false
  const file = event.dataTransfer?.files?.[0]
  if (file) {
    stagedReceiptFile.value = file
  }
}

function handleStagedFileChange(event: Event): void {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (file) {
    stagedReceiptFile.value = file
  }
  input.value = ''
}

async function uploadStagedReceipt(requestId: string, file: File): Promise<void> {
  const mimeType = file.type || 'application/octet-stream'
  const { data: presignRes, error: presignErr } = await api.POST('/api/v1/documents/presign', {
    body: {
      entity_type: 'PAYMENT_REQUEST',
      entity_id: requestId,
      doc_type: 'RECEIPT',
      file_name: file.name,
      mime_type: mimeType,
      size_bytes: file.size,
      mark_uploaded: false,
    },
  })
  if (presignErr || !presignRes) {
    throw new Error(extractApiError(presignErr, t('receipts.uploadFailed')).message)
  }
  const attId = (presignRes.data.attachment as { id: string }).id
  if (presignRes.data.storageProvider === 'R2') {
    await fetch(presignRes.data.uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': mimeType },
      body: file,
    })
  }
  await api.POST('/api/v1/documents/{id}/confirm', {
    params: { path: { id: attId } },
  })
}

async function handleCreateRequest(submitImmediately: boolean): Promise<void> {
  createError.value = null
  createSuccess.value = null

  const deptId = newReq.value.department_id || appStore.departments[0]?.id || ''
  if (!deptId || !newReq.value.title.trim() || !newReq.value.subtotal_amount.trim()) {
    createError.value = t('expenses.errors.required')
    return
  }

  createSubmitting.value = true
  try {
    const { data: created, error } = await api.POST('/api/v1/requests', {
      body: {
        department_id: deptId,
        budget_line_id: newReq.value.budget_line_id || null,
        request_type_id: newReq.value.request_type_id || null,
        payee_id: newReq.value.payee_id || null,
        title: newReq.value.title.trim(),
        description: newReq.value.description.trim() || null,
        subtotal_amount: newReq.value.subtotal_amount.trim(),
        tax_amount: newReq.value.tax_amount.trim() || '0.00',
        total_amount: newReq.value.total_amount.trim() || newReq.value.subtotal_amount.trim(),
        tax_invoice_no: newReq.value.tax_invoice_no.trim() || null,
        tax_note: newReq.value.tax_note.trim() || null,
        currency_code: newReq.value.currency_code,
        over_budget_justification: newReq.value.over_budget_justification.trim() || null,
        needed_by_date: newReq.value.needed_by_date
          ? new Date(newReq.value.needed_by_date).toISOString()
          : null,
        custom_fields: newReq.value.custom_fields,
      },
    })

    if (error || !created) {
      createError.value = extractApiError(error, t('table.error')).message
      return
    }

    const reqRecord = created.data
    if (stagedReceiptFile.value) {
      await uploadStagedReceipt(reqRecord.id, stagedReceiptFile.value)
    }

    if (submitImmediately) {
      const { error: submitErr } = await api.POST('/api/v1/requests/{id}/submit', {
        params: { path: { id: reqRecord.id } },
        body: {
          over_budget_justification: newReq.value.over_budget_justification.trim() || null,
        },
      })
      if (submitErr) {
        const parsed = extractApiError(submitErr, t('table.error'))
        createError.value = parsed.message
        createOpen.value = false
        openRequestDrawer(reqRecord)
        await requestsQuery.refetch()
        return
      }
    }

    createOpen.value = false
    stagedReceiptFile.value = null
    newReq.value.title = ''
    newReq.value.description = ''
    newReq.value.subtotal_amount = ''
    newReq.value.tax_amount = '0.00'
    newReq.value.total_amount = ''
    newReq.value.tax_invoice_no = ''
    newReq.value.over_budget_justification = ''
    newReq.value.custom_fields = {}
    createSuccess.value = `${reqRecord.request_no} — ${t('expenses.messages.created')}`
    await requestsQuery.refetch()
    if (displayView.value === 'kanban') {
      await requestsKanbanQuery.refetch()
    }
  } finally {
    createSubmitting.value = false
  }
}
</script>

<template>
  <div class="space-y-6 pb-24 md:pb-6">
    <!-- Header -->
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 class="text-xl font-semibold tracking-tight text-[var(--jl-text)]">
          {{ t('workspaces.expenses.title') }}
        </h1>
        <p class="mt-1 text-sm text-[var(--jl-text-muted)]">
          {{ t('workspaces.expenses.subtitle') }}
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <div
          class="hidden md:inline-flex items-center rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-0.5 text-xs"
        >
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded px-2.5 py-1 font-medium cursor-pointer"
            :class="
              displayView === 'table'
                ? 'bg-[var(--jl-card)] text-[var(--jl-text)] border border-[var(--jl-border)]'
                : 'text-[var(--jl-text-muted)] border border-transparent'
            "
            @click="displayView = 'table'"
          >
            <Table2 class="h-3.5 w-3.5" />
            {{ t('projects.views.table') }}
          </button>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded px-2.5 py-1 font-medium cursor-pointer"
            :class="
              displayView === 'kanban'
                ? 'bg-[var(--jl-card)] text-[var(--jl-text)] border border-[var(--jl-border)]'
                : 'text-[var(--jl-text-muted)] border border-transparent'
            "
            @click="displayView = 'kanban'"
          >
            <Kanban class="h-3.5 w-3.5" />
            {{ t('projects.views.kanban') }}
          </button>
        </div>

        <NuxtLink to="/hr?view=claims">
          <UiButton variant="outline" size="md">
            {{ t('hr.tabs.claims') }}
          </UiButton>
        </NuxtLink>
        <UiButton variant="default" size="md" @click="createOpen = !createOpen">
          <Plus class="h-4 w-4" />
          {{ t('expenses.newRequest') }} (N)
        </UiButton>
      </div>
    </div>

    <div
      v-if="createSuccess"
      class="flex items-center justify-between rounded-md border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
    >
      <span>{{ createSuccess }}</span>
      <button type="button" class="cursor-pointer" @click="createSuccess = null">
        <X class="h-3.5 w-3.5" />
      </button>
    </div>

    <!-- New Payment Request Form -->
    <form
      v-if="createOpen"
      class="jl-card rounded-lg p-5 space-y-4"
      @submit.prevent="handleCreateRequest(true)"
    >
      <div class="flex items-center justify-between border-b border-[var(--jl-border)] pb-3">
        <h2 class="text-sm font-semibold">{{ t('expenses.newRequest') }}</h2>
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
            v-model="newReq.department_id"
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
            v-model="newReq.budget_line_id"
            class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm"
          >
            <option value="">—</option>
            <option v-for="l in budgetLines" :key="l.id" :value="l.id">
              {{ l.category_code }} — {{ l.name }} ({{ formatMoney(l.available_base, l.base_currency_code, appStore.currencies) }})
            </option>
          </select>
        </div>

        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('expenses.fields.payee') }}</label>
          <select
            v-model="newReq.payee_id"
            class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm"
          >
            <option value="">—</option>
            <option v-for="p in payees" :key="p.id" :value="p.id">
              {{ p.name }} ({{ p.code }})
            </option>
          </select>
        </div>

        <div class="space-y-1 sm:col-span-2">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('expenses.columns.title') }}</label>
          <UiInput v-model="newReq.title" :placeholder="t('expenses.fields.titlePlaceholder')" />
        </div>

        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('expenses.fields.requestType') }}</label>
          <select
            v-model="newReq.request_type_id"
            class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm"
          >
            <option value="">—</option>
            <option v-for="rt in requestTypes" :key="rt.id" :value="rt.id">
              {{ rt.name }}
            </option>
          </select>
        </div>

        <!-- Manual Tax Inputs + Currency -->
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('header.currency') }}</label>
          <select
            v-model="newReq.currency_code"
            class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm"
          >
            <option v-for="c in appStore.activeCurrencies" :key="c.code" :value="c.code">
              {{ c.code }} ({{ c.symbol }})
            </option>
          </select>
        </div>

        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('expenses.fields.subtotal') }}</label>
          <input
            v-model="newReq.subtotal_amount"
            type="text"
            placeholder="0.00"
            class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm font-mono tabular-nums"
            @input="handleSubtotalOrTaxInput"
          />
        </div>

        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('expenses.fields.taxAmount') }}</label>
          <input
            v-model="newReq.tax_amount"
            type="text"
            placeholder="0.00"
            class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm font-mono tabular-nums"
            @input="handleSubtotalOrTaxInput"
          />
        </div>

        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('expenses.fields.totalAmount') }}</label>
          <UiInput v-model="newReq.total_amount" placeholder="0.00" class="font-mono tabular-nums font-semibold" />
        </div>

        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('expenses.fields.taxInvoiceNo') }}</label>
          <UiInput v-model="newReq.tax_invoice_no" placeholder="INV-2026-001" class="font-mono" />
        </div>

        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('expenses.fields.neededByDate') }}</label>
          <input
            v-model="newReq.needed_by_date"
            type="date"
            class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm"
          />
        </div>
      </div>

      <!-- Live FX Conversion Preview + Receipt Dropzone -->
      <div class="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div class="rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-3.5 space-y-2">
          <div class="text-xs font-semibold text-[var(--jl-text)]">
            {{ t('expenses.fields.liveFxPreview') }}
          </div>
          <div class="flex items-center justify-between text-xs font-mono tabular-nums">
            <span class="text-[var(--jl-text-muted)]">
              {{ newReq.total_amount || '0.00' }} {{ newReq.currency_code }} × {{ selectedCurrencyMeta?.rate_to_base ?? '1.000000' }}
            </span>
            <span class="text-sm font-semibold text-[var(--jl-accent)]">
              = {{ formatMoney(liveBasePreviewAmount, appStore.baseCurrencyCode, appStore.currencies) }}
            </span>
          </div>

          <!-- Guardrail Preview -->
          <div
            v-if="willExceedBudget && selectedBudgetLineObj"
            class="mt-2 rounded-md border p-2.5 text-xs space-y-2"
            :class="
              selectedBudgetLineObj.effective_guardrail_mode === 'HARD_BLOCK'
                ? 'border-red-300 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200'
                : 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200'
            "
          >
            <div class="flex items-center gap-1.5 font-semibold">
              <ShieldAlert
                v-if="selectedBudgetLineObj.effective_guardrail_mode === 'HARD_BLOCK'"
                class="h-4 w-4"
              />
              <AlertTriangle v-else class="h-4 w-4" />
              {{
                selectedBudgetLineObj.effective_guardrail_mode === 'HARD_BLOCK'
                  ? t('expenses.guardrail.hardBlockWarning')
                  : t('expenses.guardrail.softWarning')
              }}
            </div>
            <textarea
              v-model="newReq.over_budget_justification"
              rows="2"
              :placeholder="t('expenses.fields.overBudgetPlaceholder')"
              class="w-full rounded border border-[var(--jl-border)] bg-[var(--jl-card)] px-2.5 py-1.5 text-xs text-[var(--jl-text)]"
            />
          </div>
        </div>

        <!-- Drag-and-drop Receipt Staging -->
        <div
          class="flex flex-col items-center justify-center rounded-md border border-dashed p-4 text-center transition-colors cursor-pointer"
          :class="
            stagedDragActive
              ? 'border-[var(--jl-accent)] bg-[#B3202F]/5'
              : 'border-[var(--jl-border-strong)] bg-[var(--jl-surface)]'
          "
          @dragover.prevent="stagedDragActive = true"
          @dragleave.prevent="stagedDragActive = false"
          @drop.prevent="handleStagedFileDrop"
          @click="stagedFileInput?.click()"
        >
          <input
            ref="stagedFileInput"
            type="file"
            accept=".pdf,image/*"
            class="hidden"
            @change="handleStagedFileChange"
          />
          <UploadCloud class="h-5 w-5 text-[var(--jl-text-muted)]" />
          <div class="mt-1 text-xs font-medium text-[var(--jl-text)]">
            {{ stagedReceiptFile ? stagedReceiptFile.name : t('receipts.dropzoneTitle') }}
          </div>
          <div class="text-[11px] text-[var(--jl-text-subtle)]">
            {{ t('receipts.dropzoneHint') }}
          </div>
        </div>
      </div>

      <DynamicCustomFields v-model="newReq.custom_fields" entity-type="PAYMENT_REQUEST" />

      <div class="flex flex-wrap justify-end gap-2">
        <UiButton type="button" variant="outline" size="sm" @click="createOpen = false">
          {{ t('common.cancel') }}
        </UiButton>
        <UiButton
          type="button"
          variant="outline"
          size="sm"
          :disabled="createSubmitting"
          @click="handleCreateRequest(false)"
        >
          {{ t('expenses.actions.saveDraft') }}
        </UiButton>
        <UiButton type="submit" size="sm" :disabled="createSubmitting">
          {{ createSubmitting ? t('common.saving') : t('expenses.actions.createAndSubmit') }}
        </UiButton>
      </div>
    </form>

    <!-- Desktop High-Density Server-Driven Table or Kanban Board -->
    <div class="hidden md:block">
      <UiServerDataTable
        v-if="displayView === 'table'"
        page-key="expenses"
        :columns="columns"
        :data="tableRows"
        :meta="tableMeta"
        :table-query="tableQuery"
        :tabs="requestTabs"
        :presets="requestPresets"
        :is-loading="requestsQuery.isLoading.value"
        :is-error="requestsQuery.isError.value"
        @row-click="openRequestDrawer"
        @retry="requestsQuery.refetch()"
      />

      <div v-else class="space-y-3">
        <div
          v-if="requestsKanbanQuery.isLoading.value"
          class="jl-card rounded-lg p-8 text-center text-xs text-[var(--jl-text-subtle)]"
        >
          {{ t('table.loading') }}
        </div>

        <div v-else class="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
          <div
            v-for="col in kanbanColumns"
            :key="col.status"
            class="jl-card flex flex-col rounded-lg overflow-hidden"
          >
            <div class="border-b border-[var(--jl-border)] bg-[var(--jl-surface)] px-3 py-2.5 space-y-1">
              <div class="flex items-center justify-between gap-2">
                <UiBadge :variant="statusVariant(col.status)">{{ col.status }}</UiBadge>
                <span class="font-mono text-xs font-semibold tabular-nums text-[var(--jl-text-muted)]">
                  {{ col.total }}
                </span>
              </div>
              <div class="font-mono text-[11px] font-semibold tabular-nums text-[var(--jl-text)]">
                {{ formatMoney(col.totalBaseAmount, appStore.baseCurrencyCode, appStore.currencies) }}
              </div>
            </div>

            <div class="flex-1 space-y-2 p-2.5">
              <div
                v-if="col.items.length === 0"
                class="rounded border border-dashed border-[var(--jl-border)] p-4 text-center text-[11px] text-[var(--jl-text-subtle)]"
              >
                {{ t('table.empty') }}
              </div>

              <button
                v-for="req in col.items"
                :key="req.id"
                type="button"
                class="w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] p-2.5 text-left space-y-1.5 hover:border-[var(--jl-border-strong)] cursor-pointer"
                @click="openRequestDrawer(req)"
              >
                <div class="flex items-center justify-between gap-1">
                  <span class="font-mono text-[10px] font-semibold text-[var(--jl-text-subtle)] tabular-nums">
                    {{ req.request_no }}
                  </span>
                  <UiBadge v-if="isRowOverBudget(req)" variant="warning">!</UiBadge>
                </div>
                <div class="text-xs font-medium text-[var(--jl-text)] line-clamp-2">
                  {{ req.title }}
                </div>
                <div class="flex items-center justify-between text-[11px] font-mono tabular-nums">
                  <span class="text-[var(--jl-text-subtle)]">{{ departmentNameFor(req.department_id) }}</span>
                  <span class="font-semibold text-[var(--jl-accent)]">{{ displayRowAmount(req) }}</span>
                </div>
              </button>
            </div>

            <div class="flex items-center justify-between border-t border-[var(--jl-border)] bg-[var(--jl-surface)]/50 px-2.5 py-1.5 text-[10px] tabular-nums">
              <span>{{ col.page }}/{{ Math.max(1, col.totalPages) }}</span>
              <div class="flex items-center gap-1">
                <button
                  type="button"
                  class="inline-flex h-6 w-6 items-center justify-center rounded border border-[var(--jl-border)] bg-[var(--jl-card)] disabled:opacity-40 cursor-pointer"
                  :disabled="col.page <= 1"
                  @click="loadKanbanColumnPage(col.status, col.page - 1)"
                >
                  <ChevronLeft class="h-3 w-3" />
                </button>
                <button
                  type="button"
                  class="inline-flex h-6 w-6 items-center justify-center rounded border border-[var(--jl-border)] bg-[var(--jl-card)] disabled:opacity-40 cursor-pointer"
                  :disabled="col.page >= col.totalPages"
                  @click="loadKanbanColumnPage(col.status, col.page + 1)"
                >
                  <ChevronRight class="h-3 w-3" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Mobile (<768px) 1-Tap Manager Approval Cards -->
    <div class="space-y-3 md:hidden">
      <div class="flex flex-wrap items-center gap-1.5">
        <button
          v-for="tab in requestTabs"
          :key="tab.id"
          type="button"
          class="rounded border px-2.5 py-1 text-xs font-medium cursor-pointer"
          :class="
            tableQuery.state.value.tab === tab.id
              ? 'border-[var(--jl-accent)] bg-[#B3202F]/10 text-[var(--jl-accent)]'
              : 'border-[var(--jl-border)] bg-[var(--jl-card)] text-[var(--jl-text-muted)]'
          "
          @click="tableQuery.setTab(tab.id)"
        >
          {{ tab.label }}
        </button>
      </div>

      <div
        v-if="mobileError"
        class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
      >
        {{ mobileError }}
      </div>

      <div
        v-if="requestsQuery.isLoading.value"
        class="jl-card rounded-lg p-6 text-center text-xs text-[var(--jl-text-subtle)]"
      >
        {{ t('table.loading') }}
      </div>

      <div
        v-else-if="tableRows.length === 0"
        class="jl-card rounded-lg p-6 text-center text-xs text-[var(--jl-text-subtle)]"
      >
        {{ t('table.empty') }}
      </div>

      <div
        v-for="req in tableRows"
        v-else
        :key="req.id"
        class="jl-card rounded-lg p-4 space-y-2.5 transition-colors"
        :class="
          focusedMobileRequest?.id === req.id
            ? 'border-[var(--jl-accent)]'
            : ''
        "
        @click="focusedMobileId = req.id"
      >
        <div class="flex items-start justify-between gap-2">
          <div>
            <div class="flex items-center gap-2">
              <span class="font-mono text-xs font-semibold tabular-nums text-[var(--jl-text)]">
                {{ req.request_no }}
              </span>
              <UiBadge
                :variant="isRowOverBudget(req) ? 'destructive' : 'success'"
              >
                {{
                  isRowOverBudget(req)
                    ? t('dashboard.actionQueue.overBudgetBadge')
                    : t('expenses.mobile.withinBudget')
                }}
              </UiBadge>
            </div>
            <h3 class="mt-1 text-sm font-semibold text-[var(--jl-text)]">
              {{ req.title }}
            </h3>
            <p class="text-xs text-[var(--jl-text-subtle)]">
              {{ departmentNameFor(req.department_id) }}
              <span v-if="req.tax_invoice_no"> · {{ req.tax_invoice_no }}</span>
            </p>
          </div>
          <UiBadge :variant="statusVariant(req.status)">
            {{ req.status }}
          </UiBadge>
        </div>

        <div class="grid grid-cols-2 gap-2 rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] px-3 py-2 text-xs">
          <div>
            <div class="text-[10px] text-[var(--jl-text-subtle)]">
              {{ t('expenses.drawer.originalTotal') }}
            </div>
            <div class="font-mono font-semibold tabular-nums">
              {{ formatMoney(req.total_amount, req.currency_code, appStore.currencies) }}
            </div>
          </div>
          <div class="text-right">
            <div class="text-[10px] text-[var(--jl-text-subtle)]">
              {{ t('expenses.drawer.lockedBaseTotal') }}
            </div>
            <div class="font-mono font-semibold tabular-nums text-[var(--jl-accent)]">
              {{ formatMoney(req.base_amount, req.base_currency_code, appStore.currencies) }}
            </div>
          </div>
        </div>

        <div
          v-if="mobileRejectId === req.id"
          class="space-y-2 rounded-md border border-red-200 bg-red-50/70 p-2.5"
          @click.stop
        >
          <textarea
            v-model="mobileRejectReason"
            rows="2"
            :placeholder="t('expenses.actions.rejectReasonPlaceholder')"
            class="w-full rounded border border-[var(--jl-border)] bg-[var(--jl-card)] px-2.5 py-1.5 text-xs"
          />
          <div class="flex justify-end gap-2">
            <UiButton size="sm" variant="outline" @click="mobileRejectId = null">
              {{ t('common.cancel') }}
            </UiButton>
            <UiButton
              size="sm"
              variant="destructive"
              :disabled="mobileActionBusy || !mobileRejectReason.trim()"
              @click="handleMobileRejectConfirm"
            >
              {{ t('expenses.actions.confirmReject') }}
            </UiButton>
          </div>
        </div>
      </div>

      <!-- Sticky Bottom 1-Tap Action Bar (<768px) -->
      <div
        v-if="focusedMobileRequest"
        class="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--jl-border)] bg-[var(--jl-card)] px-4 py-3 md:hidden"
      >
        <div class="mb-1.5 flex items-center justify-between text-[11px] text-[var(--jl-text-muted)]">
          <span class="font-mono font-semibold">{{ focusedMobileRequest.request_no }}</span>
          <span class="font-mono font-semibold tabular-nums">
            {{ formatMoney(focusedMobileRequest.base_amount, focusedMobileRequest.base_currency_code, appStore.currencies) }}
          </span>
        </div>
        <div class="grid grid-cols-3 gap-2">
          <UiButton
            size="md"
            variant="default"
            :disabled="mobileActionBusy || focusedMobileRequest.status !== 'PENDING_APPROVAL'"
            @click="handleMobileApprove(focusedMobileRequest)"
          >
            <Check class="h-4 w-4" />
            {{ t('expenses.actions.approve') }}
          </UiButton>
          <UiButton
            size="md"
            variant="destructive"
            :disabled="mobileActionBusy || focusedMobileRequest.status !== 'PENDING_APPROVAL'"
            @click="mobileRejectId = focusedMobileRequest.id"
          >
            <XCircle class="h-4 w-4" />
            {{ t('expenses.actions.reject') }}
          </UiButton>
          <UiButton
            size="md"
            variant="outline"
            @click="openRequestDrawer(focusedMobileRequest)"
          >
            <Eye class="h-4 w-4" />
            {{ t('expenses.mobile.viewReceipt') }}
          </UiButton>
        </div>
      </div>
    </div>

    <!-- Right Slide-Over Drawer -->
    <FinanceRequestDetailDrawer
      :open="drawerOpen"
      :request-id="selectedRequest?.id ?? null"
      :initial-request="selectedRequest"
      @update:open="drawerOpen = $event"
      @updated="requestsQuery.refetch(); if (displayView === 'kanban') requestsKanbanQuery.refetch()"
      @convert-commitment="router.push({ path: '/payments', query: { fromRequest: $event.id } })"
    />
  </div>
</template>
