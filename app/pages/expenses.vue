<script setup lang="ts">
import { computed, h, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useQuery } from '@tanstack/vue-query'
import { type ColumnDef } from '@tanstack/vue-table'
import {
  AlertCircle,
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  Kanban,
  Lock,
  LogIn,
  Plus,
  RefreshCw,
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

const { t, locale } = useI18n()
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

class ApiRequestError extends Error {
  readonly status?: number
  readonly code?: string

  constructor(message: string, status?: number, code?: string) {
    super(message)
    this.name = 'ApiRequestError'
    this.status = status
    this.code = code
  }
}

function isAuthError(err: unknown): boolean {
  if (err instanceof ApiRequestError) {
    return (
      err.status === 401 ||
      err.code === 'UNAUTHORIZED' ||
      err.code === 'UNAUTHENTICATED'
    )
  }
  return false
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) {
    return err.message
  }
  return fallback
}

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
    const { data, error, response } = await api.GET('/api/v1/requests', {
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
    const status = response.status
    if (error || !data) {
      const parsed = extractApiError(error, t('table.error'))
      throw new ApiRequestError(parsed.message, status, parsed.code)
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
    const { data, error, response } = await api.GET('/api/v1/requests/kanban', {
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
    const status = response.status
    if (error || !data) {
      const parsed = extractApiError(error, t('table.error'))
      throw new ApiRequestError(parsed.message, status, parsed.code)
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

const isKhmer = computed(() => locale.value === 'km')

const requestsQueryIsAuthError = computed(
  () => requestsQuery.isError.value && isAuthError(requestsQuery.error.value),
)
const requestsQueryErrorMessage = computed(() =>
  getErrorMessage(requestsQuery.error.value, t('table.error')),
)

const kanbanQueryIsAuthError = computed(
  () => requestsKanbanQuery.isError.value && isAuthError(requestsKanbanQuery.error.value),
)
const kanbanQueryErrorMessage = computed(() =>
  getErrorMessage(requestsKanbanQuery.error.value, t('table.error')),
)

const activeViewIsAuthError = computed(() =>
  displayView.value === 'kanban'
    ? kanbanQueryIsAuthError.value
    : requestsQueryIsAuthError.value,
)

const authCardCopy = computed(() =>
  isKhmer.value
    ? {
        title: 'សូមចូលប្រព័ន្ធដើម្បីមើលសំណើចំណាយ',
        description:
          'សម័យប្រើប្រាស់របស់អ្នកមិនទាន់បានចូលប្រព័ន្ធ ឬបានផុតកំណត់។ សូមចូលប្រព័ន្ធដើម្បីមើល និងអនុម័តសំណើចំណាយ។',
      }
    : {
        title: 'Sign in required to view expense requests',
        description:
          'Your session is not signed in or has expired. Sign in to view, create, and approve expense requests.',
      },
)

function retryActiveView(): void {
  if (displayView.value === 'kanban') {
    void requestsKanbanQuery.refetch()
    return
  }
  void requestsQuery.refetch()
}

const kpiCurrencyCode = computed(() =>
  appStore.activeCurrency === 'ORIGINAL'
    ? appStore.baseCurrencyCode
    : appStore.activeCurrency,
)

function toKpiDisplayAmount(row: PaymentRequest): number {
  return resolveDisplayMoney({
    originalAmount: row.total_amount,
    originalCurrencyCode: row.currency_code,
    baseAmount: row.base_amount,
    baseCurrencyCode: row.base_currency_code,
    displayMode: kpiCurrencyCode.value,
    currencies: appStore.currencies,
  }).amount
}

function baseToKpiDisplayAmount(baseAmount: string): number {
  return resolveDisplayMoney({
    originalAmount: baseAmount,
    originalCurrencyCode: appStore.baseCurrencyCode,
    baseAmount,
    baseCurrencyCode: appStore.baseCurrencyCode,
    displayMode: kpiCurrencyCode.value,
    currencies: appStore.currencies,
  }).amount
}

const kpiSummary = computed(() => {
  if (displayView.value === 'kanban') {
    let totalCount = 0
    let totalAmount = 0
    let pendingCount = 0
    let pendingAmount = 0
    let approvedCommittedCount = 0
    let approvedCommittedAmount = 0
    let paidCount = 0
    let paidAmount = 0

    for (const col of kanbanColumns.value) {
      const colAmount = baseToKpiDisplayAmount(col.totalBaseAmount)
      totalCount += col.total
      totalAmount += colAmount
      if (col.status === 'PENDING_APPROVAL') {
        pendingCount += col.total
        pendingAmount += colAmount
      } else if (col.status === 'APPROVED' || col.status === 'COMMITTED') {
        approvedCommittedCount += col.total
        approvedCommittedAmount += colAmount
      } else if (col.status === 'PAID') {
        paidCount += col.total
        paidAmount += colAmount
      }
    }

    return {
      totalCount,
      totalAmount,
      pendingCount,
      pendingAmount,
      approvedCommittedCount,
      approvedCommittedAmount,
      paidCount,
      paidAmount,
    }
  }

  let totalAmount = 0
  let pendingAmount = 0
  let approvedCommittedAmount = 0
  let paidAmount = 0

  for (const row of tableRows.value) {
    const amount = toKpiDisplayAmount(row)
    totalAmount += amount
    if (row.status === 'PENDING_APPROVAL') {
      pendingAmount += amount
    } else if (row.status === 'APPROVED' || row.status === 'COMMITTED') {
      approvedCommittedAmount += amount
    } else if (row.status === 'PAID') {
      paidAmount += amount
    }
  }

  const counts = tableMeta.value.tabCounts ?? {}
  const totalCount =
    typeof counts.all === 'number' ? counts.all : tableMeta.value.total
  const pendingCount =
    typeof counts.PENDING_APPROVAL === 'number' ? counts.PENDING_APPROVAL : 0
  const approvedCount =
    typeof counts.APPROVED === 'number' ? counts.APPROVED : 0
  const committedCount =
    typeof counts.COMMITTED === 'number' ? counts.COMMITTED : 0
  const paidCount = typeof counts.PAID === 'number' ? counts.PAID : 0

  return {
    totalCount,
    totalAmount,
    pendingCount,
    pendingAmount,
    approvedCommittedCount: approvedCount + committedCount,
    approvedCommittedAmount,
    paidCount,
    paidAmount,
  }
})

const kpiLabels = computed(() =>
  isKhmer.value
    ? {
        totalTitle: 'សំណើសរុប',
        totalSub: 'សំណើទាំងអស់',
        pendingSub: 'រង់ចាំការពិនិត្យ',
        approvedCommittedSub: 'បានអនុម័ត និងបានប្តេជ្ញា',
        paidSub: 'បានទូទាត់រួចរាល់',
      }
    : {
        totalTitle: 'Total Requests',
        totalSub: 'All statuses',
        pendingSub: 'Awaiting approval',
        approvedCommittedSub: 'Approved or committed',
        paidSub: 'Disbursed',
      },
)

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
): 'default' | 'outline' | 'muted' | 'accent' | 'crimson' {
  if (status === 'APPROVED' || status === 'PAID') return 'default'
  if (status === 'PENDING_APPROVAL') return 'muted'
  if (status === 'REJECTED' || status === 'CANCELLED') return 'crimson'
  if (status === 'COMMITTED') return 'outline'
  return 'muted'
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
          ? h(UiBadge, { variant: 'accent' }, () => t('dashboard.actionQueue.overBudgetBadge'))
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
        <UiTabs
          :model-value="displayView"
          variant="pill"
          class="hidden md:inline-flex"
          :tabs="[
            { id: 'table', label: t('projects.views.table') },
            { id: 'kanban', label: t('projects.views.kanban') },
          ]"
          @update:model-value="displayView = $event === 'kanban' ? 'kanban' : 'table'"
        />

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

    <UiAlert
      v-if="createSuccess"
      variant="default"
      dismissible
      @dismiss="createSuccess = null"
    >
      {{ createSuccess }}
    </UiAlert>

    <!-- New Payment Request Form -->
    <form
      v-if="createOpen"
      class="jl-card rounded-lg p-5 space-y-4"
      @submit.prevent="handleCreateRequest(true)"
    >
      <div class="flex items-center justify-between border-b border-[var(--jl-border)] pb-3">
        <h2 class="text-sm font-semibold">{{ t('expenses.newRequest') }}</h2>
        <UiButton type="button" variant="ghost" size="icon" @click="createOpen = false">
          <X class="h-4 w-4" />
        </UiButton>
      </div>

      <UiAlert v-if="createError" variant="destructive">
        {{ createError }}
      </UiAlert>

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('nav.departments') }}</label>
          <UiSelect
            :model-value="newReq.department_id || '__none__'"
            :options="[
              { value: '__none__', label: t('common.selectDefault') },
              ...appStore.departments.map((d) => ({ value: d.id, label: `${d.name} (${d.code})` })),
            ]"
            @update:model-value="newReq.department_id = $event === '__none__' ? '' : $event"
          />
        </div>

        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('budget.views.lines') }}</label>
          <UiSelect
            :model-value="newReq.budget_line_id || '__none__'"
            :options="[
              { value: '__none__', label: '—' },
              ...budgetLines.map((l) => ({
                value: l.id,
                label: `${l.category_code} — ${l.name} (${formatMoney(l.available_base, l.base_currency_code, appStore.currencies)})`,
              })),
            ]"
            @update:model-value="newReq.budget_line_id = $event === '__none__' ? '' : $event"
          />
        </div>

        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('expenses.fields.payee') }}</label>
          <UiSelect
            :model-value="newReq.payee_id || '__none__'"
            :options="[
              { value: '__none__', label: '—' },
              ...payees.map((p) => ({ value: p.id, label: `${p.name} (${p.code})` })),
            ]"
            @update:model-value="newReq.payee_id = $event === '__none__' ? '' : $event"
          />
        </div>

        <div class="space-y-1 sm:col-span-2">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('expenses.columns.title') }}</label>
          <UiInput v-model="newReq.title" :placeholder="t('expenses.fields.titlePlaceholder')" />
        </div>

        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('expenses.fields.requestType') }}</label>
          <UiSelect
            :model-value="newReq.request_type_id || '__none__'"
            :options="[
              { value: '__none__', label: '—' },
              ...requestTypes.map((rt) => ({ value: rt.id, label: rt.name })),
            ]"
            @update:model-value="newReq.request_type_id = $event === '__none__' ? '' : $event"
          />
        </div>

        <!-- Manual Tax Inputs + Currency -->
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('header.currency') }}</label>
          <UiSelect
            v-model="newReq.currency_code"
            :options="appStore.activeCurrencies.map((c) => ({ value: c.code, label: `${c.code} (${c.symbol})` }))"
          />
        </div>

        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('expenses.fields.subtotal') }}</label>
          <UiInput
            :model-value="newReq.subtotal_amount"
            placeholder="0.00"
            class="font-mono tabular-nums"
            @update:model-value="newReq.subtotal_amount = $event; handleSubtotalOrTaxInput()"
          />
        </div>

        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('expenses.fields.taxAmount') }}</label>
          <UiInput
            :model-value="newReq.tax_amount"
            placeholder="0.00"
            class="font-mono tabular-nums"
            @update:model-value="newReq.tax_amount = $event; handleSubtotalOrTaxInput()"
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
          <UiInput v-model="newReq.needed_by_date" type="date" />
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
                ? 'border-[var(--jl-accent-border)] bg-[var(--jl-accent-soft)] text-[var(--jl-accent)]'
                : 'border-[var(--jl-border-strong)] bg-[var(--jl-surface-elevated)] text-[var(--jl-text)]'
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
            <UiTextarea
              v-model="newReq.over_budget_justification"
              :rows="2"
              :placeholder="t('expenses.fields.overBudgetPlaceholder')"
            />
          </div>
        </div>

        <!-- Drag-and-drop Receipt Staging -->
        <div
          class="flex flex-col items-center justify-center rounded-md border border-dashed p-4 text-center transition-colors cursor-pointer"
          :class="
            stagedDragActive
              ? 'border-[var(--jl-accent)] bg-[var(--jl-accent-soft)]'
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

    <!-- 4-Card KPI Summary Strip -->
    <div
      v-if="!activeViewIsAuthError"
      class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
    >
      <div class="jl-card rounded-lg p-4 space-y-1.5">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-[var(--jl-text-subtle)]">
            {{ kpiLabels.totalTitle }}
          </span>
          <UiBadge variant="default" class="tabular-nums">
            {{ kpiSummary.totalCount }}
          </UiBadge>
        </div>
        <div class="text-2xl font-semibold tabular-nums text-[var(--jl-text)]">
          {{ formatMoney(kpiSummary.totalAmount, kpiCurrencyCode, appStore.currencies) }}
        </div>
        <p class="text-[11px] text-[var(--jl-text-muted)]">
          {{ kpiLabels.totalSub }} · {{ kpiCurrencyCode }}
        </p>
      </div>

      <div class="jl-card rounded-lg p-4 space-y-1.5">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-[var(--jl-text-subtle)]">
            {{ t('expenses.tabs.pending') }}
          </span>
          <UiBadge variant="muted" class="tabular-nums">
            {{ kpiSummary.pendingCount }}
          </UiBadge>
        </div>
        <div class="text-2xl font-semibold tabular-nums text-[var(--jl-text)]">
          {{ formatMoney(kpiSummary.pendingAmount, kpiCurrencyCode, appStore.currencies) }}
        </div>
        <p class="text-[11px] text-[var(--jl-text-muted)]">
          {{ kpiLabels.pendingSub }}
        </p>
      </div>

      <div class="jl-card rounded-lg p-4 space-y-1.5">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-[var(--jl-text-subtle)]">
            {{ t('expenses.tabs.approved') }} / {{ t('expenses.tabs.committed') }}
          </span>
          <UiBadge variant="outline" class="tabular-nums">
            {{ kpiSummary.approvedCommittedCount }}
          </UiBadge>
        </div>
        <div class="text-2xl font-semibold tabular-nums text-[var(--jl-text)]">
          {{ formatMoney(kpiSummary.approvedCommittedAmount, kpiCurrencyCode, appStore.currencies) }}
        </div>
        <p class="text-[11px] text-[var(--jl-text-muted)]">
          {{ kpiLabels.approvedCommittedSub }}
        </p>
      </div>

      <div class="jl-card rounded-lg p-4 space-y-1.5">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-[var(--jl-text-subtle)]">
            {{ t('expenses.tabs.paid') }}
          </span>
          <UiBadge variant="default" class="tabular-nums">
            {{ kpiSummary.paidCount }}
          </UiBadge>
        </div>
        <div class="text-2xl font-semibold tabular-nums text-[var(--jl-accent)]">
          {{ formatMoney(kpiSummary.paidAmount, kpiCurrencyCode, appStore.currencies) }}
        </div>
        <p class="text-[11px] text-[var(--jl-text-muted)]">
          {{ kpiLabels.paidSub }}
        </p>
      </div>
    </div>

    <!-- Desktop High-Density Server-Driven Table or Kanban Board -->
    <div class="hidden md:block">
      <div
        v-if="activeViewIsAuthError"
        class="jl-card rounded-lg p-8 text-center"
      >
        <div class="mx-auto flex max-w-md flex-col items-center space-y-3">
          <div class="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--jl-accent-soft)] text-[var(--jl-accent)]">
            <Lock class="h-5 w-5" />
          </div>
          <h2 class="text-base font-semibold text-[var(--jl-text)]">
            {{ authCardCopy.title }}
          </h2>
          <p class="text-xs leading-relaxed text-[var(--jl-text-muted)]">
            {{ authCardCopy.description }}
          </p>
          <div class="flex flex-wrap items-center justify-center gap-2 pt-2">
            <NuxtLink to="/login">
              <UiButton variant="default" size="md">
                <LogIn class="h-4 w-4" />
                {{ t('header.signIn') }}
              </UiButton>
            </NuxtLink>
            <UiButton variant="outline" size="md" @click="retryActiveView">
              <RefreshCw class="h-4 w-4" />
              {{ t('table.retry') }}
            </UiButton>
          </div>
        </div>
      </div>

      <UiServerDataTable
        v-else-if="displayView === 'table'"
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

        <div
          v-else-if="requestsKanbanQuery.isError.value"
          class="jl-card rounded-lg p-6 text-center space-y-3"
        >
          <div class="mx-auto flex max-w-md flex-col items-center space-y-2">
            <AlertCircle class="h-5 w-5 text-[var(--jl-accent)]" />
            <p class="text-sm font-medium text-[var(--jl-text)]">
              {{ kanbanQueryErrorMessage }}
            </p>
            <UiButton size="sm" variant="outline" @click="requestsKanbanQuery.refetch()">
              <RefreshCw class="h-3.5 w-3.5" />
              {{ t('table.retry') }}
            </UiButton>
          </div>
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
                class="rounded-md border border-dashed border-[var(--jl-border)] p-4 text-center text-[11px] text-[var(--jl-text-subtle)]"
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
                  <UiBadge v-if="isRowOverBudget(req)" variant="accent">!</UiBadge>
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

            <div class="flex items-center justify-between border-t border-[var(--jl-border)] bg-[var(--jl-surface)] px-2.5 py-1.5 text-[10px] tabular-nums">
              <span>{{ col.page }}/{{ Math.max(1, col.totalPages) }}</span>
              <div class="flex items-center gap-1">
                <UiButton
                  variant="outline"
                  size="icon"
                  class="h-6 w-6"
                  :disabled="col.page <= 1"
                  @click="loadKanbanColumnPage(col.status, col.page - 1)"
                >
                  <ChevronLeft class="h-3 w-3" />
                </UiButton>
                <UiButton
                  variant="outline"
                  size="icon"
                  class="h-6 w-6"
                  :disabled="col.page >= col.totalPages"
                  @click="loadKanbanColumnPage(col.status, col.page + 1)"
                >
                  <ChevronRight class="h-3 w-3" />
                </UiButton>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Mobile (<768px) 1-Tap Manager Approval Cards -->
    <div class="space-y-3 md:hidden">
      <UiTabs
        :model-value="tableQuery.state.value.tab"
        variant="pill"
        :tabs="requestTabs.map((tab) => ({ id: tab.id, label: tab.label }))"
        @update:model-value="tableQuery.setTab($event)"
      />

      <UiAlert v-if="mobileError" variant="destructive">
        {{ mobileError }}
      </UiAlert>

      <div
        v-if="requestsQuery.isLoading.value"
        class="jl-card rounded-lg p-6 text-center text-xs text-[var(--jl-text-subtle)]"
      >
        {{ t('table.loading') }}
      </div>

      <div
        v-else-if="requestsQueryIsAuthError"
        class="jl-card rounded-lg p-6 text-center space-y-3"
      >
        <div class="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-[var(--jl-accent-soft)] text-[var(--jl-accent)]">
          <Lock class="h-4 w-4" />
        </div>
        <h2 class="text-sm font-semibold text-[var(--jl-text)]">
          {{ authCardCopy.title }}
        </h2>
        <p class="text-xs text-[var(--jl-text-muted)]">
          {{ authCardCopy.description }}
        </p>
        <div class="flex flex-wrap items-center justify-center gap-2 pt-1">
          <NuxtLink to="/login">
            <UiButton variant="default" size="sm">
              <LogIn class="h-3.5 w-3.5" />
              {{ t('header.signIn') }}
            </UiButton>
          </NuxtLink>
          <UiButton variant="outline" size="sm" @click="requestsQuery.refetch()">
            <RefreshCw class="h-3.5 w-3.5" />
            {{ t('table.retry') }}
          </UiButton>
        </div>
      </div>

      <div
        v-else-if="requestsQuery.isError.value"
        class="jl-card rounded-lg p-6 text-center space-y-3"
      >
        <AlertCircle class="mx-auto h-5 w-5 text-[var(--jl-accent)]" />
        <p class="text-xs font-medium text-[var(--jl-text)]">
          {{ requestsQueryErrorMessage }}
        </p>
        <UiButton size="sm" variant="outline" @click="requestsQuery.refetch()">
          <RefreshCw class="h-3.5 w-3.5" />
          {{ t('table.retry') }}
        </UiButton>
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
                :variant="isRowOverBudget(req) ? 'crimson' : 'default'"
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
          class="space-y-2 rounded-md border border-[var(--jl-accent-border)] bg-[var(--jl-accent-soft)] p-2.5"
          @click.stop
        >
          <UiTextarea
            v-model="mobileRejectReason"
            :rows="2"
            :placeholder="t('expenses.actions.rejectReasonPlaceholder')"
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
