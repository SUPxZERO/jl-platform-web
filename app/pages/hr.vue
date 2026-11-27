<script setup lang="ts">
import { computed, h, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useQuery } from '@tanstack/vue-query'
import { type ColumnDef } from '@tanstack/vue-table'
import {
  Banknote,
  CalendarOff,
  Lock,
  Plus,
  Receipt,
  Users,
  Wallet,
  X,
} from 'lucide-vue-next'
import { useAppStore } from '~/stores/app'
import { useServerTableQuery } from '~/composables/useServerTableQuery'
import {
  extractApiError,
  useApiClient,
  type BudgetLine,
  type CashAdvance,
  type CreateEmployeeRequest,
  type CreateLeaveRequest,
  type CreatePayrollLineInput,
  type Employee,
  type ExpenseClaim,
  type LeaveRequest,
  type PaginatedBudgetLines,
  type PaginatedCashAdvances,
  type PaginatedEmployees,
  type PaginatedExpenseClaims,
  type PaginatedLeaveRequests,
  type PaginatedPayrollBatches,
  type PaginationMeta,
  type PayrollBatch,
} from '~/composables/useApiClient'
import {
  computeBaseAmount,
  formatMoney,
  parseDecimal,
} from '~/composables/useCurrencyFormat'
import type { ServerTableTab } from '~/components/ui/ServerDataTable.vue'
import UiBadge from '~/components/ui/Badge.vue'
import type { HrOperationItem } from '~/components/hr/HrOperationsDrawer.vue'

type HrViewMode = 'employees' | 'payroll' | 'claims' | 'advances' | 'leave'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const appStore = useAppStore()
const api = useApiClient()

const VALID_VIEWS = new Set<HrViewMode>(['employees', 'payroll', 'claims', 'advances', 'leave'])

const viewMode = ref<HrViewMode>(
  typeof route.query.view === 'string' && VALID_VIEWS.has(route.query.view as HrViewMode)
    ? (route.query.view as HrViewMode)
    : 'employees',
)

watch(
  () => route.query.view,
  (val) => {
    if (typeof val === 'string' && VALID_VIEWS.has(val as HrViewMode)) {
      viewMode.value = val as HrViewMode
    }
  },
)

const tableQuery = useServerTableQuery({
  tab: 'all',
  dept: 'all',
  q: '',
  page: 1,
  pageSize: 20,
  sortBy: 'created_at',
  sortDir: 'desc',
})

function switchView(nextView: HrViewMode): void {
  viewMode.value = nextView
  createOpen.value = false
  void router.replace({
    query: {
      ...route.query,
      view: nextView,
      tab: 'all',
      page: '1',
      q: '',
    },
  })
}

const effectiveDept = computed(() =>
  tableQuery.state.value.dept !== 'all'
    ? tableQuery.state.value.dept
    : appStore.activeDepartment,
)

const currencyParam = computed(() =>
  appStore.activeCurrency === 'ORIGINAL'
    ? 'ORIGINAL'
    : appStore.activeCurrency,
)

