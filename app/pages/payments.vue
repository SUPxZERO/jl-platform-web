<script setup lang="ts">
import { computed, h, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useQuery } from '@tanstack/vue-query'
import { type ColumnDef } from '@tanstack/vue-table'
import {
  ArrowLeftRight,
  Ban,
  Check,
  CreditCard,
  Download,
  FileSpreadsheet,
  FileText,
  Plus,
  RotateCcw,
  Users,
  X,
  XCircle,
} from 'lucide-vue-next'
import { useAppStore } from '~/stores/app'
import { useServerTableQuery } from '~/composables/useServerTableQuery'
import {
  extractApiError,
  useApiClient,
  type ChangeOrder,
  type Commitment,
  type Installment,
  type PaginatedChangeOrders,
  type PaginatedCommitments,
  type PaginatedPayees,
  type PaginatedPayments,
  type PaginatedPaymentRequests,
  type PaginationMeta,
  type Payee,
  type Payment,
  type PaymentRequest,
} from '~/composables/useApiClient'
import { formatMoney, parseDecimal, resolveDisplayMoney, sumManualTax } from '~/composables/useCurrencyFormat'
import type {
  ServerTablePreset,
  ServerTableTab,
} from '~/components/ui/ServerDataTable.vue'
import UiBadge from '~/components/ui/Badge.vue'

type PaymentsViewMode = 'commitments' | 'disbursements' | 'payees'
type PaymentMethodType = 'BANK_TRANSFER' | 'CASH' | 'CHEQUE' | 'ABA' | 'ACLEDA' | 'WING' | 'OTHER'
type PayeeType = 'SUPPLIER' | 'CONTRACTOR' | 'UTILITY' | 'GOVERNMENT' | 'EMPLOYEE' | 'OTHER'

const { t } = useI18n()
const route = useRoute()
const appStore = useAppStore()
const api = useApiClient()
const config = useRuntimeConfig()

const viewMode = ref<PaymentsViewMode>('commitments')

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

const commitmentsQuery = useQuery<PaginatedCommitments>({
  queryKey: [
    'commitments',
    tableQuery.apiQueryParams,
    currencyParam,
    () => appStore.activeDepartment,
    () => appStore.activeCompanyId,
  ],
  queryFn: async () => {
    const qState = tableQuery.state.value
    const { data, error } = await api.GET('/api/v1/commitments', {
      params: {
        query: {
          tab: viewMode.value === 'commitments' ? qState.tab : 'all',
          dept: qState.dept !== 'all' ? qState.dept : appStore.activeDepartment,
          q: viewMode.value === 'commitments' ? (qState.q || undefined) : undefined,
          currency: currencyParam.value,
          page: viewMode.value === 'commitments' ? qState.page : 1,
          pageSize: viewMode.value === 'commitments' ? qState.pageSize : 50,
          sortBy: viewMode.value === 'commitments' ? qState.sortBy : 'created_at',
          sortDir: viewMode.value === 'commitments' ? qState.sortDir : 'desc',
        },
      },
    })
    if (error || !data) {
      throw new Error(extractApiError(error, t('table.error')).message)
    }
    return data
  },
})

const paymentsQuery = useQuery<PaginatedPayments>({
  queryKey: [
    'payments',
    tableQuery.apiQueryParams,
    currencyParam,
    () => appStore.activeDepartment,
    () => appStore.activeCompanyId,
  ],
  queryFn: async () => {
    const qState = tableQuery.state.value
    const { data, error } = await api.GET('/api/v1/payments', {
      params: {
        query: {
          tab: viewMode.value === 'disbursements' ? qState.tab : 'all',
          dept: qState.dept !== 'all' ? qState.dept : appStore.activeDepartment,
          q: viewMode.value === 'disbursements' ? (qState.q || undefined) : undefined,
          currency: currencyParam.value,
          page: viewMode.value === 'disbursements' ? qState.page : 1,
          pageSize: viewMode.value === 'disbursements' ? qState.pageSize : 50,
          sortBy: viewMode.value === 'disbursements' ? qState.sortBy : 'created_at',
          sortDir: viewMode.value === 'disbursements' ? qState.sortDir : 'desc',
        },
      },
    })
    if (error || !data) {
      throw new Error(extractApiError(error, t('table.error')).message)
    }
    return data
  },
})

const payeesQuery = useQuery<PaginatedPayees>({
  queryKey: [
    'payees',
    tableQuery.apiQueryParams,
    () => appStore.activeCompanyId,
  ],
  queryFn: async () => {
    const qState = tableQuery.state.value
    const { data, error } = await api.GET('/api/v1/payees', {
      params: {
        query: {
          tab: viewMode.value === 'payees' ? qState.tab : 'all',
          q: viewMode.value === 'payees' ? (qState.q || undefined) : undefined,
          page: viewMode.value === 'payees' ? qState.page : 1,
          pageSize: viewMode.value === 'payees' ? qState.pageSize : 100,
          sortBy: viewMode.value === 'payees' ? qState.sortBy : 'name',
          sortDir: viewMode.value === 'payees' ? qState.sortDir : 'asc',
        },
      },
    })
    if (error || !data) {
      throw new Error(extractApiError(error, t('table.error')).message)
    }
    return data
  },
})