// Queries
const employeesQuery = useQuery<PaginatedEmployees>({
  queryKey: [
    'hr-employees',
    tableQuery.apiQueryParams,
    effectiveDept,
    () => appStore.activeCompanyId,
  ],
  enabled: () => viewMode.value === 'employees',
  queryFn: async () => {
    const qState = tableQuery.state.value
    const { data, error } = await api.GET('/api/v1/hr/employees', {
      params: {
        query: {
          tab: qState.tab,
          dept: effectiveDept.value,
          q: qState.q || undefined,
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

const employeeOptionsQuery = useQuery<PaginatedEmployees>({
  queryKey: ['hr-employee-options', () => appStore.activeCompanyId],
  queryFn: async () => {
    const { data, error } = await api.GET('/api/v1/hr/employees', {
      params: { query: { tab: 'ACTIVE', pageSize: 100 } },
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

const payrollQuery = useQuery<PaginatedPayrollBatches>({
  queryKey: [
    'hr-payroll-batches',
    tableQuery.apiQueryParams,
    effectiveDept,
    () => appStore.activeCompanyId,
  ],
  enabled: () => viewMode.value === 'payroll',
  queryFn: async () => {
    const qState = tableQuery.state.value
    const { data, error } = await api.GET('/api/v1/hr/payroll-batches', {
      params: {
        query: {
          tab: qState.tab,
          dept: effectiveDept.value,
          q: qState.q || undefined,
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

const claimsQuery = useQuery<PaginatedExpenseClaims>({
  queryKey: [
    'hr-expense-claims',
    tableQuery.apiQueryParams,
    effectiveDept,
    currencyParam,
    () => appStore.activeCompanyId,
  ],
  enabled: () => viewMode.value === 'claims',
  queryFn: async () => {
    const qState = tableQuery.state.value
    const { data, error } = await api.GET('/api/v1/hr/expense-claims', {
      params: {
        query: {
          tab: qState.tab,
          dept: effectiveDept.value,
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

const advancesQuery = useQuery<PaginatedCashAdvances>({
  queryKey: [
    'hr-cash-advances',
    tableQuery.apiQueryParams,
    effectiveDept,
    currencyParam,
    () => appStore.activeCompanyId,
  ],
  enabled: () => viewMode.value === 'advances',
  queryFn: async () => {
    const qState = tableQuery.state.value
    const { data, error } = await api.GET('/api/v1/hr/cash-advances', {
      params: {
        query: {
          tab: qState.tab,
          dept: effectiveDept.value,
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

const leaveQuery = useQuery<PaginatedLeaveRequests>({
  queryKey: [
    'hr-leave-requests',
    tableQuery.apiQueryParams,
    effectiveDept,
    () => appStore.activeCompanyId,
  ],
  enabled: () => viewMode.value === 'leave',
  queryFn: async () => {
    const qState = tableQuery.state.value
    const { data, error } = await api.GET('/api/v1/hr/leave-requests', {
      params: {
        query: {
          tab: qState.tab,
          dept: effectiveDept.value,
          q: qState.q || undefined,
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
  queryKey: ['hr-budget-lines', () => appStore.activeCompanyId],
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

const employeesList = computed<Employee[]>(() => employeesQuery.data.value?.data ?? [])
const employeeOptions = computed<Employee[]>(() => employeeOptionsQuery.data.value?.data ?? [])
const payrollList = computed<PayrollBatch[]>(() => payrollQuery.data.value?.data ?? [])
const claimsList = computed<ExpenseClaim[]>(() => claimsQuery.data.value?.data ?? [])
const advancesList = computed<CashAdvance[]>(() => advancesQuery.data.value?.data ?? [])
const leaveList = computed<LeaveRequest[]>(() => leaveQuery.data.value?.data ?? [])
const budgetLines = computed<BudgetLine[]>(() => budgetLinesQuery.data.value?.data ?? [])

const employeesMeta = computed<PaginationMeta>(() => employeesQuery.data.value?.meta ?? emptyMeta())
const payrollMeta = computed<PaginationMeta>(() => payrollQuery.data.value?.meta ?? emptyMeta())
const claimsMeta = computed<PaginationMeta>(() => claimsQuery.data.value?.meta ?? emptyMeta())
const advancesMeta = computed<PaginationMeta>(() => advancesQuery.data.value?.meta ?? emptyMeta())
const leaveMeta = computed<PaginationMeta>(() => leaveQuery.data.value?.meta ?? emptyMeta())

function statusVariant(
  status: string,
): 'success' | 'warning' | 'destructive' | 'gold' | 'default' {
  if (status === 'ACTIVE' || status === 'APPROVED' || status === 'PAID' || status === 'SETTLED') {
    return 'success'
  }
  if (status === 'PENDING' || status === 'PARTIALLY_SETTLED') return 'warning'
  if (status === 'ON_LEAVE' || status === 'SUBMITTED') return 'gold'
  if (status === 'REJECTED' || status === 'CANCELLED' || status === 'TERMINATED' || status === 'SUSPENDED') {
    return 'destructive'
  }
  return 'default'
}

// Tabs per view
const employeeTabs = computed<ServerTableTab[]>(() => [
  { id: 'all', label: t('table.tabs.all'), countKey: 'all' },
  { id: 'ACTIVE', label: t('hr.status.active'), countKey: 'ACTIVE' },
  { id: 'ON_LEAVE', label: t('hr.status.onLeave'), countKey: 'ON_LEAVE' },
  { id: 'SUSPENDED', label: t('hr.status.suspended'), countKey: 'SUSPENDED' },
  { id: 'TERMINATED', label: t('hr.status.terminated'), countKey: 'TERMINATED' },
])

const payrollTabs = computed<ServerTableTab[]>(() => [
  { id: 'all', label: t('table.tabs.all'), countKey: 'all' },
  { id: 'DRAFT', label: t('expenses.tabs.draft'), countKey: 'DRAFT' },
  { id: 'SUBMITTED', label: t('hr.status.submitted'), countKey: 'SUBMITTED' },
  { id: 'APPROVED', label: t('expenses.tabs.approved'), countKey: 'APPROVED' },
  { id: 'PAID', label: t('expenses.tabs.paid'), countKey: 'PAID' },
])

const claimTabs = computed<ServerTableTab[]>(() => [
  { id: 'all', label: t('table.tabs.all'), countKey: 'all' },
  { id: 'PENDING', label: t('hr.status.pending'), countKey: 'PENDING' },
  { id: 'APPROVED', label: t('expenses.tabs.approved'), countKey: 'APPROVED' },
  { id: 'REJECTED', label: t('expenses.tabs.rejected'), countKey: 'REJECTED' },
  { id: 'PAID', label: t('expenses.tabs.paid'), countKey: 'PAID' },
])

const advanceTabs = computed<ServerTableTab[]>(() => [
  { id: 'all', label: t('table.tabs.all'), countKey: 'all' },
  { id: 'PENDING', label: t('hr.status.pending'), countKey: 'PENDING' },
  { id: 'APPROVED', label: t('expenses.tabs.approved'), countKey: 'APPROVED' },
  { id: 'PARTIALLY_SETTLED', label: t('hr.status.partiallySettled'), countKey: 'PARTIALLY_SETTLED' },
  { id: 'SETTLED', label: t('hr.status.settled'), countKey: 'SETTLED' },
])

const leaveTabs = computed<ServerTableTab[]>(() => [
  { id: 'all', label: t('table.tabs.all'), countKey: 'all' },
  { id: 'PENDING', label: t('hr.status.pending'), countKey: 'PENDING' },
  { id: 'APPROVED', label: t('expenses.tabs.approved'), countKey: 'APPROVED' },
  { id: 'REJECTED', label: t('expenses.tabs.rejected'), countKey: 'REJECTED' },
])

// Table Columns
const employeeColumns = computed<ColumnDef<Employee, unknown>[]>(() => [
  {
    id: 'employee_code',
    accessorKey: 'employee_code',
    header: () => t('hr.employees.fields.code'),
    cell: ({ row }) =>
      h('span', { class: 'font-mono text-xs font-semibold tabular-nums' }, row.original.employee_code),
  },
  {
    id: 'name',
    accessorKey: 'name',
    header: () => t('hr.employees.fields.name'),
    cell: ({ row }) =>
      h('div', [
        h('div', { class: 'font-medium text-[var(--jl-text)]' }, row.original.name),
        h('div', { class: 'text-[11px] text-[var(--jl-text-subtle)]' }, row.original.job_title),
      ]),
  },
  {
    id: 'department_name',
    accessorKey: 'department_name',
    enableSorting: false,
    header: () => t('nav.departments'),
    cell: ({ row }) => h('span', { class: 'text-xs' }, row.original.department_name || '—'),
  },
  {
    id: 'base_salary',
    accessorKey: 'base_salary',
    header: () => t('hr.employees.fields.baseSalary'),
    cell: ({ row }) => {
      if (row.original.salary_redacted || row.original.base_salary === null) {
        return h(UiBadge, { variant: 'default' }, () => [
          h(Lock, { class: 'h-3 w-3' }),
          t('hr.employees.redactedBadge'),
        ])
      }
      return h(
        'span',
        { class: 'font-mono text-xs font-semibold tabular-nums' },
        formatMoney(row.original.base_salary, row.original.currency_code, appStore.currencies),
      )
    },
  },
  {
    id: 'status',
    accessorKey: 'status',
    header: () => t('table.columns.status'),
    cell: ({ row }) =>
      h(UiBadge, { variant: statusVariant(row.original.status) }, () => row.original.status),
  },
])

const payrollColumns = computed<ColumnDef<PayrollBatch, unknown>[]>(() => [
  {
    id: 'batch_no',
    accessorKey: 'batch_no',
    header: () => t('hr.payroll.columns.batchNo'),
    cell: ({ row }) =>
      h('span', { class: 'font-mono text-xs font-semibold tabular-nums' }, row.original.batch_no),
  },
  {
    id: 'title',
    accessorKey: 'title',
    header: () => t('hr.payroll.columns.title'),
    cell: ({ row }) =>
      h('div', [
        h('div', { class: 'font-medium text-[var(--jl-text)]' }, row.original.title),
        h(
          'div',
          { class: 'text-[11px] font-mono text-[var(--jl-text-subtle)] tabular-nums' },
          `${row.original.period_year}-${String(row.original.period_month).padStart(2, '0')}`,
        ),
      ]),
  },
  {
    id: 'headcount',
    accessorKey: 'headcount',
    header: () => t('hr.payroll.fields.headcount'),
    cell: ({ row }) =>
      h('span', { class: 'font-mono text-xs tabular-nums' }, String(row.original.headcount)),
  },
  {
    id: 'total_net_amount',
    accessorKey: 'total_net_amount',
    header: () => t('hr.payroll.fields.netTotal'),
    cell: ({ row }) =>
      h(
        'span',
        { class: 'font-mono text-xs font-semibold tabular-nums' },
        formatMoney(row.original.total_net_amount, row.original.currency_code, appStore.currencies),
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

const claimColumns = computed<ColumnDef<ExpenseClaim, unknown>[]>(() => [
  {
    id: 'claim_no',
    accessorKey: 'claim_no',
    header: () => t('hr.claims.columns.claimNo'),
    cell: ({ row }) =>
      h('span', { class: 'font-mono text-xs font-semibold tabular-nums' }, row.original.claim_no),
  },
  {
    id: 'title',
    accessorKey: 'title',
    header: () => t('expenses.columns.title'),
    cell: ({ row }) =>
      h('div', [
        h('div', { class: 'font-medium text-[var(--jl-text)]' }, row.original.title),
        h('div', { class: 'text-[11px] text-[var(--jl-text-subtle)]' }, row.original.employee_name || '—'),
      ]),
  },
  {
    id: 'amount',
    accessorKey: 'base_amount',
    header: () => t('expenses.columns.amount'),
    cell: ({ row }) =>
      h(
        'span',
        { class: 'font-mono text-xs font-semibold tabular-nums' },
        formatMoney(row.original.amount, row.original.currency_code, appStore.currencies),
      ),
  },
  {
    id: 'claim_date',
    accessorKey: 'claim_date',
    header: () => t('hr.claims.claimDate'),
    cell: ({ row }) =>
      h('span', { class: 'text-xs tabular-nums' }, row.original.claim_date.slice(0, 10)),
  },
  {
    id: 'status',
    accessorKey: 'status',
    header: () => t('table.columns.status'),
    cell: ({ row }) =>
      h(UiBadge, { variant: statusVariant(row.original.status) }, () => row.original.status),
  },
])

const advanceColumns = computed<ColumnDef<CashAdvance, unknown>[]>(() => [
  {
    id: 'advance_no',
    accessorKey: 'advance_no',
    header: () => t('hr.advances.columns.advanceNo'),
    cell: ({ row }) =>
      h('span', { class: 'font-mono text-xs font-semibold tabular-nums' }, row.original.advance_no),
  },
  {
    id: 'title',
    accessorKey: 'title',
    header: () => t('expenses.columns.title'),
    cell: ({ row }) =>
      h('div', [
        h('div', { class: 'font-medium text-[var(--jl-text)]' }, row.original.title),
        h('div', { class: 'text-[11px] text-[var(--jl-text-subtle)]' }, row.original.employee_name || '—'),
      ]),
  },
  {
    id: 'amount',
    accessorKey: 'amount',
    header: () => t('expenses.columns.amount'),
    cell: ({ row }) =>
      h(
        'span',
        { class: 'font-mono text-xs font-semibold tabular-nums' },
        formatMoney(row.original.amount, row.original.currency_code, appStore.currencies),
      ),
  },
  {
    id: 'remaining_amount',
    accessorKey: 'remaining_amount',
    header: () => t('payments.columns.remaining'),
    cell: ({ row }) =>
      h(
        'span',
        { class: 'font-mono text-xs tabular-nums text-[var(--jl-accent)]' },
        formatMoney(row.original.remaining_amount, row.original.currency_code, appStore.currencies),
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

const leaveColumns = computed<ColumnDef<LeaveRequest, unknown>[]>(() => [
  {
    id: 'request_no',
    accessorKey: 'request_no',
    header: () => t('expenses.columns.requestNo'),
    cell: ({ row }) =>
      h('span', { class: 'font-mono text-xs font-semibold tabular-nums' }, row.original.request_no),
  },
  {
    id: 'employee_name',
    accessorKey: 'employee_name',
    enableSorting: false,
    header: () => t('hr.employees.fields.name'),
    cell: ({ row }) =>
      h('span', { class: 'font-medium' }, row.original.employee_name || '—'),
  },
  {
    id: 'leave_type',
    accessorKey: 'leave_type',
    header: () => t('hr.leave.fields.leaveType'),
    cell: ({ row }) => h(UiBadge, { variant: 'gold' }, () => row.original.leave_type),
  },
  {
    id: 'start_date',
    accessorKey: 'start_date',
    header: () => t('hr.leave.fields.dateRange'),
    cell: ({ row }) =>
      h(
        'span',
        { class: 'font-mono text-xs tabular-nums' },
        `${row.original.start_date.slice(0, 10)} → ${row.original.end_date.slice(0, 10)} (${row.original.days_count}d)`,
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

// Drawers
const empDrawerOpen = ref(false)
const selectedEmp = ref<Employee | null>(null)
function openEmployeeDrawer(row: Employee): void {
  selectedEmp.value = row
  empDrawerOpen.value = true
}

const payrollDrawerOpen = ref(false)
const selectedBatch = ref<PayrollBatch | null>(null)
function openPayrollDrawer(row: PayrollBatch): void {
  selectedBatch.value = row
  payrollDrawerOpen.value = true
}

const opDrawerOpen = ref(false)
const selectedOp = ref<HrOperationItem | null>(null)
function openOpDrawer(item: HrOperationItem): void {
  selectedOp.value = item
  opDrawerOpen.value = true
}

// Creation State
const createOpen = ref(false)
const createBusy = ref(false)
const createError = ref<string | null>(null)
const createSuccess = ref<string | null>(null)

const newEmp = ref<{
  department_id: string
  employee_code: string
  name: string
  job_title: string
  email: string
  phone: string
  hire_date: string
  base_salary: string
  currency_code: string
  bank_name: string
  bank_account_no: string
  status: NonNullable<CreateEmployeeRequest['status']>
}>({
  department_id: '',
  employee_code: '',
  name: '',
  job_title: '',
  email: '',
  phone: '',
  hire_date: new Date().toISOString().slice(0, 10),
  base_salary: '',
  currency_code: 'USD',
  bank_name: '',
  bank_account_no: '',
  status: 'ACTIVE',
})

const now = new Date()
interface DraftPayrollLine {
  employee_id: string
  employee_name: string
  employee_code: string
  base_salary: string
  allowances: string
  advance_deductions: string
  other_deductions: string
  note: string
}

const newPayroll = ref({
  period_year: now.getFullYear(),
  period_month: now.getMonth() + 1,
  department_id: '',
  title: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')} Monthly Payroll`,
  description: '',
  currency_code: 'USD',
  auto_populate: true,
})
const customPayrollLines = ref<DraftPayrollLine[]>([])

function initCustomPayrollLines(): void {
  customPayrollLines.value = employeeOptions.value.map((emp) => ({
    employee_id: emp.id,
    employee_name: emp.name,
    employee_code: emp.employee_code,
    base_salary: emp.base_salary ?? '0.00',
    allowances: '0.00',
    advance_deductions: '0.00',
    other_deductions: '0.00',
    note: '',
  }))
}

watch(
  () => newPayroll.value.auto_populate,
  (auto) => {
    if (!auto && customPayrollLines.value.length === 0) {
      initCustomPayrollLines()
    }
  },
)

const payrollBuilderTotals = computed(() => {
  const source = newPayroll.value.auto_populate
    ? employeeOptions.value.map((emp) => ({
        base_salary: emp.base_salary ?? '0',
        allowances: '0',
        advance_deductions: '0',
        other_deductions: '0',
      }))
    : customPayrollLines.value

  let base = 0
  let allowances = 0
  let deductions = 0
  for (const row of source) {
    base += parseDecimal(row.base_salary)
    allowances += parseDecimal(row.allowances)
    deductions += parseDecimal(row.advance_deductions) + parseDecimal(row.other_deductions)
  }
  return {
    headcount: source.length,
    base,
    allowances,
    deductions,
    net: Math.max(0, base + allowances - deductions),
  }
})

const newClaim = ref({
  employee_id: '',
  department_id: '',
  title: '',
  description: '',
  claim_date: now.toISOString().slice(0, 10),
  currency_code: 'USD',
  amount: '',
})

const newAdvance = ref({
  employee_id: '',
  department_id: '',
  title: '',
  reason: '',
  requested_date: now.toISOString().slice(0, 10),
  currency_code: 'USD',
  amount: '',
})

const newLeave = ref<{
  employee_id: string
  department_id: string
  leave_type: CreateLeaveRequest['leave_type']
  start_date: string
  end_date: string
  days_count: number
  reason: string
}>({
  employee_id: '',
  department_id: '',
  leave_type: 'ANNUAL',
  start_date: now.toISOString().slice(0, 10),
  end_date: now.toISOString().slice(0, 10),
  days_count: 1,
  reason: '',
})

watch(
  () => [newLeave.value.start_date, newLeave.value.end_date],
  ([s, e]) => {
    if (!s || !e) return
    const startMs = Date.parse(s)
    const endMs = Date.parse(e)
    if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs) {
      newLeave.value.days_count = Math.floor((endMs - startMs) / 86_400_000) + 1
    }
  },
)

const claimBasePreview = computed(() => {
  const rate =
    appStore.activeCurrencies.find((c) => c.code === newClaim.value.currency_code)
      ?.rate_to_base ?? '1'
  return computeBaseAmount(newClaim.value.amount, rate)
})

const advanceBasePreview = computed(() => {
  const rate =
    appStore.activeCurrencies.find((c) => c.code === newAdvance.value.currency_code)
      ?.rate_to_base ?? '1'
  return computeBaseAmount(newAdvance.value.amount, rate)
})

async function handleCreateEmployee(): Promise<void> {
  createError.value = null
  const deptId = newEmp.value.department_id || appStore.departments[0]?.id || ''
  if (!deptId || !newEmp.value.employee_code.trim() || !newEmp.value.name.trim() || !newEmp.value.job_title.trim() || !newEmp.value.base_salary.trim()) {
    createError.value = t('hr.errors.employeeRequired')
    return
  }
  createBusy.value = true
  try {
    const { error } = await api.POST('/api/v1/hr/employees', {
      body: {
        department_id: deptId,
        employee_code: newEmp.value.employee_code.trim(),
        name: newEmp.value.name.trim(),
        job_title: newEmp.value.job_title.trim(),
        email: newEmp.value.email.trim() || null,
        phone: newEmp.value.phone.trim() || null,
        hire_date: newEmp.value.hire_date || null,
        base_salary: newEmp.value.base_salary.trim(),
        currency_code: newEmp.value.currency_code,
        bank_name: newEmp.value.bank_name.trim() || null,
        bank_account_no: newEmp.value.bank_account_no.trim() || null,
        status: newEmp.value.status,
      },
    })
    if (error) {
      createError.value = extractApiError(error, t('table.error')).message
      return
    }
    createOpen.value = false
    newEmp.value.employee_code = ''
    newEmp.value.name = ''
    newEmp.value.job_title = ''
    newEmp.value.base_salary = ''
    createSuccess.value = t('hr.employees.messages.created')
    await Promise.all([employeesQuery.refetch(), employeeOptionsQuery.refetch()])
  } finally {
    createBusy.value = false
  }
}

async function handleCreatePayrollBatch(): Promise<void> {
  createError.value = null
  if (!newPayroll.value.title.trim()) {
    createError.value = t('hr.errors.payrollRequired')
    return
  }
  createBusy.value = true
  try {
    const linesPayload: CreatePayrollLineInput[] | undefined = newPayroll.value.auto_populate
      ? undefined
      : customPayrollLines.value.map((l) => ({
          employee_id: l.employee_id,
          base_salary: l.base_salary || '0.00',
          allowances: l.allowances || '0.00',
          advance_deductions: l.advance_deductions || '0.00',
          other_deductions: l.other_deductions || '0.00',
          note: l.note.trim() || null,
        }))

    const { data, error } = await api.POST('/api/v1/hr/payroll-batches', {
      body: {
        period_year: newPayroll.value.period_year,
        period_month: newPayroll.value.period_month,
        department_id: newPayroll.value.department_id || null,
        title: newPayroll.value.title.trim(),
        description: newPayroll.value.description.trim() || null,
        currency_code: newPayroll.value.currency_code,
        auto_populate: newPayroll.value.auto_populate,
        lines: linesPayload,
      },
    })
    if (error || !data) {
      createError.value = extractApiError(error, t('table.error')).message
      return
    }
    createOpen.value = false
    createSuccess.value = t('hr.payroll.messages.created')
    await payrollQuery.refetch()
    openPayrollDrawer(data.data)
  } finally {
    createBusy.value = false
  }
}

async function handleCreateClaim(): Promise<void> {
  createError.value = null
  if (!newClaim.value.employee_id || !newClaim.value.title.trim() || !newClaim.value.amount.trim()) {
    createError.value = t('hr.errors.claimRequired')
    return
  }
  createBusy.value = true
  try {
    const { data, error } = await api.POST('/api/v1/hr/expense-claims', {
      body: {
        employee_id: newClaim.value.employee_id,
        department_id: newClaim.value.department_id || undefined,
        title: newClaim.value.title.trim(),
        description: newClaim.value.description.trim() || null,
        claim_date: newClaim.value.claim_date,
        amount: newClaim.value.amount.trim(),
        currency_code: newClaim.value.currency_code,
      },
    })
    if (error || !data) {
      createError.value = extractApiError(error, t('table.error')).message
      return
    }
    createOpen.value = false
    newClaim.value.title = ''
    newClaim.value.amount = ''
    newClaim.value.description = ''
    createSuccess.value = t('hr.claims.messages.created')
    await claimsQuery.refetch()
    openOpDrawer({ kind: 'claim', data: data.data })
  } finally {
    createBusy.value = false
  }
}

async function handleCreateAdvance(): Promise<void> {
  createError.value = null
  if (!newAdvance.value.employee_id || !newAdvance.value.title.trim() || !newAdvance.value.amount.trim()) {
    createError.value = t('hr.errors.claimRequired')
    return
  }
  createBusy.value = true
  try {
    const { error } = await api.POST('/api/v1/hr/cash-advances', {
      body: {
        employee_id: newAdvance.value.employee_id,
        department_id: newAdvance.value.department_id || undefined,
        title: newAdvance.value.title.trim(),
        reason: newAdvance.value.reason.trim() || null,
        requested_date: newAdvance.value.requested_date,
        amount: newAdvance.value.amount.trim(),
        currency_code: newAdvance.value.currency_code,
      },
    })
    if (error) {
      createError.value = extractApiError(error, t('table.error')).message
      return
    }
    createOpen.value = false
    newAdvance.value.title = ''
    newAdvance.value.amount = ''
    newAdvance.value.reason = ''
    createSuccess.value = t('hr.advances.messages.created')
    await advancesQuery.refetch()
  } finally {
    createBusy.value = false
  }
}

async function handleCreateLeave(): Promise<void> {
  createError.value = null
  if (!newLeave.value.employee_id || !newLeave.value.start_date || !newLeave.value.end_date) {
    createError.value = t('hr.errors.leaveRequired')
    return
  }
  createBusy.value = true
  try {
    const { error } = await api.POST('/api/v1/hr/leave-requests', {
      body: {
        employee_id: newLeave.value.employee_id,
        department_id: newLeave.value.department_id || undefined,
        leave_type: newLeave.value.leave_type,
        start_date: newLeave.value.start_date,
        end_date: newLeave.value.end_date,
        days_count: newLeave.value.days_count,
        reason: newLeave.value.reason.trim() || null,
      },
    })
    if (error) {
      createError.value = extractApiError(error, t('table.error')).message
      return
    }
    createOpen.value = false
    newLeave.value.reason = ''
    createSuccess.value = t('hr.leave.messages.created')
    await leaveQuery.refetch()
  } finally {
    createBusy.value = false
  }
}

const createButtonLabel = computed(() => {
  if (viewMode.value === 'employees') return t('hr.employees.actions.newEmployee')
  if (viewMode.value === 'payroll') return t('hr.payroll.actions.newBatch')
  if (viewMode.value === 'claims') return t('hr.claims.actions.newClaim')
  if (viewMode.value === 'advances') return t('hr.advances.actions.newAdvance')
  return t('hr.leave.actions.newLeave')
})

const canCreateInCurrentView = computed(() => {
  if (viewMode.value === 'employees' || viewMode.value === 'payroll') {
    return appStore.canManageHr
  }
  return true
})
</script>

<template>
  <div class="space-y-6">
    <!-- Header -->
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 class="text-xl font-semibold tracking-tight text-[var(--jl-text)]">
          {{ t('workspaces.hr.title') }}
        </h1>
        <p class="mt-1 text-sm text-[var(--jl-text-muted)]">
          {{ t('workspaces.hr.subtitle') }}
        </p>
      </div>

      <UiButton
        v-if="canCreateInCurrentView"
        variant="default"
        size="md"
        @click="createOpen = !createOpen"
      >
        <Plus class="h-4 w-4" />
        {{ createButtonLabel }}
      </UiButton>
    </div>

    <!-- View Switcher -->
    <div
      class="flex flex-wrap items-center gap-1 rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] p-1 w-fit"
      role="tablist"
    >
      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer"
        :class="viewMode === 'employees' ? 'bg-[var(--jl-accent)] text-white' : 'text-[var(--jl-text-muted)] hover:text-[var(--jl-text)]'"
        @click="switchView('employees')"
      >
        <Users class="h-3.5 w-3.5" />
        {{ t('hr.tabs.employees') }}
      </button>
      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer"
        :class="viewMode === 'payroll' ? 'bg-[var(--jl-accent)] text-white' : 'text-[var(--jl-text-muted)] hover:text-[var(--jl-text)]'"
        @click="switchView('payroll')"
      >
        <Banknote class="h-3.5 w-3.5" />
        {{ t('hr.tabs.payroll') }}
      </button>
      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer"
        :class="viewMode === 'claims' ? 'bg-[var(--jl-accent)] text-white' : 'text-[var(--jl-text-muted)] hover:text-[var(--jl-text)]'"
        @click="switchView('claims')"
      >
        <Receipt class="h-3.5 w-3.5" />
        {{ t('hr.tabs.claims') }}
      </button>
      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer"
        :class="viewMode === 'advances' ? 'bg-[var(--jl-accent)] text-white' : 'text-[var(--jl-text-muted)] hover:text-[var(--jl-text)]'"
        @click="switchView('advances')"
      >
        <Wallet class="h-3.5 w-3.5" />
        {{ t('hr.tabs.advances') }}
      </button>
      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer"
        :class="viewMode === 'leave' ? 'bg-[var(--jl-accent)] text-white' : 'text-[var(--jl-text-muted)] hover:text-[var(--jl-text)]'"
        @click="switchView('leave')"
      >
        <CalendarOff class="h-3.5 w-3.5" />
        {{ t('hr.tabs.leave') }}
      </button>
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

    <!-- Creation Panels -->
    <div v-if="createOpen" class="jl-card rounded-lg p-5 space-y-4">
      <div class="flex items-center justify-between border-b border-[var(--jl-border)] pb-3">
        <h2 class="text-sm font-semibold">{{ createButtonLabel }}</h2>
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

      <!-- 1. Create Employee -->
      <form v-if="viewMode === 'employees'" class="space-y-4" @submit.prevent="handleCreateEmployee">
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('nav.departments') }}</label>
            <select v-model="newEmp.department_id" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm">
              <option value="">{{ t('common.selectDefault') }}</option>
              <option v-for="d in appStore.departments" :key="d.id" :value="d.id">{{ d.name }} ({{ d.code }})</option>
            </select>
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('hr.employees.fields.code') }}</label>
            <UiInput v-model="newEmp.employee_code" placeholder="EMP-001" class="font-mono" />
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('hr.employees.fields.name') }}</label>
            <UiInput v-model="newEmp.name" />
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('hr.employees.fields.jobTitle') }}</label>
            <UiInput v-model="newEmp.job_title" />
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('hr.employees.fields.email') }}</label>
            <UiInput v-model="newEmp.email" type="email" />
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('hr.employees.fields.phone') }}</label>
            <UiInput v-model="newEmp.phone" />
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('hr.employees.fields.hireDate') }}</label>
            <input v-model="newEmp.hire_date" type="date" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm" />
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('header.currency') }}</label>
            <select v-model="newEmp.currency_code" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm">
              <option v-for="c in appStore.activeCurrencies" :key="c.code" :value="c.code">{{ c.code }} ({{ c.symbol }})</option>
            </select>
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('hr.employees.fields.baseSalary') }}</label>
            <UiInput v-model="newEmp.base_salary" placeholder="450.00" class="font-mono tabular-nums" />
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('payees.fields.bankName') }}</label>
            <UiInput v-model="newEmp.bank_name" placeholder="ABA Bank" />
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('payees.fields.bankAccount') }}</label>
            <UiInput v-model="newEmp.bank_account_no" class="font-mono tabular-nums" />
          </div>
        </div>
        <div class="flex justify-end gap-2">
          <UiButton type="button" variant="outline" size="sm" @click="createOpen = false">{{ t('common.cancel') }}</UiButton>
          <UiButton type="submit" size="sm" :disabled="createBusy">{{ createBusy ? t('common.saving') : t('hr.employees.actions.save') }}</UiButton>
        </div>
      </form>

      <!-- 2. Monthly Payroll Batch Builder -->
      <form v-else-if="viewMode === 'payroll'" class="space-y-4" @submit.prevent="handleCreatePayrollBatch">
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-4">
          <div class="space-y-1 sm:col-span-2">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('hr.payroll.columns.title') }}</label>
            <UiInput v-model="newPayroll.title" />
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('hr.payroll.fields.year') }}</label>
            <input v-model.number="newPayroll.period_year" type="number" min="2020" max="2100" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm font-mono tabular-nums" />
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('hr.payroll.fields.month') }}</label>
            <input v-model.number="newPayroll.period_month" type="number" min="1" max="12" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm font-mono tabular-nums" />
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('nav.departments') }}</label>
            <select v-model="newPayroll.department_id" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm">
              <option value="">{{ t('departments.all') }}</option>
              <option v-for="d in appStore.departments" :key="d.id" :value="d.id">{{ d.name }} ({{ d.code }})</option>
            </select>
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('header.currency') }}</label>
            <select v-model="newPayroll.currency_code" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm">
              <option v-for="c in appStore.activeCurrencies" :key="c.code" :value="c.code">{{ c.code }} ({{ c.symbol }})</option>
            </select>
          </div>
          <div class="flex items-end pb-2 sm:col-span-2">
            <label class="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input v-model="newPayroll.auto_populate" type="checkbox" />
              <span>{{ t('hr.payroll.fields.autoPopulate') }}</span>
            </label>
          </div>
        </div>

        <!-- Custom Editable Payroll Lines -->
        <div v-if="!newPayroll.auto_populate" class="overflow-x-auto rounded-md border border-[var(--jl-border)]">
          <table class="w-full border-collapse text-left text-xs">
            <thead class="border-b border-[var(--jl-border)] bg-[var(--jl-surface-elevated)] text-[11px] font-semibold uppercase text-[var(--jl-text-muted)]">
              <tr>
                <th class="px-3 py-2">{{ t('hr.employees.fields.name') }}</th>
                <th class="px-3 py-2">{{ t('hr.employees.fields.baseSalary') }}</th>
                <th class="px-3 py-2">{{ t('hr.payroll.fields.allowances') }}</th>
                <th class="px-3 py-2">{{ t('hr.payroll.fields.advanceDeductions') }}</th>
                <th class="px-3 py-2">{{ t('hr.payroll.fields.otherDeductions') }}</th>
                <th class="px-3 py-2 text-right">{{ t('hr.payroll.fields.netTotal') }}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[var(--jl-border)]">
              <tr v-for="row in customPayrollLines" :key="row.employee_id">
                <td class="px-3 py-1.5 font-medium">
                  {{ row.employee_name }} <span class="font-mono text-[10px] text-[var(--jl-text-subtle)]">({{ row.employee_code }})</span>
                </td>
                <td class="px-2 py-1.5">
                  <input v-model="row.base_salary" type="text" class="h-7 w-24 rounded border border-[var(--jl-border)] bg-[var(--jl-card)] px-2 font-mono tabular-nums" />
                </td>
                <td class="px-2 py-1.5">
                  <input v-model="row.allowances" type="text" class="h-7 w-24 rounded border border-[var(--jl-border)] bg-[var(--jl-card)] px-2 font-mono tabular-nums" />
                </td>
                <td class="px-2 py-1.5">
                  <input v-model="row.advance_deductions" type="text" class="h-7 w-24 rounded border border-[var(--jl-border)] bg-[var(--jl-card)] px-2 font-mono tabular-nums" />
                </td>
                <td class="px-2 py-1.5">
                  <input v-model="row.other_deductions" type="text" class="h-7 w-24 rounded border border-[var(--jl-border)] bg-[var(--jl-card)] px-2 font-mono tabular-nums" />
                </td>
                <td class="px-3 py-1.5 text-right font-mono font-semibold tabular-nums">
                  {{
                    formatMoney(
                      Math.max(
                        0,
                        parseDecimal(row.base_salary) +
                          parseDecimal(row.allowances) -
                          parseDecimal(row.advance_deductions) -
                          parseDecimal(row.other_deductions),
                      ),
                      newPayroll.currency_code,
                      appStore.currencies,
                    )
                  }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Live Payroll Preview Totals -->
        <div class="grid grid-cols-2 gap-3 rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-3 sm:grid-cols-4 text-xs">
          <div>
            <div class="text-[var(--jl-text-subtle)]">{{ t('hr.payroll.fields.headcount') }}</div>
            <div class="font-mono font-semibold tabular-nums">{{ payrollBuilderTotals.headcount }}</div>
          </div>
          <div>
            <div class="text-[var(--jl-text-subtle)]">{{ t('hr.payroll.fields.allowances') }}</div>
            <div class="font-mono font-semibold tabular-nums">
              {{ formatMoney(payrollBuilderTotals.allowances, newPayroll.currency_code, appStore.currencies) }}
            </div>
          </div>
          <div>
            <div class="text-[var(--jl-text-subtle)]">{{ t('hr.payroll.fields.deductions') }}</div>
            <div class="font-mono font-semibold tabular-nums">
              {{ formatMoney(payrollBuilderTotals.deductions, newPayroll.currency_code, appStore.currencies) }}
            </div>
          </div>
          <div>
            <div class="text-[var(--jl-text-subtle)]">{{ t('hr.payroll.fields.netTotal') }}</div>
            <div class="font-mono font-semibold tabular-nums text-[var(--jl-accent)]">
              {{ formatMoney(payrollBuilderTotals.net, newPayroll.currency_code, appStore.currencies) }}
            </div>
          </div>
        </div>

        <div class="flex justify-end gap-2">
          <UiButton type="button" variant="outline" size="sm" @click="createOpen = false">{{ t('common.cancel') }}</UiButton>
          <UiButton type="submit" size="sm" :disabled="createBusy">{{ createBusy ? t('common.saving') : t('hr.payroll.actions.createBatch') }}</UiButton>
        </div>
      </form>

      <!-- 3. Expense Claim -->
      <form v-else-if="viewMode === 'claims'" class="space-y-4" @submit.prevent="handleCreateClaim">
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('hr.employees.fields.name') }}</label>
            <select v-model="newClaim.employee_id" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm">
              <option value="">—</option>
              <option v-for="e in employeeOptions" :key="e.id" :value="e.id">{{ e.name }} ({{ e.employee_code }})</option>
            </select>
          </div>
          <div class="space-y-1 sm:col-span-2">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('expenses.columns.title') }}</label>
            <UiInput v-model="newClaim.title" />
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('hr.claims.claimDate') }}</label>
            <input v-model="newClaim.claim_date" type="date" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm" />
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('header.currency') }}</label>
            <select v-model="newClaim.currency_code" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm">
              <option v-for="c in appStore.activeCurrencies" :key="c.code" :value="c.code">{{ c.code }} ({{ c.symbol }})</option>
            </select>
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('expenses.columns.amount') }}</label>
            <UiInput v-model="newClaim.amount" placeholder="0.00" class="font-mono tabular-nums" />
          </div>
        </div>
        <div class="flex items-center justify-between rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] px-3 py-2 text-xs font-mono tabular-nums">
          <span>{{ t('expenses.fields.liveFxPreview') }}</span>
          <span class="font-semibold text-[var(--jl-accent)]">
            {{ formatMoney(claimBasePreview, appStore.baseCurrencyCode, appStore.currencies) }}
          </span>
        </div>
        <div class="flex justify-end gap-2">
          <UiButton type="button" variant="outline" size="sm" @click="createOpen = false">{{ t('common.cancel') }}</UiButton>
          <UiButton type="submit" size="sm" :disabled="createBusy">{{ createBusy ? t('common.saving') : t('hr.claims.actions.newClaim') }}</UiButton>
        </div>
      </form>

      <!-- 4. Cash Advance -->
      <form v-else-if="viewMode === 'advances'" class="space-y-4" @submit.prevent="handleCreateAdvance">
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('hr.employees.fields.name') }}</label>
            <select v-model="newAdvance.employee_id" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm">
              <option value="">—</option>
              <option v-for="e in employeeOptions" :key="e.id" :value="e.id">{{ e.name }} ({{ e.employee_code }})</option>
            </select>
          </div>
          <div class="space-y-1 sm:col-span-2">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('expenses.columns.title') }}</label>
            <UiInput v-model="newAdvance.title" />
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('hr.advances.requestedDate') }}</label>
            <input v-model="newAdvance.requested_date" type="date" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm" />
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('header.currency') }}</label>
            <select v-model="newAdvance.currency_code" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm">
              <option v-for="c in appStore.activeCurrencies" :key="c.code" :value="c.code">{{ c.code }} ({{ c.symbol }})</option>
            </select>
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('expenses.columns.amount') }}</label>
            <UiInput v-model="newAdvance.amount" placeholder="0.00" class="font-mono tabular-nums" />
          </div>
        </div>
        <div class="flex items-center justify-between rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] px-3 py-2 text-xs font-mono tabular-nums">
          <span>{{ t('expenses.fields.liveFxPreview') }}</span>
          <span class="font-semibold text-[var(--jl-accent)]">
            {{ formatMoney(advanceBasePreview, appStore.baseCurrencyCode, appStore.currencies) }}
          </span>
        </div>
        <div class="flex justify-end gap-2">
          <UiButton type="button" variant="outline" size="sm" @click="createOpen = false">{{ t('common.cancel') }}</UiButton>
          <UiButton type="submit" size="sm" :disabled="createBusy">{{ createBusy ? t('common.saving') : t('hr.advances.actions.newAdvance') }}</UiButton>
        </div>
      </form>

      <!-- 5. Leave Request -->
      <form v-else class="space-y-4" @submit.prevent="handleCreateLeave">
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('hr.employees.fields.name') }}</label>
            <select v-model="newLeave.employee_id" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm">
              <option value="">—</option>
              <option v-for="e in employeeOptions" :key="e.id" :value="e.id">{{ e.name }} ({{ e.employee_code }})</option>
            </select>
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('hr.leave.fields.leaveType') }}</label>
            <select v-model="newLeave.leave_type" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm">
              <option value="ANNUAL">ANNUAL</option>
              <option value="SICK">SICK</option>
              <option value="UNPAID">UNPAID</option>
            </select>
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('hr.leave.fields.daysCount') }}</label>
            <input v-model.number="newLeave.days_count" type="number" min="0.5" step="0.5" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm font-mono tabular-nums" />
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('hr.leave.fields.startDate') }}</label>
            <input v-model="newLeave.start_date" type="date" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm" />
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('hr.leave.fields.endDate') }}</label>
            <input v-model="newLeave.end_date" type="date" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm" />
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('hr.advances.reason') }}</label>
            <UiInput v-model="newLeave.reason" />
          </div>
        </div>
        <div class="flex justify-end gap-2">
          <UiButton type="button" variant="outline" size="sm" @click="createOpen = false">{{ t('common.cancel') }}</UiButton>
          <UiButton type="submit" size="sm" :disabled="createBusy">{{ createBusy ? t('common.saving') : t('hr.leave.actions.newLeave') }}</UiButton>
        </div>
      </form>
    </div>

    <!-- Server Tables -->
    <UiServerDataTable
      v-if="viewMode === 'employees'"
      :columns="employeeColumns"
      :data="employeesList"
      :meta="employeesMeta"
      :table-query="tableQuery"
      :tabs="employeeTabs"
      :is-loading="employeesQuery.isLoading.value"
      :is-error="employeesQuery.isError.value"
      @row-click="openEmployeeDrawer"
      @retry="employeesQuery.refetch()"
    />

    <UiServerDataTable
      v-else-if="viewMode === 'payroll'"
      :columns="payrollColumns"
      :data="payrollList"
      :meta="payrollMeta"
      :table-query="tableQuery"
      :tabs="payrollTabs"
      :is-loading="payrollQuery.isLoading.value"
      :is-error="payrollQuery.isError.value"
      @row-click="openPayrollDrawer"
      @retry="payrollQuery.refetch()"
    />

    <UiServerDataTable
      v-else-if="viewMode === 'claims'"
      :columns="claimColumns"
      :data="claimsList"
      :meta="claimsMeta"
      :table-query="tableQuery"
      :tabs="claimTabs"
      :is-loading="claimsQuery.isLoading.value"
      :is-error="claimsQuery.isError.value"
      @row-click="openOpDrawer({ kind: 'claim', data: $event })"
      @retry="claimsQuery.refetch()"
    />

    <UiServerDataTable
      v-else-if="viewMode === 'advances'"
      :columns="advanceColumns"
      :data="advancesList"
      :meta="advancesMeta"
      :table-query="tableQuery"
      :tabs="advanceTabs"
      :is-loading="advancesQuery.isLoading.value"
      :is-error="advancesQuery.isError.value"
      @row-click="openOpDrawer({ kind: 'advance', data: $event })"
      @retry="advancesQuery.refetch()"
    />

    <UiServerDataTable
      v-else
      :columns="leaveColumns"
      :data="leaveList"
      :meta="leaveMeta"
      :table-query="tableQuery"
      :tabs="leaveTabs"
      :is-loading="leaveQuery.isLoading.value"
      :is-error="leaveQuery.isError.value"
      @row-click="openOpDrawer({ kind: 'leave', data: $event })"
      @retry="leaveQuery.refetch()"
    />

    <!-- Drawers -->
    <HrEmployeeDrawer
      :open="empDrawerOpen"
      :employee-id="selectedEmp?.id ?? null"
      :initial-employee="selectedEmp"
      @update:open="empDrawerOpen = $event"
      @updated="() => { employeesQuery.refetch(); employeeOptionsQuery.refetch() }"
    />

    <HrPayrollDrawer
      :open="payrollDrawerOpen"
      :batch-id="selectedBatch?.id ?? null"
      :initial-batch="selectedBatch"
      :budget-lines="budgetLines"
      @update:open="payrollDrawerOpen = $event"
      @updated="payrollQuery.refetch()"
    />

    <HrOperationsDrawer
      :open="opDrawerOpen"
      :item="selectedOp"
      :budget-lines="budgetLines"
      @update:open="opDrawerOpen = $event"
      @updated="() => { claimsQuery.refetch(); advancesQuery.refetch(); leaveQuery.refetch() }"
    />
  </div>
</template>