const approvedRequestsQuery = useQuery<PaginatedPaymentRequests>({
  queryKey: ['approved-requests-for-commitment', () => appStore.activeCompanyId],
  queryFn: async () => {
    const { data, error } = await api.GET('/api/v1/requests', {
      params: { query: { tab: 'APPROVED', pageSize: 50 } },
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

const commitmentsList = computed<Commitment[]>(() => commitmentsQuery.data.value?.data ?? [])
const paymentsList = computed<Payment[]>(() => paymentsQuery.data.value?.data ?? [])
const payeesList = computed<Payee[]>(() => payeesQuery.data.value?.data ?? [])
const approvedRequests = computed<PaymentRequest[]>(() => approvedRequestsQuery.data.value?.data ?? [])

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

const commitmentsMeta = computed<PaginationMeta>(() => commitmentsQuery.data.value?.meta ?? emptyMeta())
const paymentsMeta = computed<PaginationMeta>(() => paymentsQuery.data.value?.meta ?? emptyMeta())
const payeesMeta = computed<PaginationMeta>(() => payeesQuery.data.value?.meta ?? emptyMeta())

function statusVariant(
  status: string,
): 'success' | 'warning' | 'destructive' | 'gold' | 'default' {
  if (status === 'COMPLETED' || status === 'POSTED' || status === 'PAID') return 'success'
  if (status === 'PARTIALLY_PAID' || status === 'DUE') return 'warning'
  if (status === 'CANCELLED' || status === 'VOIDED' || status === 'OVERDUE') return 'destructive'
  if (status === 'ACTIVE') return 'gold'
  return 'default'
}

function formatCommitmentDisplay(amount: string, baseAmount: string, row: Commitment): string {
  const resolved = resolveDisplayMoney({
    originalAmount: amount,
    originalCurrencyCode: row.currency_code,
    baseAmount,
    baseCurrencyCode: row.base_currency_code,
    displayMode: appStore.activeCurrency,
    currencies: appStore.currencies,
  })
  return formatMoney(resolved.amount, resolved.currencyCode, appStore.currencies)
}

function formatPaymentDisplay(row: Payment): string {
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

const commitmentTabs = computed<ServerTableTab[]>(() => [
  { id: 'all', label: t('table.tabs.all'), countKey: 'all' },
  { id: 'ACTIVE', label: t('payments.tabs.active'), countKey: 'ACTIVE' },
  { id: 'PARTIALLY_PAID', label: t('payments.tabs.partiallyPaid'), countKey: 'PARTIALLY_PAID' },
  { id: 'COMPLETED', label: t('payments.tabs.completed'), countKey: 'COMPLETED' },
  { id: 'CANCELLED', label: t('payments.tabs.cancelled'), countKey: 'CANCELLED' },
])

const paymentTabs = computed<ServerTableTab[]>(() => [
  { id: 'all', label: t('table.tabs.all'), countKey: 'all' },
  { id: 'POSTED', label: t('payments.tabs.posted'), countKey: 'POSTED' },
  { id: 'VOIDED', label: t('payments.tabs.voided'), countKey: 'VOIDED' },
  { id: 'REFUND', label: t('payments.tabs.refund'), countKey: 'REFUND' },
])

const payeeTabs = computed<ServerTableTab[]>(() => [
  { id: 'all', label: t('table.tabs.all'), countKey: 'all' },
  { id: 'ACTIVE', label: t('table.tabs.active'), countKey: 'ACTIVE' },
  { id: 'INACTIVE', label: t('table.tabs.inactive'), countKey: 'INACTIVE' },
])

const commitmentPresets = computed<ServerTablePreset[]>(() => [
  {
    id: 'all',
    label: t('table.tabs.all'),
    patch: { tab: 'all', sortBy: 'created_at', sortDir: 'desc' },
  },
  {
    id: 'overdue7d',
    label: t('table.presets.overdue7d'),
    patch: { tab: 'PARTIALLY_PAID', sortBy: 'created_at', sortDir: 'asc' },
  },
  {
    id: 'thisMonthPaid',
    label: t('table.presets.thisMonthPaid'),
    patch: { tab: 'COMPLETED', sortBy: 'updated_at', sortDir: 'desc' },
  },
])

const paymentPresets = computed<ServerTablePreset[]>(() => [
  {
    id: 'all',
    label: t('table.tabs.all'),
    patch: { tab: 'all', sortBy: 'paid_at', sortDir: 'desc' },
  },
  {
    id: 'thisMonthPaid',
    label: t('table.presets.thisMonthPaid'),
    patch: { tab: 'POSTED', sortBy: 'paid_at', sortDir: 'desc' },
  },
])

const commitmentColumns = computed<ColumnDef<Commitment, unknown>[]>(() => [
  {
    id: 'commitment_no',
    accessorKey: 'commitment_no',
    header: () => t('payments.columns.commitmentNo'),
    cell: ({ row }) =>
      h('span', { class: 'font-mono text-xs font-semibold tabular-nums' }, row.original.commitment_no),
  },
  {
    id: 'title',
    accessorKey: 'title',
    header: () => t('payments.columns.title'),
    cell: ({ row }) =>
      h('span', { class: 'font-medium text-[var(--jl-text)]' }, row.original.title),
  },
  {
    id: 'retention_percent',
    accessorKey: 'retention_percent',
    enableSorting: false,
    header: () => t('payments.columns.retention'),
    cell: ({ row }) => {
      const pct = parseDecimal(row.original.retention_percent)
      if (pct <= 0) return h('span', { class: 'text-xs text-[var(--jl-text-subtle)]' }, '—')
      return h(
        UiBadge,
        { variant: row.original.retention_released ? 'success' : 'gold' },
        () => `${row.original.retention_percent}%`,
      )
    },
  },
  {
    id: 'total_amount',
    accessorKey: 'base_amount',
    header: () => t('payments.columns.totalContract'),
    cell: ({ row }) =>
      h(
        'span',
        { class: 'block text-right font-mono text-xs tabular-nums' },
        formatCommitmentDisplay(row.original.total_amount, row.original.base_amount, row.original),
      ),
  },
  {
    id: 'remaining_to_pay_amount',
    accessorKey: 'remaining_to_pay_base',
    header: () => t('payments.columns.remaining'),
    cell: ({ row }) =>
      h(
        'span',
        { class: 'block text-right font-mono text-xs font-semibold tabular-nums' },
        formatCommitmentDisplay(
          row.original.remaining_to_pay_amount,
          row.original.remaining_to_pay_base,
          row.original,
        ),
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

const paymentColumns = computed<ColumnDef<Payment, unknown>[]>(() => [
  {
    id: 'voucher_no',
    accessorKey: 'voucher_no',
    header: () => t('payments.columns.voucherNo'),
    cell: ({ row }) =>
      h('span', { class: 'font-mono text-xs font-semibold tabular-nums' }, row.original.voucher_no),
  },
  {
    id: 'payment_type',
    accessorKey: 'payment_type',
    header: () => t('payments.columns.type'),
    cell: ({ row }) =>
      h(
        UiBadge,
        { variant: row.original.payment_type === 'STANDARD' ? 'default' : 'warning' },
        () => row.original.payment_type,
      ),
  },
  {
    id: 'payment_method',
    accessorKey: 'payment_method',
    header: () => t('payments.columns.method'),
    cell: ({ row }) =>
      h('span', { class: 'text-xs font-medium' }, row.original.payment_method),
  },
  {
    id: 'bank_reference',
    accessorKey: 'bank_reference',
    enableSorting: false,
    header: () => t('payments.columns.bankRef'),
    cell: ({ row }) =>
      h('span', { class: 'font-mono text-xs text-[var(--jl-text-muted)]' }, row.original.bank_reference || '—'),
  },
  {
    id: 'total_amount',
    accessorKey: 'base_amount',
    header: () => t('expenses.columns.amount'),
    cell: ({ row }) =>
      h(
        'span',
        { class: 'block text-right font-mono text-xs font-semibold tabular-nums' },
        formatPaymentDisplay(row.original),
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

const payeeColumns = computed<ColumnDef<Payee, unknown>[]>(() => [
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
    header: () => t('payees.columns.name'),
    cell: ({ row }) =>
      h('span', { class: 'font-medium text-[var(--jl-text)]' }, row.original.name),
  },
  {
    id: 'payee_type',
    accessorKey: 'payee_type',
    header: () => t('payees.columns.type'),
    cell: ({ row }) =>
      h(UiBadge, { variant: 'default' }, () => row.original.payee_type),
  },
  {
    id: 'bank_name',
    accessorKey: 'bank_name',
    enableSorting: false,
    header: () => t('payees.columns.bank'),
    cell: ({ row }) =>
      h(
        'span',
        { class: 'text-xs font-mono tabular-nums text-[var(--jl-text-muted)]' },
        row.original.bank_name ? `${row.original.bank_name} · ${row.original.bank_account_no ?? ''}` : '—',
      ),
  },
  {
    id: 'is_active',
    accessorKey: 'is_active',
    header: () => t('table.columns.status'),
    cell: ({ row }) =>
      h(
        UiBadge,
        { variant: row.original.is_active ? 'success' : 'default' },
        () => (row.original.is_active ? t('table.columns.active') : t('table.columns.inactive')),
      ),
  },
])

// Excel Export
const exportLoading = ref(false)
async function handleExportExcel(): Promise<void> {
  exportLoading.value = true
  try {
    const params = new URLSearchParams({
      dept: appStore.activeDepartment || 'all',
      currency: appStore.activeCurrency === 'ORIGINAL' ? appStore.baseCurrencyCode : appStore.activeCurrency,
      fiscalYear: String(new Date().getFullYear()),
    })
    const res = await fetch(
      `${config.public.apiBaseUrl}/api/v1/exports/finance.xlsx?${params.toString()}`,
      { credentials: 'include' },
    )
    if (!res.ok) return
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `jl-finance-payments.xlsx`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  } finally {
    exportLoading.value = false
  }
}

// Create Forms (Commitment / Direct Payment / Payee)
const createPanel = ref<'none' | 'commitment' | 'payment' | 'payee'>('none')
const formSubmitting = ref(false)
const formError = ref<string | null>(null)
const formSuccess = ref<string | null>(null)

const newCommitment = ref({
  payment_request_id: '',
  department_id: '',
  payee_id: '',
  title: '',
  currency_code: 'USD',
  subtotal_amount: '',
  tax_amount: '0.00',
  total_amount: '',
  retention_percent: '0.00',
})

const newDirectPayment = ref({
  department_id: '',
  commitment_id: '',
  installment_id: '',
  payee_id: '',
  payment_type: 'STANDARD' as 'STANDARD' | 'REFUND' | 'CREDIT_NOTE',
  parent_payment_id: '',
  payment_method: 'ABA' as PaymentMethodType,
  bank_reference: '',
  description: '',
  currency_code: 'USD',
  subtotal_amount: '',
  tax_amount: '0.00',
  total_amount: '',
  tax_invoice_no: '',
})

const newPayee = ref({
  code: '',
  name: '',
  payee_type: 'SUPPLIER' as PayeeType,
  tax_id: '',
  phone: '',
  email: '',
  bank_name: '',
  bank_account_no: '',
  bank_account_name: '',
})

function syncCommitmentFromRequest(): void {
  const req = approvedRequests.value.find((r) => r.id === newCommitment.value.payment_request_id)
  if (!req) return
  newCommitment.value.department_id = req.department_id
  newCommitment.value.payee_id = req.payee_id ?? ''
  newCommitment.value.title = req.title
  newCommitment.value.currency_code = req.currency_code
  newCommitment.value.subtotal_amount = req.subtotal_amount
  newCommitment.value.tax_amount = req.tax_amount
  newCommitment.value.total_amount = req.total_amount
}

watch(
  () => route.query.fromRequest,
  (reqId) => {
    if (typeof reqId === 'string' && reqId.length > 0) {
      viewMode.value = 'commitments'
      createPanel.value = 'commitment'
      newCommitment.value.payment_request_id = reqId
      syncCommitmentFromRequest()
    }
  },
  { immediate: true },
)

async function handleCreateCommitment(): Promise<void> {
  formError.value = null
  if (!newCommitment.value.payee_id || !newCommitment.value.title.trim()) {
    formError.value = t('payments.errors.commitmentRequired')
    return
  }
  formSubmitting.value = true
  try {
    const { error } = await api.POST('/api/v1/commitments', {
      body: {
        payment_request_id: newCommitment.value.payment_request_id || null,
        department_id: newCommitment.value.department_id || appStore.departments[0]?.id,
        payee_id: newCommitment.value.payee_id,
        title: newCommitment.value.title.trim(),
        currency_code: newCommitment.value.currency_code,
        subtotal_amount: newCommitment.value.subtotal_amount.trim() || undefined,
        tax_amount: newCommitment.value.tax_amount.trim() || '0.00',
        total_amount: newCommitment.value.total_amount.trim() || newCommitment.value.subtotal_amount.trim(),
        retention_percent: newCommitment.value.retention_percent.trim() || '0.00',
      },
    })
    if (error) {
      formError.value = extractApiError(error, t('table.error')).message
      return
    }
    createPanel.value = 'none'
    formSuccess.value = t('payments.messages.commitmentCreated')
    await commitmentsQuery.refetch()
  } finally {
    formSubmitting.value = false
  }
}

async function handleCreatePayment(): Promise<void> {
  formError.value = null
  if (!newDirectPayment.value.subtotal_amount.trim()) {
    formError.value = t('payments.errors.amountRequired')
    return
  }
  formSubmitting.value = true
  try {
    const { error } = await api.POST('/api/v1/payments', {
      body: {
        department_id: newDirectPayment.value.department_id || appStore.departments[0]?.id,
        commitment_id: newDirectPayment.value.commitment_id || null,
        installment_id: newDirectPayment.value.installment_id || null,
        payee_id: newDirectPayment.value.payee_id || null,
        payment_type: newDirectPayment.value.payment_type,
        parent_payment_id: newDirectPayment.value.parent_payment_id || null,
        payment_method: newDirectPayment.value.payment_method,
        bank_reference: newDirectPayment.value.bank_reference.trim() || null,
        description: newDirectPayment.value.description.trim() || null,
        currency_code: newDirectPayment.value.currency_code,
        subtotal_amount: newDirectPayment.value.subtotal_amount.trim(),
        tax_amount: newDirectPayment.value.tax_amount.trim() || '0.00',
        total_amount: newDirectPayment.value.total_amount.trim() || newDirectPayment.value.subtotal_amount.trim(),
        tax_invoice_no: newDirectPayment.value.tax_invoice_no.trim() || null,
      },
    })
    if (error) {
      formError.value = extractApiError(error, t('table.error')).message
      return
    }
    createPanel.value = 'none'
    newDirectPayment.value.subtotal_amount = ''
    newDirectPayment.value.total_amount = ''
    newDirectPayment.value.bank_reference = ''
    formSuccess.value = t('payments.messages.paymentCreated')
    await Promise.all([paymentsQuery.refetch(), commitmentsQuery.refetch()])
  } finally {
    formSubmitting.value = false
  }
}

async function handleCreatePayee(): Promise<void> {
  formError.value = null
  if (!newPayee.value.code.trim() || !newPayee.value.name.trim()) {
    formError.value = t('payees.errors.required')
    return
  }
  formSubmitting.value = true
  try {
    const { error } = await api.POST('/api/v1/payees', {
      body: {
        code: newPayee.value.code.trim(),
        name: newPayee.value.name.trim(),
        payee_type: newPayee.value.payee_type,
        tax_id: newPayee.value.tax_id.trim() || null,
        phone: newPayee.value.phone.trim() || null,
        email: newPayee.value.email.trim() || null,
        bank_name: newPayee.value.bank_name.trim() || null,
        bank_account_no: newPayee.value.bank_account_no.trim() || null,
        bank_account_name: newPayee.value.bank_account_name.trim() || null,
      },
    })
    if (error) {
      formError.value = extractApiError(error, t('table.error')).message
      return
    }
    createPanel.value = 'none'
    newPayee.value.code = ''
    newPayee.value.name = ''
    formSuccess.value = t('payees.messages.created')
    await payeesQuery.refetch()
  } finally {
    formSubmitting.value = false
  }
}

// Drawers & PDF Exports
const commitmentDrawerOpen = ref(false)
const selectedCommitment = ref<Commitment | null>(null)
const commitmentPdfUrl = ref<string | null>(null)
const pdfLoading = ref(false)
const pdfError = ref<string | null>(null)

const newInstallment = ref({
  title: '',
  due_date: '',
  amount: '',
  is_retention_release: false,
})

const changeOrders = ref<ChangeOrder[]>([])
const changeOrdersLoading = ref(false)
const changeOrderError = ref<string | null>(null)
const changeOrderForm = ref({
  delta_amount: '',
  reason: '',
  over_budget_justification: '',
})
const rejectChangeOrderId = ref<string | null>(null)
const rejectChangeOrderReason = ref('')

async function loadChangeOrders(commitmentId: string): Promise<void> {
  changeOrdersLoading.value = true
  changeOrderError.value = null
  try {
    const { data, error } = await api.GET('/api/v1/change-orders', {
      params: {
        query: {
          commitment_id: commitmentId,
          pageSize: 50,
          sortBy: 'created_at',
          sortDir: 'desc',
        },
      },
    })
    if (error || !data) {
      changeOrders.value = []
      return
    }
    const payload: PaginatedChangeOrders = data
    changeOrders.value = payload.data
  } finally {
    changeOrdersLoading.value = false
  }
}

async function handleCreateChangeOrder(): Promise<void> {
  if (!selectedCommitment.value) return
  changeOrderError.value = null
  if (!changeOrderForm.value.delta_amount.trim() || !changeOrderForm.value.reason.trim()) {
    changeOrderError.value = t('changeOrders.errors.required')
    return
  }
  formSubmitting.value = true
  try {
    const { error } = await api.POST('/api/v1/change-orders', {
      body: {
        commitment_id: selectedCommitment.value.id,
        delta_amount: changeOrderForm.value.delta_amount.trim(),
        reason: changeOrderForm.value.reason.trim(),
        over_budget_justification:
          changeOrderForm.value.over_budget_justification.trim() || null,
      },
    })
    if (error) {
      changeOrderError.value = extractApiError(error, t('table.error')).message
      return
    }
    changeOrderForm.value = {
      delta_amount: '',
      reason: '',
      over_budget_justification: '',
    }
    await Promise.all([
      loadChangeOrders(selectedCommitment.value.id),
      commitmentsQuery.refetch(),
    ])
  } finally {
    formSubmitting.value = false
  }
}

async function handleApproveChangeOrder(co: ChangeOrder): Promise<void> {
  if (!selectedCommitment.value) return
  changeOrderError.value = null
  formSubmitting.value = true
  try {
    const { error } = await api.POST('/api/v1/change-orders/{id}/approve', {
      params: { path: { id: co.id } },
      body: {
        over_budget_justification:
          changeOrderForm.value.over_budget_justification.trim() ||
          co.over_budget_justification ||
          null,
      },
    })
    if (error) {
      changeOrderError.value = extractApiError(error, t('table.error')).message
      return
    }
    await openCommitmentDrawer(selectedCommitment.value)
    await commitmentsQuery.refetch()
  } finally {
    formSubmitting.value = false
  }
}

async function handleConfirmRejectChangeOrder(): Promise<void> {
  if (!selectedCommitment.value || !rejectChangeOrderId.value || !rejectChangeOrderReason.value.trim()) {
    return
  }
  changeOrderError.value = null
  formSubmitting.value = true
  try {
    const { error } = await api.POST('/api/v1/change-orders/{id}/reject', {
      params: { path: { id: rejectChangeOrderId.value } },
      body: { reason: rejectChangeOrderReason.value.trim() },
    })
    if (error) {
      changeOrderError.value = extractApiError(error, t('table.error')).message
      return
    }
    rejectChangeOrderId.value = null
    rejectChangeOrderReason.value = ''
    await loadChangeOrders(selectedCommitment.value.id)
  } finally {
    formSubmitting.value = false
  }
}

async function openCommitmentDrawer(row: Commitment): Promise<void> {
  selectedCommitment.value = row
  commitmentDrawerOpen.value = true
  changeOrderError.value = null
  rejectChangeOrderId.value = null
  if (commitmentPdfUrl.value) {
    URL.revokeObjectURL(commitmentPdfUrl.value)
    commitmentPdfUrl.value = null
  }
  void loadChangeOrders(row.id)
  const { data } = await api.GET('/api/v1/commitments/{id}', {
    params: { path: { id: row.id } },
  })
  if (data?.data) {
    selectedCommitment.value = data.data
  }
}

watch(
  () => route.query.focus,
  (focusId) => {
    if (typeof focusId === 'string' && focusId.length > 0) {
      void api.GET('/api/v1/commitments/{id}', {
        params: { path: { id: focusId } },
      }).then(({ data }) => {
        if (data?.data) {
          selectedCommitment.value = data.data
          commitmentDrawerOpen.value = true
        }
      }).catch(() => {})
    }
  },
  { immediate: true },
)

const commitmentInstallments = computed<Installment[]>(() => {
  const inst = selectedCommitment.value?.installments
  return Array.isArray(inst) ? (inst as Installment[]) : []
})

async function handleAddInstallment(): Promise<void> {
  if (!selectedCommitment.value || !newInstallment.value.title.trim() || !newInstallment.value.amount.trim()) {
    return
  }
  formSubmitting.value = true
  try {
    const { error } = await api.POST('/api/v1/commitments/{id}/installments', {
      params: { path: { id: selectedCommitment.value.id } },
      body: {
        title: newInstallment.value.title.trim(),
        due_date: newInstallment.value.due_date
          ? new Date(newInstallment.value.due_date).toISOString()
          : new Date().toISOString(),
        amount: newInstallment.value.amount.trim(),
        is_retention_release: newInstallment.value.is_retention_release,
      },
    })
    if (!error) {
      newInstallment.value.title = ''
      newInstallment.value.amount = ''
      await openCommitmentDrawer(selectedCommitment.value)
      await commitmentsQuery.refetch()
    }
  } finally {
    formSubmitting.value = false
  }
}

function startInstallmentPayment(inst: Installment): void {
  if (!selectedCommitment.value) return
  commitmentDrawerOpen.value = false
  viewMode.value = 'disbursements'
  createPanel.value = 'payment'
  newDirectPayment.value = {
    department_id: selectedCommitment.value.department_id,
    commitment_id: selectedCommitment.value.id,
    installment_id: inst.id,
    payee_id: selectedCommitment.value.payee_id,
    payment_type: 'STANDARD',
    parent_payment_id: '',
    payment_method: 'ABA',
    bank_reference: '',
    description: `${selectedCommitment.value.commitment_no} — ${inst.title}`,
    currency_code: selectedCommitment.value.currency_code,
    subtotal_amount: inst.remaining_amount,
    tax_amount: '0.00',
    total_amount: inst.remaining_amount,
    tax_invoice_no: '',
  }
}

async function generateCommitmentPoPdf(): Promise<void> {
  if (!selectedCommitment.value) return
  pdfLoading.value = true
  pdfError.value = null
  try {
    const { data: blob, error } = await api.POST(
      '/api/v1/exports/commitments/{commitmentId}/pdf',
      {
        params: { path: { commitmentId: selectedCommitment.value.id } },
        parseAs: 'blob',
      },
    )
    if (error || !blob) throw new Error('PO PDF failed')
    if (commitmentPdfUrl.value) URL.revokeObjectURL(commitmentPdfUrl.value)
    commitmentPdfUrl.value = URL.createObjectURL(blob as Blob)
  } catch {
    pdfError.value = t('drawer.pdfError')
  } finally {
    pdfLoading.value = false
  }
}

// Payment Voucher Drawer (PDF + Void + Refund)
const paymentDrawerOpen = ref(false)
const selectedPayment = ref<Payment | null>(null)
const paymentPdfUrl = ref<string | null>(null)
const voidModalOpen = ref(false)
const voidReason = ref('')

function openPaymentDrawer(row: Payment): void {
  selectedPayment.value = row
  voidModalOpen.value = false
  voidReason.value = ''
  if (paymentPdfUrl.value) {
    URL.revokeObjectURL(paymentPdfUrl.value)
    paymentPdfUrl.value = null
  }
  paymentDrawerOpen.value = true
}

async function generateVoucherPdf(): Promise<void> {
  if (!selectedPayment.value) return
  pdfLoading.value = true
  pdfError.value = null
  try {
    const { data: blob, error } = await api.POST(
      '/api/v1/exports/vouchers/{paymentId}/pdf',
      {
        params: { path: { paymentId: selectedPayment.value.id } },
        parseAs: 'blob',
      },
    )
    if (error || !blob) throw new Error('Voucher PDF failed')
    if (paymentPdfUrl.value) URL.revokeObjectURL(paymentPdfUrl.value)
    paymentPdfUrl.value = URL.createObjectURL(blob as Blob)
  } catch {
    pdfError.value = t('drawer.pdfError')
  } finally {
    pdfLoading.value = false
  }
}

async function handleVoidPayment(): Promise<void> {
  if (!selectedPayment.value || !voidReason.value.trim()) return
  formSubmitting.value = true
  try {
    const { data, error } = await api.POST('/api/v1/payments/{id}/void', {
      params: { path: { id: selectedPayment.value.id } },
      body: { reason: voidReason.value.trim() },
    })
    if (!error && data) {
      selectedPayment.value = data.data
      voidModalOpen.value = false
      await Promise.all([paymentsQuery.refetch(), commitmentsQuery.refetch()])
    }
  } finally {
    formSubmitting.value = false
  }
}

function startRefundFromPayment(payment: Payment): void {
  paymentDrawerOpen.value = false
  viewMode.value = 'disbursements'
  createPanel.value = 'payment'
  newDirectPayment.value = {
    department_id: payment.department_id,
    commitment_id: payment.commitment_id ?? '',
    installment_id: '',
    payee_id: payment.payee_id ?? '',
    payment_type: 'REFUND',
    parent_payment_id: payment.id,
    payment_method: payment.payment_method,
    bank_reference: '',
    description: `Refund for ${payment.voucher_no}`,
    currency_code: payment.currency_code,
    subtotal_amount: payment.subtotal_amount,
    tax_amount: payment.tax_amount,
    total_amount: payment.total_amount,
    tax_invoice_no: payment.tax_invoice_no ?? '',
  }
}

// Payee Inspection & Edit Drawer
const payeeDrawerOpen = ref(false)
const selectedPayee = ref<Payee | null>(null)
const editPayee = ref({
  name: '',
  payee_type: 'SUPPLIER' as PayeeType,
  tax_id: '',
  phone: '',
  email: '',
  bank_name: '',
  bank_account_no: '',
  bank_account_name: '',
  is_active: true,
})

function openPayeeDrawer(row: Payee): void {
  selectedPayee.value = row
  editPayee.value = {
    name: row.name,
    payee_type: row.payee_type,
    tax_id: row.tax_id ?? '',
    phone: row.phone ?? '',
    email: row.email ?? '',
    bank_name: row.bank_name ?? '',
    bank_account_no: row.bank_account_no ?? '',
    bank_account_name: row.bank_account_name ?? '',
    is_active: row.is_active,
  }
  payeeDrawerOpen.value = true
}

async function handleSavePayee(): Promise<void> {
  if (!selectedPayee.value) return
  formSubmitting.value = true
  try {
    const { data, error } = await api.PATCH('/api/v1/payees/{id}', {
      params: { path: { id: selectedPayee.value.id } },
      body: {
        name: editPayee.value.name.trim(),
        payee_type: editPayee.value.payee_type,
        tax_id: editPayee.value.tax_id.trim() || null,
        phone: editPayee.value.phone.trim() || null,
        email: editPayee.value.email.trim() || null,
        bank_name: editPayee.value.bank_name.trim() || null,
        bank_account_no: editPayee.value.bank_account_no.trim() || null,
        bank_account_name: editPayee.value.bank_account_name.trim() || null,
        is_active: editPayee.value.is_active,
      },
    })
    if (!error && data) {
      selectedPayee.value = data.data
      payeeDrawerOpen.value = false
      formSuccess.value = t('payees.messages.updated')
      await payeesQuery.refetch()
    }
  } finally {
    formSubmitting.value = false
  }
}

onBeforeUnmount(() => {
  if (commitmentPdfUrl.value) URL.revokeObjectURL(commitmentPdfUrl.value)
  if (paymentPdfUrl.value) URL.revokeObjectURL(paymentPdfUrl.value)
})
</script>

<template>
  <div class="space-y-6">
    <!-- Header -->
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 class="text-xl font-semibold tracking-tight text-[var(--jl-text)]">
          {{ t('workspaces.payments.title') }}
        </h1>
        <p class="mt-1 text-sm text-[var(--jl-text-muted)]">
          {{ t('workspaces.payments.subtitle') }}
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <NuxtLink to="/reconciliation">
          <UiButton variant="outline" size="md">
            <ArrowLeftRight class="h-4 w-4" />
            {{ t('reconciliation.navShort') }}
          </UiButton>
        </NuxtLink>
        <NuxtLink to="/imports?entity=PAYEE">
          <UiButton variant="outline" size="md">
            <FileSpreadsheet class="h-4 w-4" />
            {{ t('imports.quickPayees') }}
          </UiButton>
        </NuxtLink>
        <UiButton variant="outline" size="md" :disabled="exportLoading" @click="handleExportExcel">
          <Download class="h-4 w-4" />
          {{ exportLoading ? t('dashboard.exporting') : t('dashboard.exportExcel') }}
        </UiButton>
        <UiButton variant="outline" size="md" @click="createPanel = 'payee'; viewMode = 'payees'">
          <Users class="h-4 w-4" />
          {{ t('payees.actions.newPayee') }}
        </UiButton>
        <UiButton variant="outline" size="md" @click="createPanel = 'commitment'; viewMode = 'commitments'">
          <Plus class="h-4 w-4" />
          {{ t('payments.actions.newCommitment') }}
        </UiButton>
        <UiButton variant="default" size="md" @click="createPanel = 'payment'; viewMode = 'disbursements'">
          <CreditCard class="h-4 w-4" />
          {{ t('payments.actions.recordPayment') }}
        </UiButton>
      </div>
    </div>

    <!-- Sub-Navigation Tabs -->
    <div class="inline-flex rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] p-0.5 text-xs">
      <button
        type="button"
        class="rounded px-3 py-1.5 font-medium cursor-pointer"
        :class="
          viewMode === 'commitments'
            ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
            : 'text-[var(--jl-text-muted)]'
        "
        @click="viewMode = 'commitments'"
      >
        {{ t('payments.views.commitments') }}
      </button>
      <button
        type="button"
        class="rounded px-3 py-1.5 font-medium cursor-pointer"
        :class="
          viewMode === 'disbursements'
            ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
            : 'text-[var(--jl-text-muted)]'
        "
        @click="viewMode = 'disbursements'"
      >
        {{ t('payments.views.disbursements') }}
      </button>
      <button
        type="button"
        class="rounded px-3 py-1.5 font-medium cursor-pointer"
        :class="
          viewMode === 'payees'
            ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
            : 'text-[var(--jl-text-muted)]'
        "
        @click="viewMode = 'payees'"
      >
        {{ t('payments.views.payees') }}
      </button>
    </div>

    <div
      v-if="formSuccess"
      class="flex items-center justify-between rounded-md border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
    >
      <span>{{ formSuccess }}</span>
      <button type="button" class="cursor-pointer" @click="formSuccess = null">
        <X class="h-3.5 w-3.5" />
      </button>
    </div>

    <!-- Create Commitment Panel -->
    <form
      v-if="createPanel === 'commitment'"
      class="jl-card rounded-lg p-5 space-y-4"
      @submit.prevent="handleCreateCommitment"
    >
      <div class="flex items-center justify-between border-b border-[var(--jl-border)] pb-3">
        <h2 class="text-sm font-semibold">{{ t('payments.actions.newCommitment') }}</h2>
        <button type="button" class="cursor-pointer" @click="createPanel = 'none'">
          <X class="h-4 w-4" />
        </button>
      </div>

      <div v-if="formError" class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
        {{ formError }}
      </div>

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('payments.fields.approvedRequest') }}</label>
          <select
            v-model="newCommitment.payment_request_id"
            class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm"
            @change="syncCommitmentFromRequest"
          >
            <option value="">{{ t('payments.fields.standalonePo') }}</option>
            <option v-for="r in approvedRequests" :key="r.id" :value="r.id">
              {{ r.request_no }} — {{ r.title }}
            </option>
          </select>
        </div>

        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('expenses.fields.payee') }}</label>
          <select
            v-model="newCommitment.payee_id"
            class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm"
          >
            <option value="">—</option>
            <option v-for="p in payeesList" :key="p.id" :value="p.id">
              {{ p.name }} ({{ p.code }})
            </option>
          </select>
        </div>

        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('payments.columns.title') }}</label>
          <UiInput v-model="newCommitment.title" placeholder="Generator Supply & Installation" />
        </div>

        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('expenses.fields.subtotal') }}</label>
          <input
            v-model="newCommitment.subtotal_amount"
            type="text"
            placeholder="5000.00"
            class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm font-mono tabular-nums"
            @input="newCommitment.total_amount = sumManualTax(newCommitment.subtotal_amount, newCommitment.tax_amount)"
          />
        </div>

        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('expenses.fields.taxAmount') }}</label>
          <input
            v-model="newCommitment.tax_amount"
            type="text"
            placeholder="0.00"
            class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm font-mono tabular-nums"
            @input="newCommitment.total_amount = sumManualTax(newCommitment.subtotal_amount, newCommitment.tax_amount)"
          />
        </div>

        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('payments.columns.retention') }} (%)</label>
          <UiInput v-model="newCommitment.retention_percent" placeholder="10.00" class="font-mono tabular-nums" />
        </div>
      </div>

      <div class="flex justify-end gap-2">
        <UiButton type="button" variant="outline" size="sm" @click="createPanel = 'none'">
          {{ t('common.cancel') }}
        </UiButton>
        <UiButton type="submit" size="sm" :disabled="formSubmitting">
          {{ formSubmitting ? t('common.saving') : t('payments.actions.newCommitment') }}
        </UiButton>
      </div>
    </form>

    <!-- Record Payment / Refund Panel -->
    <form
      v-if="createPanel === 'payment'"
      class="jl-card rounded-lg p-5 space-y-4"
      @submit.prevent="handleCreatePayment"
    >
      <div class="flex items-center justify-between border-b border-[var(--jl-border)] pb-3">
        <h2 class="text-sm font-semibold">{{ t('payments.actions.recordPayment') }}</h2>
        <button type="button" class="cursor-pointer" @click="createPanel = 'none'">
          <X class="h-4 w-4" />
        </button>
      </div>

      <div v-if="formError" class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
        {{ formError }}
      </div>

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('payments.columns.type') }}</label>
          <select
            v-model="newDirectPayment.payment_type"
            class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm"
          >
            <option value="STANDARD">STANDARD</option>
            <option value="REFUND">REFUND</option>
            <option value="CREDIT_NOTE">CREDIT_NOTE</option>
          </select>
        </div>

        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('payments.columns.method') }}</label>
          <select
            v-model="newDirectPayment.payment_method"
            class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm"
          >
            <option value="ABA">ABA</option>
            <option value="ACLEDA">ACLEDA</option>
            <option value="WING">WING</option>
            <option value="BANK_TRANSFER">BANK_TRANSFER</option>
            <option value="CASH">CASH</option>
            <option value="CHEQUE">CHEQUE</option>
            <option value="OTHER">OTHER</option>
          </select>
        </div>

        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('payments.columns.bankRef') }}</label>
          <UiInput v-model="newDirectPayment.bank_reference" placeholder="FT-2026-00912" class="font-mono" />
        </div>

        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('expenses.fields.subtotal') }}</label>
          <input
            v-model="newDirectPayment.subtotal_amount"
            type="text"
            placeholder="500.00"
            class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm font-mono tabular-nums"
            @input="newDirectPayment.total_amount = sumManualTax(newDirectPayment.subtotal_amount, newDirectPayment.tax_amount)"
          />
        </div>

        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('expenses.fields.taxAmount') }}</label>
          <input
            v-model="newDirectPayment.tax_amount"
            type="text"
            placeholder="0.00"
            class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm font-mono tabular-nums"
            @input="newDirectPayment.total_amount = sumManualTax(newDirectPayment.subtotal_amount, newDirectPayment.tax_amount)"
          />
        </div>

        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('header.currency') }}</label>
          <select
            v-model="newDirectPayment.currency_code"
            class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm"
          >
            <option v-for="c in appStore.activeCurrencies" :key="c.code" :value="c.code">
              {{ c.code }}
            </option>
          </select>
        </div>
      </div>

      <div class="flex justify-end gap-2">
        <UiButton type="button" variant="outline" size="sm" @click="createPanel = 'none'">
          {{ t('common.cancel') }}
        </UiButton>
        <UiButton type="submit" size="sm" :disabled="formSubmitting">
          {{ formSubmitting ? t('common.saving') : t('payments.actions.recordPayment') }}
        </UiButton>
      </div>
    </form>

    <!-- New Payee Panel -->
    <form
      v-if="createPanel === 'payee'"
      class="jl-card rounded-lg p-5 space-y-4"
      @submit.prevent="handleCreatePayee"
    >
      <div class="flex items-center justify-between border-b border-[var(--jl-border)] pb-3">
        <h2 class="text-sm font-semibold">{{ t('payees.actions.newPayee') }}</h2>
        <button type="button" class="cursor-pointer" @click="createPanel = 'none'">
          <X class="h-4 w-4" />
        </button>
      </div>

      <div v-if="formError" class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
        {{ formError }}
      </div>

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('table.columns.code') }}</label>
          <UiInput v-model="newPayee.code" placeholder="SUP-001" class="font-mono" />
        </div>
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('payees.columns.name') }}</label>
          <UiInput v-model="newPayee.name" placeholder="Phnom Penh Packaging Co." />
        </div>
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('payees.columns.type') }}</label>
          <select
            v-model="newPayee.payee_type"
            class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm"
          >
            <option value="SUPPLIER">SUPPLIER</option>
            <option value="CONTRACTOR">CONTRACTOR</option>
            <option value="UTILITY">UTILITY</option>
            <option value="GOVERNMENT">GOVERNMENT</option>
            <option value="EMPLOYEE">EMPLOYEE</option>
            <option value="OTHER">OTHER</option>
          </select>
        </div>
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('payees.fields.bankName') }}</label>
          <UiInput v-model="newPayee.bank_name" placeholder="ABA Bank" />
        </div>
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('payees.fields.bankAccount') }}</label>
          <UiInput v-model="newPayee.bank_account_no" placeholder="001-234-567" class="font-mono" />
        </div>
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('payees.fields.taxId') }}</label>
          <UiInput v-model="newPayee.tax_id" placeholder="K001-123456789" class="font-mono" />
        </div>
      </div>

      <div class="flex justify-end gap-2">
        <UiButton type="button" variant="outline" size="sm" @click="createPanel = 'none'">
          {{ t('common.cancel') }}
        </UiButton>
        <UiButton type="submit" size="sm" :disabled="formSubmitting">
          {{ formSubmitting ? t('common.saving') : t('payees.actions.newPayee') }}
        </UiButton>
      </div>
    </form>

    <!-- Backend-Driven Tables -->
    <UiServerDataTable
      v-if="viewMode === 'commitments'"
      page-key="payments-commitments"
      :columns="commitmentColumns"
      :data="commitmentsList"
      :meta="commitmentsMeta"
      :table-query="tableQuery"
      :tabs="commitmentTabs"
      :presets="commitmentPresets"
      :is-loading="commitmentsQuery.isLoading.value"
      :is-error="commitmentsQuery.isError.value"
      @row-click="openCommitmentDrawer"
      @retry="commitmentsQuery.refetch()"
    />

    <UiServerDataTable
      v-else-if="viewMode === 'disbursements'"
      page-key="payments-disbursements"
      :columns="paymentColumns"
      :data="paymentsList"
      :meta="paymentsMeta"
      :table-query="tableQuery"
      :tabs="paymentTabs"
      :presets="paymentPresets"
      :is-loading="paymentsQuery.isLoading.value"
      :is-error="paymentsQuery.isError.value"
      @row-click="openPaymentDrawer"
      @retry="paymentsQuery.refetch()"
    />

    <UiServerDataTable
      v-else
      page-key="payments-payees"
      :columns="payeeColumns"
      :data="payeesList"
      :meta="payeesMeta"
      :table-query="tableQuery"
      :tabs="payeeTabs"
      :is-loading="payeesQuery.isLoading.value"
      :is-error="payeesQuery.isError.value"
      @row-click="openPayeeDrawer"
      @retry="payeesQuery.refetch()"
    />

    <!-- Commitment & Installments Slide-Over Drawer -->
    <UiSlideOverDrawer
      :open="commitmentDrawerOpen"
      :title="selectedCommitment?.title ?? t('drawer.title')"
      :subtitle="selectedCommitment?.commitment_no"
      :pdf-url="commitmentPdfUrl"
      :pdf-loading="pdfLoading"
      :pdf-error="pdfError"
      :side-by-side="true"
      @update:open="commitmentDrawerOpen = $event"
      @preview-pdf="generateCommitmentPoPdf"
    >
      <template #metadata>
        <template v-if="selectedCommitment">
          <div class="grid grid-cols-2 gap-3 rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-3.5 text-xs">
            <div>
              <div class="text-[var(--jl-text-subtle)]">{{ t('payments.columns.totalContract') }}</div>
              <div class="text-base font-semibold font-mono tabular-nums">
                {{ formatMoney(selectedCommitment.total_amount, selectedCommitment.currency_code, appStore.currencies) }}
              </div>
              <div class="text-[11px] font-mono tabular-nums text-[var(--jl-text-subtle)]">
                {{ formatMoney(selectedCommitment.base_amount, selectedCommitment.base_currency_code, appStore.currencies) }}
              </div>
            </div>
            <div class="text-right">
              <div class="text-[var(--jl-text-subtle)]">{{ t('payments.columns.retention') }}</div>
              <div class="text-base font-semibold font-mono tabular-nums text-[var(--jl-gold)]">
                {{ selectedCommitment.retention_percent }}% ({{ formatMoney(selectedCommitment.retention_amount, selectedCommitment.currency_code, appStore.currencies) }})
              </div>
              <div class="text-[11px] text-[var(--jl-text-subtle)]">
                {{ selectedCommitment.retention_released ? t('payments.retentionReleased') : t('payments.retentionHeld') }}
              </div>
            </div>
          </div>

          <div class="space-y-2">
            <h3 class="text-xs font-semibold uppercase tracking-wider text-[var(--jl-text-subtle)]">
              {{ t('payments.installments.title') }}
            </h3>
            <div
              v-if="commitmentInstallments.length === 0"
              class="rounded-md border border-[var(--jl-border)] p-3 text-xs text-[var(--jl-text-subtle)]"
            >
              {{ t('payments.installments.empty') }}
            </div>
            <div
              v-for="inst in commitmentInstallments"
              :key="inst.id"
              class="flex items-center justify-between gap-3 rounded-md border border-[var(--jl-border)] px-3 py-2.5 text-xs"
            >
              <div>
                <div class="flex items-center gap-2 font-medium">
                  <span>#{{ inst.sequence_no }} · {{ inst.title }}</span>
                  <UiBadge v-if="inst.is_retention_release" variant="gold">
                    {{ t('payments.columns.retention') }}
                  </UiBadge>
                </div>
                <div class="text-[11px] text-[var(--jl-text-subtle)] tabular-nums">
                  {{ new Date(inst.due_date).toLocaleDateString() }} ·
                  {{ t('payments.columns.remaining') }}:
                  {{ formatMoney(inst.remaining_amount, selectedCommitment.currency_code, appStore.currencies) }}
                </div>
              </div>
              <div class="flex items-center gap-2">
                <UiBadge :variant="statusVariant(inst.status)">{{ inst.status }}</UiBadge>
                <UiButton
                  v-if="inst.status !== 'PAID' && inst.status !== 'CANCELLED'"
                  size="sm"
                  variant="outline"
                  @click="startInstallmentPayment(inst)"
                >
                  {{ t('dashboard.actionQueue.payNow') }}
                </UiButton>
              </div>
            </div>
          </div>

          <!-- Add Installment Form -->
          <div class="rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-3 space-y-2">
            <div class="text-xs font-semibold">{{ t('payments.installments.add') }}</div>
            <div class="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <input
                v-model="newInstallment.title"
                type="text"
                :placeholder="t('payments.installments.titlePlaceholder')"
                class="h-8 rounded border border-[var(--jl-border)] bg-[var(--jl-card)] px-2 text-xs"
              />
              <input
                v-model="newInstallment.due_date"
                type="date"
                class="h-8 rounded border border-[var(--jl-border)] bg-[var(--jl-card)] px-2 text-xs"
              />
              <input
                v-model="newInstallment.amount"
                type="text"
                placeholder="1000.00"
                class="h-8 rounded border border-[var(--jl-border)] bg-[var(--jl-card)] px-2 text-xs font-mono tabular-nums"
              />
            </div>
            <div class="flex items-center justify-between pt-1">
              <label class="inline-flex items-center gap-1.5 text-xs">
                <input v-model="newInstallment.is_retention_release" type="checkbox" />
                {{ t('payments.installments.retentionRelease') }}
              </label>
              <UiButton size="sm" :disabled="formSubmitting" @click="handleAddInstallment">
                <Plus class="h-3.5 w-3.5" />
                {{ t('payments.installments.add') }}
              </UiButton>
            </div>
          </div>

          <!-- Commitment Change Orders -->
          <div class="space-y-2.5 border-t border-[var(--jl-border)] pt-3">
            <div class="flex items-center justify-between">
              <h3 class="text-xs font-semibold uppercase tracking-wider text-[var(--jl-text-subtle)]">
                {{ t('changeOrders.title') }}
              </h3>
              <UiBadge variant="default">{{ changeOrders.length }}</UiBadge>
            </div>

            <div
              v-if="changeOrderError"
              class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
            >
              {{ changeOrderError }}
            </div>

            <div v-if="changeOrdersLoading" class="text-xs text-[var(--jl-text-subtle)]">
              {{ t('table.loading') }}
            </div>
            <div
              v-else-if="changeOrders.length === 0"
              class="rounded-md border border-[var(--jl-border)] p-3 text-xs text-[var(--jl-text-subtle)]"
            >
              {{ t('changeOrders.empty') }}
            </div>
            <div v-else class="space-y-2">
              <div
                v-for="co in changeOrders"
                :key="co.id"
                class="rounded-md border border-[var(--jl-border)] px-3 py-2.5 text-xs space-y-1.5"
              >
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2">
                    <span class="font-mono font-semibold text-[var(--jl-text)] tabular-nums">
                      {{ co.change_order_no }}
                    </span>
                    <UiBadge
                      :variant="
                        co.status === 'APPROVED'
                          ? 'success'
                          : co.status === 'REJECTED'
                            ? 'destructive'
                            : 'warning'
                      "
                    >
                      {{ co.status }}
                    </UiBadge>
                  </div>
                  <span class="font-mono font-semibold tabular-nums text-[var(--jl-accent)]">
                    {{ parseDecimal(co.delta_amount) >= 0 ? '+' : '' }}{{ formatMoney(co.delta_amount, co.currency_code, appStore.currencies) }}
                  </span>
                </div>
                <p class="text-[var(--jl-text-muted)]">{{ co.reason }}</p>
                <div v-if="co.rejection_reason" class="text-[11px] text-red-600 dark:text-red-400">
                  {{ co.rejection_reason }}
                </div>

                <div
                  v-if="rejectChangeOrderId === co.id"
                  class="rounded border border-red-200 bg-red-50/60 p-2 space-y-1.5 dark:border-red-900 dark:bg-red-950/30"
                >
                  <input
                    v-model="rejectChangeOrderReason"
                    type="text"
                    :placeholder="t('changeOrders.fields.rejectReason')"
                    class="h-7 w-full rounded border border-[var(--jl-border)] bg-[var(--jl-card)] px-2 text-xs"
                  />
                  <div class="flex justify-end gap-1.5">
                    <UiButton size="sm" variant="outline" @click="rejectChangeOrderId = null">
                      {{ t('common.cancel') }}
                    </UiButton>
                    <UiButton
                      size="sm"
                      variant="destructive"
                      :disabled="formSubmitting || !rejectChangeOrderReason.trim()"
                      @click="handleConfirmRejectChangeOrder"
                    >
                      {{ t('expenses.actions.confirmReject') }}
                    </UiButton>
                  </div>
                </div>

                <div v-if="co.status === 'PENDING'" class="flex items-center justify-end gap-1.5 pt-1">
                  <UiButton
                    size="sm"
                    variant="outline"
                    :disabled="formSubmitting"
                    @click="rejectChangeOrderId = co.id; rejectChangeOrderReason = ''"
                  >
                    <XCircle class="h-3.5 w-3.5" />
                    {{ t('expenses.actions.reject') }}
                  </UiButton>
                  <UiButton
                    size="sm"
                    :disabled="formSubmitting"
                    @click="handleApproveChangeOrder(co)"
                  >
                    <Check class="h-3.5 w-3.5" />
                    {{ t('expenses.actions.approve') }}
                  </UiButton>
                </div>
              </div>
            </div>

            <div class="rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-3 space-y-2">
              <div class="text-xs font-semibold">{{ t('changeOrders.actions.new') }}</div>
              <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  v-model="changeOrderForm.delta_amount"
                  type="text"
                  :placeholder="t('changeOrders.fields.deltaPlaceholder')"
                  class="h-8 rounded border border-[var(--jl-border)] bg-[var(--jl-card)] px-2 text-xs font-mono tabular-nums"
                />
                <input
                  v-model="changeOrderForm.reason"
                  type="text"
                  :placeholder="t('changeOrders.fields.reasonPlaceholder')"
                  class="h-8 rounded border border-[var(--jl-border)] bg-[var(--jl-card)] px-2 text-xs"
                />
              </div>
              <input
                v-model="changeOrderForm.over_budget_justification"
                type="text"
                :placeholder="t('changeOrders.fields.overBudgetPlaceholder')"
                class="h-8 w-full rounded border border-[var(--jl-border)] bg-[var(--jl-card)] px-2 text-xs"
              />
              <div class="flex justify-end">
                <UiButton size="sm" :disabled="formSubmitting" @click="handleCreateChangeOrder">
                  <Plus class="h-3.5 w-3.5" />
                  {{ t('changeOrders.actions.submit') }}
                </UiButton>
              </div>
            </div>
          </div>
        </template>
      </template>

      <template #document>
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs text-[var(--jl-text-subtle)]">
            {{ commitmentPdfUrl ? t('drawer.pdfReady') : t('payments.poPdfPrompt') }}
          </span>
          <UiButton size="sm" variant="outline" :disabled="pdfLoading" @click="generateCommitmentPoPdf">
            <FileText class="h-3.5 w-3.5" />
            {{ pdfLoading ? t('drawer.generatingPdf') : t('payments.actions.previewPoPdf') }}
          </UiButton>
        </div>
        <iframe
          v-if="commitmentPdfUrl"
          :src="commitmentPdfUrl"
          title="PO PDF Preview"
          class="min-h-[480px] w-full flex-1 rounded-md border border-[var(--jl-border)] bg-white"
        />
      </template>
    </UiSlideOverDrawer>

    <!-- Payment Voucher Slide-Over Drawer -->
    <UiSlideOverDrawer
      :open="paymentDrawerOpen"
      :title="selectedPayment?.voucher_no ?? t('drawer.title')"
      :subtitle="selectedPayment?.payment_method"
      :pdf-url="paymentPdfUrl"
      :pdf-loading="pdfLoading"
      :pdf-error="pdfError"
      :side-by-side="true"
      @update:open="paymentDrawerOpen = $event"
      @preview-pdf="generateVoucherPdf"
    >
      <template #metadata>
        <template v-if="selectedPayment">
          <dl class="divide-y divide-[var(--jl-border)] rounded-md border border-[var(--jl-border)]">
            <div class="flex items-center justify-between px-4 py-2 text-xs">
              <dt class="text-[var(--jl-text-subtle)]">{{ t('expenses.drawer.originalTotal') }}</dt>
              <dd class="font-mono font-semibold tabular-nums">
                {{ formatMoney(selectedPayment.total_amount, selectedPayment.currency_code, appStore.currencies) }}
              </dd>
            </div>
            <div class="flex items-center justify-between px-4 py-2 text-xs">
              <dt class="text-[var(--jl-text-subtle)]">{{ t('expenses.drawer.lockedBaseTotal') }}</dt>
              <dd class="font-mono font-semibold tabular-nums text-[var(--jl-accent)]">
                {{ formatMoney(selectedPayment.base_amount, selectedPayment.base_currency_code, appStore.currencies) }}
              </dd>
            </div>
            <div class="flex items-center justify-between px-4 py-2 text-xs">
              <dt class="text-[var(--jl-text-subtle)]">{{ t('payments.columns.bankRef') }}</dt>
              <dd class="font-mono tabular-nums">{{ selectedPayment.bank_reference || '—' }}</dd>
            </div>
            <div class="flex items-center justify-between px-4 py-2 text-xs">
              <dt class="text-[var(--jl-text-subtle)]">{{ t('expenses.fields.taxInvoiceNo') }}</dt>
              <dd class="font-mono tabular-nums">{{ selectedPayment.tax_invoice_no || '—' }}</dd>
            </div>
            <div class="flex items-center justify-between px-4 py-2 text-xs">
              <dt class="text-[var(--jl-text-subtle)]">{{ t('table.columns.status') }}</dt>
              <dd>
                <UiBadge :variant="statusVariant(selectedPayment.status)">
                  {{ selectedPayment.status }}
                </UiBadge>
              </dd>
            </div>
          </dl>

          <FinanceReceiptUploadDropzone
            entity-type="PAYMENT"
            :entity-id="selectedPayment.id"
            doc-type="BANK_SLIP"
          />

          <div
            v-if="voidModalOpen"
            class="rounded-md border border-red-200 bg-red-50/70 p-3 space-y-2"
          >
            <label class="block text-xs font-semibold text-red-800">{{ t('payments.actions.voidReason') }}</label>
            <textarea
              v-model="voidReason"
              rows="2"
              class="w-full rounded border border-[var(--jl-border)] bg-[var(--jl-card)] px-2.5 py-1.5 text-xs"
            />
            <div class="flex justify-end gap-2">
              <UiButton size="sm" variant="outline" @click="voidModalOpen = false">
                {{ t('common.cancel') }}
              </UiButton>
              <UiButton
                size="sm"
                variant="destructive"
                :disabled="formSubmitting || !voidReason.trim()"
                @click="handleVoidPayment"
              >
                {{ t('payments.actions.confirmVoid') }}
              </UiButton>
            </div>
          </div>

          <div v-if="selectedPayment.status === 'POSTED'" class="flex flex-wrap gap-2">
            <UiButton size="sm" variant="outline" @click="startRefundFromPayment(selectedPayment)">
              <RotateCcw class="h-3.5 w-3.5" />
              {{ t('payments.actions.recordRefund') }}
            </UiButton>
            <UiButton size="sm" variant="destructive" @click="voidModalOpen = !voidModalOpen">
              <Ban class="h-3.5 w-3.5" />
              {{ t('payments.actions.voidPayment') }}
            </UiButton>
          </div>
        </template>
      </template>

      <template #document>
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs text-[var(--jl-text-subtle)]">
            {{ paymentPdfUrl ? t('drawer.pdfReady') : t('payments.voucherPdfPrompt') }}
          </span>
          <UiButton size="sm" variant="outline" :disabled="pdfLoading" @click="generateVoucherPdf">
            <FileText class="h-3.5 w-3.5" />
            {{ pdfLoading ? t('drawer.generatingPdf') : t('payments.actions.previewVoucherPdf') }}
          </UiButton>
        </div>
        <iframe
          v-if="paymentPdfUrl"
          :src="paymentPdfUrl"
          title="Khmer Payment Voucher PDF"
          class="min-h-[480px] w-full flex-1 rounded-md border border-[var(--jl-border)] bg-white"
        />
      </template>
    </UiSlideOverDrawer>

    <!-- Payee Edit Drawer -->
    <UiSlideOverDrawer
      :open="payeeDrawerOpen"
      :title="selectedPayee?.name ?? t('payees.drawerTitle')"
      :subtitle="selectedPayee?.code"
      @update:open="payeeDrawerOpen = $event"
    >
      <template #metadata>
        <div v-if="selectedPayee" class="space-y-3">
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('payees.columns.name') }}</label>
            <UiInput v-model="editPayee.name" />
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('payees.columns.type') }}</label>
            <select
              v-model="editPayee.payee_type"
              class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm"
            >
              <option value="SUPPLIER">SUPPLIER</option>
              <option value="CONTRACTOR">CONTRACTOR</option>
              <option value="UTILITY">UTILITY</option>
              <option value="GOVERNMENT">GOVERNMENT</option>
              <option value="EMPLOYEE">EMPLOYEE</option>
              <option value="OTHER">OTHER</option>
            </select>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div class="space-y-1">
              <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('payees.fields.bankName') }}</label>
              <UiInput v-model="editPayee.bank_name" />
            </div>
            <div class="space-y-1">
              <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('payees.fields.bankAccount') }}</label>
              <UiInput v-model="editPayee.bank_account_no" class="font-mono" />
            </div>
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('payees.fields.taxId') }}</label>
            <UiInput v-model="editPayee.tax_id" class="font-mono" />
          </div>
          <label class="inline-flex items-center gap-2 text-xs">
            <input v-model="editPayee.is_active" type="checkbox" />
            {{ t('table.columns.active') }}
          </label>
          <div class="flex justify-end pt-2">
            <UiButton size="sm" :disabled="formSubmitting" @click="handleSavePayee">
              {{ formSubmitting ? t('common.saving') : t('payees.actions.save') }}
            </UiButton>
          </div>
        </div>
      </template>
    </UiSlideOverDrawer>
  </div>
</template>
