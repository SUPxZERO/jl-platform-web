<script setup lang="ts">
import { computed, h, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useQuery } from '@tanstack/vue-query'
import { type ColumnDef } from '@tanstack/vue-table'
import {
  AlertTriangle,
  BellRing,
  CalendarDays,
  CheckCircle2,
  Globe,
  Laptop,
  LifeBuoy,
  Plus,
  RefreshCw,
  Send,
  ServerCog,
  X,
} from 'lucide-vue-next'
import { useAppStore } from '~/stores/app'
import { useServerTableQuery } from '~/composables/useServerTableQuery'
import {
  extractApiError,
  useApiClient,
  type BudgetLine,
  type CheckRenewalsResponse,
  type Commitment,
  type CreateDomainSslAssetRequest,
  type CreateHardwareAssetRequest,
  type CreateItTicketRequest,
  type CreateSaasSubscriptionRequest,
  type DomainSslAsset,
  type Employee,
  type HardwareAsset,
  type InAppNotification,
  type ItTicketRequest,
  type PaginatedBudgetLines,
  type PaginatedCommitments,
  type PaginatedDomainSslAssets,
  type PaginatedEmployees,
  type PaginatedHardwareAssets,
  type PaginatedInAppNotifications,
  type PaginatedItTicketRequests,
  type PaginatedSaasSubscriptions,
  type PaginationMeta,
  type SaasSubscription,
} from '~/composables/useApiClient'
import { formatMoney } from '~/composables/useCurrencyFormat'
import { evaluateRenewalSeverity } from '~/composables/useRenewalSeverity'
import type { ServerTableTab } from '~/components/ui/ServerDataTable.vue'
import UiBadge from '~/components/ui/Badge.vue'

type ItViewMode = 'subscriptions' | 'domains' | 'hardware' | 'tickets' | 'alerts'

const VALID_VIEWS = new Set<ItViewMode>([
  'subscriptions',
  'domains',
  'hardware',
  'tickets',
  'alerts',
])

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const appStore = useAppStore()
const api = useApiClient()

const viewMode = ref<ItViewMode>(
  typeof route.query.view === 'string' && VALID_VIEWS.has(route.query.view as ItViewMode)
    ? (route.query.view as ItViewMode)
    : 'subscriptions',
)

watch(
  () => route.query.view,
  (val) => {
    if (typeof val === 'string' && VALID_VIEWS.has(val as ItViewMode)) {
      viewMode.value = val as ItViewMode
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

function switchView(nextView: ItViewMode): void {
  viewMode.value = nextView
  createOpen.value = false
  drawerOpen.value = false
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
const subscriptionsQuery = useQuery<PaginatedSaasSubscriptions>({
  queryKey: ['it-subscriptions', tableQuery.apiQueryParams, effectiveDept, currencyParam, () => appStore.activeCompanyId],
  enabled: () => viewMode.value === 'subscriptions',
  queryFn: async () => {
    const qState = tableQuery.state.value
    const { data, error } = await api.GET('/api/v1/it/subscriptions', {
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
    if (error || !data) throw new Error(extractApiError(error, t('table.error')).message)
    return data
  },
})

const domainsQuery = useQuery<PaginatedDomainSslAssets>({
  queryKey: ['it-domains', tableQuery.apiQueryParams, effectiveDept, currencyParam, () => appStore.activeCompanyId],
  enabled: () => viewMode.value === 'domains',
  queryFn: async () => {
    const qState = tableQuery.state.value
    const { data, error } = await api.GET('/api/v1/it/domains', {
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
    if (error || !data) throw new Error(extractApiError(error, t('table.error')).message)
    return data
  },
})

const hardwareQuery = useQuery<PaginatedHardwareAssets>({
  queryKey: ['it-hardware', tableQuery.apiQueryParams, effectiveDept, () => appStore.activeCompanyId],
  enabled: () => viewMode.value === 'hardware',
  queryFn: async () => {
    const qState = tableQuery.state.value
    const { data, error } = await api.GET('/api/v1/it/hardware', {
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
    if (error || !data) throw new Error(extractApiError(error, t('table.error')).message)
    return data
  },
})

const ticketsQuery = useQuery<PaginatedItTicketRequests>({
  queryKey: ['it-tickets', tableQuery.apiQueryParams, effectiveDept, () => appStore.activeCompanyId],
  enabled: () => viewMode.value === 'tickets',
  queryFn: async () => {
    const qState = tableQuery.state.value
    const { data, error } = await api.GET('/api/v1/it/tickets', {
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
    if (error || !data) throw new Error(extractApiError(error, t('table.error')).message)
    return data
  },
})

const alertsQuery = useQuery<PaginatedInAppNotifications>({
  queryKey: ['it-alerts', tableQuery.apiQueryParams, () => appStore.activeCompanyId],
  enabled: () => viewMode.value === 'alerts',
  queryFn: async () => {
    const qState = tableQuery.state.value
    const { data, error } = await api.GET('/api/v1/it/alerts', {
      params: {
        query: {
          tab: qState.tab,
          q: qState.q || undefined,
          page: qState.page,
          pageSize: qState.pageSize,
          sortBy: qState.sortBy,
          sortDir: qState.sortDir,
        },
      },
    })
    if (error || !data) throw new Error(extractApiError(error, t('table.error')).message)
    return data
  },
})

// Supporting lookups for Hardware (HR Employees + PO Commitments) & Tickets (Budget Lines)
const employeesQuery = useQuery<PaginatedEmployees>({
  queryKey: ['it-employees-lookup', () => appStore.activeCompanyId],
  queryFn: async () => {
    const { data, error } = await api.GET('/api/v1/hr/employees', {
      params: { query: { pageSize: 100, tab: 'ACTIVE' } },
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

const commitmentsQuery = useQuery<PaginatedCommitments>({
  queryKey: ['it-commitments-lookup', () => appStore.activeCompanyId],
  queryFn: async () => {
    const { data, error } = await api.GET('/api/v1/commitments', {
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

const budgetLinesQuery = useQuery<PaginatedBudgetLines>({
  queryKey: ['it-budget-lines-lookup', () => appStore.activeCompanyId],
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

const employees = computed<Employee[]>(() => employeesQuery.data.value?.data ?? [])
const commitments = computed<Commitment[]>(() => commitmentsQuery.data.value?.data ?? [])
const budgetLines = computed<BudgetLine[]>(() => budgetLinesQuery.data.value?.data ?? [])

// Manual renewal check trigger
const checkBusy = ref(false)
const checkSummary = ref<CheckRenewalsResponse['data'] | null>(null)
const actionError = ref<string | null>(null)
const actionSuccess = ref<string | null>(null)

async function handleCheckRenewals(): Promise<void> {
  checkBusy.value = true
  actionError.value = null
  try {
    const { data, error } = await api.POST('/api/v1/it/alerts/check-renewals', {
      body: {},
    })
    if (error || !data) {
      actionError.value = extractApiError(error, t('table.error')).message
      return
    }
    checkSummary.value = data.data
    if (viewMode.value === 'alerts') {
      await alertsQuery.refetch()
    }
  } finally {
    checkBusy.value = false
  }
}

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

function renderSeverityBadge(iso: string | null | undefined) {
  const res = evaluateRenewalSeverity(iso)
  if (!res) return h('span', { class: 'text-xs text-[var(--jl-text-subtle)]' }, '—')
  const label =
    res.severity === 'EXPIRED'
      ? t('it.severity.expired')
      : `${res.daysRemaining}d · ${t(`it.severity.${res.severity.toLowerCase()}`)}`
  return h(UiBadge, { variant: res.badgeVariant }, () => label)
}

function statusBadgeVariant(status: string): 'success' | 'warning' | 'destructive' | 'gold' | 'default' {
  if (status === 'ACTIVE' || status === 'ASSIGNED' || status === 'RESOLVED' || status === 'CLOSED') {
    return 'success'
  }
  if (status === 'EXPIRING_SOON' || status === 'PENDING_FINANCE' || status === 'MAINTENANCE' || status === 'IN_PROGRESS') {
    return 'warning'
  }
  if (status === 'EXPIRED' || status === 'LOST' || status === 'CANCELLED') {
    return 'destructive'
  }
  if (status === 'PAUSED' || status === 'IN_STOCK') {
    return 'gold'
  }
  return 'default'
}

function priorityBadgeVariant(priority: string): 'destructive' | 'warning' | 'gold' | 'default' {
  if (priority === 'URGENT') return 'destructive'
  if (priority === 'HIGH') return 'warning'
  if (priority === 'MEDIUM') return 'gold'
  return 'default'
}

// Tabs per view
const activeTabs = computed<ServerTableTab[]>(() => {
  if (viewMode.value === 'subscriptions') {
    return [
      { id: 'all', label: t('table.tabs.all'), countKey: 'all' },
      { id: 'ACTIVE', label: t('table.columns.active'), countKey: 'ACTIVE' },
      { id: 'PAUSED', label: t('it.status.paused'), countKey: 'PAUSED' },
      { id: 'EXPIRED', label: t('it.status.expired'), countKey: 'EXPIRED' },
      { id: 'CANCELLED', label: t('it.status.cancelled'), countKey: 'CANCELLED' },
    ]
  }
  if (viewMode.value === 'domains') {
    return [
      { id: 'all', label: t('table.tabs.all'), countKey: 'all' },
      { id: 'ACTIVE', label: t('table.columns.active'), countKey: 'ACTIVE' },
      { id: 'EXPIRING_SOON', label: t('it.status.expiringSoon'), countKey: 'EXPIRING_SOON' },
      { id: 'EXPIRED', label: t('it.status.expired'), countKey: 'EXPIRED' },
    ]
  }
  if (viewMode.value === 'hardware') {
    return [
      { id: 'all', label: t('table.tabs.all'), countKey: 'all' },
      { id: 'IN_STOCK', label: t('it.status.inStock'), countKey: 'IN_STOCK' },
      { id: 'ASSIGNED', label: t('it.status.assigned'), countKey: 'ASSIGNED' },
      { id: 'MAINTENANCE', label: t('it.status.maintenance'), countKey: 'MAINTENANCE' },
      { id: 'RETIRED', label: t('it.status.retired'), countKey: 'RETIRED' },
    ]
  }
  if (viewMode.value === 'tickets') {
    return [
      { id: 'all', label: t('table.tabs.all'), countKey: 'all' },
      { id: 'OPEN', label: t('it.status.open'), countKey: 'OPEN' },
      { id: 'IN_PROGRESS', label: t('it.status.inProgress'), countKey: 'IN_PROGRESS' },
      { id: 'PENDING_FINANCE', label: t('it.status.pendingFinance'), countKey: 'PENDING_FINANCE' },
      { id: 'RESOLVED', label: t('it.status.resolved'), countKey: 'RESOLVED' },
    ]
  }
  return [
    { id: 'all', label: t('table.tabs.all'), countKey: 'all' },
    { id: 'UNREAD', label: t('it.alerts.unread'), countKey: 'UNREAD' },
    { id: 'READ', label: t('it.alerts.read'), countKey: 'READ' },
  ]
})

// Columns per view
const subColumns = computed<ColumnDef<SaasSubscription, unknown>[]>(() => [
  {
    id: 'name',
    accessorKey: 'name',
    header: () => t('it.subscriptions.name'),
    cell: ({ row }) =>
      h('div', { class: 'space-y-0.5' }, [
        h('div', { class: 'font-medium text-[var(--jl-text)]' }, row.original.name),
        h('div', { class: 'text-xs text-[var(--jl-text-subtle)]' }, row.original.vendor),
      ]),
  },
  {
    id: 'billing_cycle',
    accessorKey: 'billing_cycle',
    header: () => t('it.subscriptions.billingCycle'),
    cell: ({ row }) => h(UiBadge, { variant: 'default' }, () => row.original.billing_cycle),
  },
  {
    id: 'seat_count',
    accessorKey: 'seat_count',
    header: () => t('it.subscriptions.seats'),
    cell: ({ row }) =>
      h('span', { class: 'block text-right font-mono text-xs tabular-nums' }, String(row.original.seat_count)),
  },
  {
    id: 'cost',
    accessorKey: 'base_cost',
    header: () => t('expenses.columns.amount'),
    cell: ({ row }) =>
      h('div', { class: 'text-right font-mono text-xs tabular-nums' }, [
        h('div', { class: 'font-semibold text-[var(--jl-text)]' }, formatMoney(row.original.cost, row.original.currency_code, appStore.currencies)),
        h('div', { class: 'text-[10px] text-[var(--jl-text-subtle)]' }, formatMoney(row.original.base_cost, row.original.base_currency_code, appStore.currencies)),
      ]),
  },
  {
    id: 'renewal_date',
    accessorKey: 'renewal_date',
    header: () => t('it.subscriptions.renewalDate'),
    cell: ({ row }) =>
      h('div', { class: 'flex items-center gap-2' }, [
        h('span', { class: 'font-mono text-xs tabular-nums' }, row.original.renewal_date.slice(0, 10)),
        renderSeverityBadge(row.original.renewal_date),
      ]),
  },
  {
    id: 'status',
    accessorKey: 'status',
    header: () => t('table.columns.status'),
    cell: ({ row }) => h(UiBadge, { variant: statusBadgeVariant(row.original.status) }, () => row.original.status),
  },
])

const domainColumns = computed<ColumnDef<DomainSslAsset, unknown>[]>(() => [
  {
    id: 'domain_name',
    accessorKey: 'domain_name',
    header: () => t('it.domains.domainName'),
    cell: ({ row }) =>
      h('div', { class: 'space-y-0.5' }, [
        h('div', { class: 'font-mono text-xs font-semibold text-[var(--jl-text)]' }, row.original.domain_name),
        h('div', { class: 'text-xs text-[var(--jl-text-subtle)]' }, row.original.registrar),
      ]),
  },
  {
    id: 'domain_expiry_date',
    accessorKey: 'domain_expiry_date',
    header: () => t('it.domains.domainExpiry'),
    cell: ({ row }) =>
      h('div', { class: 'flex items-center gap-2' }, [
        h('span', { class: 'font-mono text-xs tabular-nums' }, row.original.domain_expiry_date.slice(0, 10)),
        renderSeverityBadge(row.original.domain_expiry_date),
      ]),
  },
  {
    id: 'ssl_expiry_date',
    accessorKey: 'ssl_expiry_date',
    header: () => t('it.domains.sslExpiry'),
    cell: ({ row }) =>
      row.original.ssl_expiry_date
        ? h('div', { class: 'flex items-center gap-2' }, [
            h('span', { class: 'font-mono text-xs tabular-nums' }, row.original.ssl_expiry_date.slice(0, 10)),
            renderSeverityBadge(row.original.ssl_expiry_date),
          ])
        : h('span', { class: 'text-xs text-[var(--jl-text-subtle)]' }, '—'),
  },
  {
    id: 'cost',
    accessorKey: 'base_cost',
    header: () => t('expenses.columns.amount'),
    cell: ({ row }) =>
      h('span', { class: 'block text-right font-mono text-xs font-semibold tabular-nums' }, formatMoney(row.original.cost, row.original.currency_code, appStore.currencies)),
  },
  {
    id: 'status',
    accessorKey: 'status',
    header: () => t('table.columns.status'),
    cell: ({ row }) => h(UiBadge, { variant: statusBadgeVariant(row.original.status) }, () => row.original.status),
  },
])

const hardwareColumns = computed<ColumnDef<HardwareAsset, unknown>[]>(() => [
  {
    id: 'asset_tag',
    accessorKey: 'asset_tag',
    header: () => t('it.hardware.assetTag'),
    cell: ({ row }) => h('span', { class: 'font-mono text-xs font-semibold tabular-nums' }, row.original.asset_tag),
  },
  {
    id: 'model_name',
    accessorKey: 'model_name',
    header: () => t('it.hardware.device'),
    cell: ({ row }) =>
      h('div', { class: 'space-y-0.5' }, [
        h('div', { class: 'font-medium text-[var(--jl-text)]' }, row.original.model_name),
        h('div', { class: 'text-xs text-[var(--jl-text-subtle)]' }, `${row.original.category}${row.original.serial_number ? ` · SN: ${row.original.serial_number}` : ''}`),
      ]),
  },
  {
    id: 'assigned_employee_name',
    accessorKey: 'assigned_employee_name',
    header: () => t('it.hardware.assignedTo'),
    cell: ({ row }) =>
      h('span', { class: 'text-xs text-[var(--jl-text)]' }, row.original.assigned_employee_name || '—'),
  },
  {
    id: 'warranty_expiry',
    accessorKey: 'warranty_expiry',
    header: () => t('it.hardware.warrantyExpiry'),
    cell: ({ row }) =>
      row.original.warranty_expiry
        ? h('div', { class: 'flex items-center gap-2' }, [
            h('span', { class: 'font-mono text-xs tabular-nums' }, row.original.warranty_expiry.slice(0, 10)),
            renderSeverityBadge(row.original.warranty_expiry),
          ])
        : h('span', { class: 'text-xs text-[var(--jl-text-subtle)]' }, '—'),
  },
  {
    id: 'status',
    accessorKey: 'status',
    header: () => t('table.columns.status'),
    cell: ({ row }) => h(UiBadge, { variant: statusBadgeVariant(row.original.status) }, () => row.original.status),
  },
])

const ticketColumns = computed<ColumnDef<ItTicketRequest, unknown>[]>(() => [
  {
    id: 'ticket_no',
    accessorKey: 'ticket_no',
    header: () => t('it.tickets.ticketNo'),
    cell: ({ row }) => h('span', { class: 'font-mono text-xs font-semibold tabular-nums' }, row.original.ticket_no),
  },
  {
    id: 'title',
    accessorKey: 'title',
    header: () => t('expenses.columns.title'),
    cell: ({ row }) => h('span', { class: 'font-medium text-[var(--jl-text)]' }, row.original.title),
  },
  {
    id: 'request_kind',
    accessorKey: 'request_kind',
    header: () => t('it.tickets.kind'),
    cell: ({ row }) =>
      h(UiBadge, { variant: row.original.request_kind === 'PURCHASE' ? 'accent' : 'default' }, () => row.original.request_kind),
  },
  {
    id: 'priority',
    accessorKey: 'priority',
    header: () => t('it.tickets.priority'),
    cell: ({ row }) => h(UiBadge, { variant: priorityBadgeVariant(row.original.priority) }, () => row.original.priority),
  },
  {
    id: 'estimated_cost',
    accessorKey: 'estimated_cost',
    header: () => t('it.tickets.estimatedCost'),
    cell: ({ row }) =>
      h(
        'span',
        { class: 'block text-right font-mono text-xs tabular-nums' },
        row.original.estimated_cost
          ? formatMoney(row.original.estimated_cost, row.original.currency_code, appStore.currencies)
          : '—',
      ),
  },
  {
    id: 'status',
    accessorKey: 'status',
    header: () => t('table.columns.status'),
    cell: ({ row }) => h(UiBadge, { variant: statusBadgeVariant(row.original.status) }, () => row.original.status),
  },
])

const alertColumns = computed<ColumnDef<InAppNotification, unknown>[]>(() => [
  {
    id: 'title',
    accessorKey: 'title',
    header: () => t('it.alerts.alertTitle'),
    cell: ({ row }) =>
      h('div', { class: 'space-y-0.5' }, [
        h('div', { class: 'font-medium text-[var(--jl-text)]' }, row.original.title),
        h('div', { class: 'text-xs text-[var(--jl-text-subtle)] max-w-md truncate' }, row.original.message),
      ]),
  },
  {
    id: 'severity',
    accessorKey: 'severity',
    header: () => t('it.alerts.severity'),
    cell: ({ row }) =>
      h(
        UiBadge,
        { variant: row.original.severity === 'CRITICAL' ? 'destructive' : row.original.severity === 'WARNING' ? 'warning' : 'gold' },
        () => row.original.severity,
      ),
  },
  {
    id: 'alert_threshold_days',
    accessorKey: 'alert_threshold_days',
    header: () => t('it.alerts.threshold'),
    cell: ({ row }) =>
      h(
        'span',
        { class: 'font-mono text-xs tabular-nums' },
        row.original.alert_threshold_days !== null ? `${row.original.alert_threshold_days}d` : '—',
      ),
  },
  {
    id: 'is_read',
    accessorKey: 'is_read',
    header: () => t('table.columns.status'),
    cell: ({ row }) =>
      h(UiBadge, { variant: row.original.is_read ? 'default' : 'accent' }, () =>
        row.original.is_read ? t('it.alerts.read') : t('it.alerts.unread'),
      ),
  },
  {
    id: 'created_at',
    accessorKey: 'created_at',
    header: () => t('table.columns.updatedAt'),
    cell: ({ row }) => h('span', { class: 'text-xs text-[var(--jl-text-subtle)] tabular-nums' }, row.original.created_at.slice(0, 10)),
  },
])

// Create Form State
const createOpen = ref(false)
const createSubmitting = ref(false)
const createError = ref<string | null>(null)

const newSub = ref({
  department_id: '',
  name: '',
  vendor: '',
  billing_cycle: 'MONTHLY' as CreateSaasSubscriptionRequest['billing_cycle'],
  seat_count: '1',
  cost: '',
  currency_code: 'USD',
  renewal_date: new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10),
  auto_renew: true,
  notes: '',
  custom_fields: {} as Record<string, unknown>,
})

const newDomain = ref({
  department_id: '',
  domain_name: '',
  registrar: '',
  domain_expiry_date: new Date(Date.now() + 25 * 86_400_000).toISOString().slice(0, 10),
  ssl_expiry_date: new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10),
  auto_renew: true,
  cost: '25.00',
  currency_code: 'USD',
  notes: '',
  custom_fields: {} as Record<string, unknown>,
})

const newHardware = ref({
  department_id: '',
  asset_tag: '',
  category: 'Laptop',
  model_name: '',
  serial_number: '',
  warranty_expiry: '',
  purchase_cost: '',
  currency_code: 'USD',
  purchase_commitment_id: '',
  assigned_employee_id: '',
  status: 'IN_STOCK' as NonNullable<CreateHardwareAssetRequest['status']>,
  notes: '',
  custom_fields: {} as Record<string, unknown>,
})

const newTicket = ref({
  department_id: '',
  title: '',
  description: '',
  request_kind: 'PURCHASE' as CreateItTicketRequest['request_kind'],
  priority: 'MEDIUM' as NonNullable<CreateItTicketRequest['priority']>,
  estimated_cost: '',
  currency_code: 'USD',
  budget_line_id: '',
  route_to_finance: false,
  custom_fields: {} as Record<string, unknown>,
})

async function handleCreateSubmit(): Promise<void> {
  createError.value = null
  actionSuccess.value = null
  createSubmitting.value = true
  try {
    if (viewMode.value === 'subscriptions') {
      if (!newSub.value.name.trim() || !newSub.value.vendor.trim() || !newSub.value.cost.trim()) {
        createError.value = t('it.errors.subRequired')
        return
      }
      const { error } = await api.POST('/api/v1/it/subscriptions', {
        body: {
          department_id: newSub.value.department_id || null,
          name: newSub.value.name.trim(),
          vendor: newSub.value.vendor.trim(),
          billing_cycle: newSub.value.billing_cycle,
          seat_count: Math.max(1, Number.parseInt(newSub.value.seat_count, 10) || 1),
          cost: newSub.value.cost.trim(),
          currency_code: newSub.value.currency_code,
          renewal_date: new Date(`${newSub.value.renewal_date}T00:00:00Z`).toISOString(),
          auto_renew: newSub.value.auto_renew,
          status: 'ACTIVE',
          notes: newSub.value.notes.trim() || null,
          custom_fields: newSub.value.custom_fields,
        },
      })
      if (error) {
        createError.value = extractApiError(error, t('table.error')).message
        return
      }
      newSub.value.name = ''
      newSub.value.vendor = ''
      newSub.value.cost = ''
      newSub.value.custom_fields = {}
      createOpen.value = false
      actionSuccess.value = t('it.messages.created')
      await subscriptionsQuery.refetch()
    } else if (viewMode.value === 'domains') {
      if (!newDomain.value.domain_name.trim() || !newDomain.value.registrar.trim()) {
        createError.value = t('it.errors.domainRequired')
        return
      }
      const { error } = await api.POST('/api/v1/it/domains', {
        body: {
          department_id: newDomain.value.department_id || null,
          domain_name: newDomain.value.domain_name.trim(),
          registrar: newDomain.value.registrar.trim(),
          domain_expiry_date: new Date(`${newDomain.value.domain_expiry_date}T00:00:00Z`).toISOString(),
          ssl_expiry_date: newDomain.value.ssl_expiry_date
            ? new Date(`${newDomain.value.ssl_expiry_date}T00:00:00Z`).toISOString()
            : null,
          auto_renew: newDomain.value.auto_renew,
          cost: newDomain.value.cost.trim() || '0.00',
          currency_code: newDomain.value.currency_code,
          status: 'ACTIVE',
          notes: newDomain.value.notes.trim() || null,
          custom_fields: newDomain.value.custom_fields,
        },
      })
      if (error) {
        createError.value = extractApiError(error, t('table.error')).message
        return
      }
      newDomain.value.domain_name = ''
      newDomain.value.registrar = ''
      newDomain.value.custom_fields = {}
      createOpen.value = false
      actionSuccess.value = t('it.messages.created')
      await domainsQuery.refetch()
    } else if (viewMode.value === 'hardware') {
      if (!newHardware.value.asset_tag.trim() || !newHardware.value.model_name.trim()) {
        createError.value = t('it.errors.hardwareRequired')
        return
      }
      const { error } = await api.POST('/api/v1/it/hardware', {
        body: {
          department_id: newHardware.value.department_id || null,
          asset_tag: newHardware.value.asset_tag.trim(),
          category: newHardware.value.category.trim() || 'Hardware',
          model_name: newHardware.value.model_name.trim(),
          serial_number: newHardware.value.serial_number.trim() || null,
          warranty_expiry: newHardware.value.warranty_expiry
            ? new Date(`${newHardware.value.warranty_expiry}T00:00:00Z`).toISOString()
            : null,
          purchase_cost: newHardware.value.purchase_cost.trim() || null,
          currency_code: newHardware.value.currency_code,
          purchase_commitment_id: newHardware.value.purchase_commitment_id || null,
          assigned_employee_id: newHardware.value.assigned_employee_id || null,
          status: newHardware.value.assigned_employee_id ? 'ASSIGNED' : newHardware.value.status,
          notes: newHardware.value.notes.trim() || null,
          custom_fields: newHardware.value.custom_fields,
        },
      })
      if (error) {
        createError.value = extractApiError(error, t('table.error')).message
        return
      }
      newHardware.value.asset_tag = ''
      newHardware.value.model_name = ''
      newHardware.value.serial_number = ''
      newHardware.value.custom_fields = {}
      createOpen.value = false
      actionSuccess.value = t('it.messages.created')
      await hardwareQuery.refetch()
    } else if (viewMode.value === 'tickets') {
      if (!newTicket.value.title.trim()) {
        createError.value = t('it.errors.ticketRequired')
        return
      }
      const { error } = await api.POST('/api/v1/it/tickets', {
        body: {
          department_id: newTicket.value.department_id || null,
          title: newTicket.value.title.trim(),
          description: newTicket.value.description.trim() || null,
          request_kind: newTicket.value.request_kind,
          priority: newTicket.value.priority,
          estimated_cost: newTicket.value.estimated_cost.trim() || null,
          currency_code: newTicket.value.currency_code,
          budget_line_id: newTicket.value.budget_line_id || null,
          route_to_finance: newTicket.value.route_to_finance,
          custom_fields: newTicket.value.custom_fields,
        },
      })
      if (error) {
        createError.value = extractApiError(error, t('table.error')).message
        return
      }
      newTicket.value.title = ''
      newTicket.value.description = ''
      newTicket.value.estimated_cost = ''
      newTicket.value.custom_fields = {}
      createOpen.value = false
      actionSuccess.value = t('it.messages.created')
      await ticketsQuery.refetch()
    }
  } finally {
    createSubmitting.value = false
  }
}

// Slide-over inspection & edit drawer
const drawerOpen = ref(false)
const drawerBusy = ref(false)
const drawerError = ref<string | null>(null)
const selectedSub = ref<SaasSubscription | null>(null)
const selectedDomain = ref<DomainSslAsset | null>(null)
const selectedHardware = ref<HardwareAsset | null>(null)
const selectedTicket = ref<ItTicketRequest | null>(null)
const selectedAlert = ref<InAppNotification | null>(null)

const hwEdit = ref({
  assigned_employee_id: '',
  purchase_commitment_id: '',
  status: 'IN_STOCK' as NonNullable<UpdateHardwareAssetRequest['status']>,
  notes: '',
  custom_fields: {} as Record<string, unknown>,
})

const subEdit = ref({
  status: 'ACTIVE' as NonNullable<UpdateSaasSubscriptionRequest['status']>,
  seat_count: '1',
  cost: '',
  renewal_date: '',
  auto_renew: true,
  custom_fields: {} as Record<string, unknown>,
})

const domainEdit = ref({
  status: 'ACTIVE' as NonNullable<UpdateDomainSslAssetRequest['status']>,
  domain_expiry_date: '',
  ssl_expiry_date: '',
  auto_renew: true,
  custom_fields: {} as Record<string, unknown>,
})

const ticketEdit = ref({
  status: 'OPEN' as NonNullable<UpdateItTicketRequest['status']>,
  priority: 'MEDIUM' as NonNullable<UpdateItTicketRequest['priority']>,
  estimated_cost: '',
  budget_line_id: '',
  department_id: '',
  custom_fields: {} as Record<string, unknown>,
})

function clearSelected(): void {
  selectedSub.value = null
  selectedDomain.value = null
  selectedHardware.value = null
  selectedTicket.value = null
  selectedAlert.value = null
  drawerError.value = null
}

function openSubDrawer(row: SaasSubscription): void {
  clearSelected()
  selectedSub.value = row
  subEdit.value = {
    status: row.status,
    seat_count: String(row.seat_count),
    cost: row.cost,
    renewal_date: row.renewal_date.slice(0, 10),
    auto_renew: row.auto_renew,
    custom_fields: (row.custom_fields as Record<string, unknown>) ?? {},
  }
  drawerOpen.value = true
}

function openDomainDrawer(row: DomainSslAsset): void {
  clearSelected()
  selectedDomain.value = row
  domainEdit.value = {
    status: row.status,
    domain_expiry_date: row.domain_expiry_date.slice(0, 10),
    ssl_expiry_date: row.ssl_expiry_date ? row.ssl_expiry_date.slice(0, 10) : '',
    auto_renew: row.auto_renew,
    custom_fields: (row.custom_fields as Record<string, unknown>) ?? {},
  }
  drawerOpen.value = true
}

function openHardwareDrawer(row: HardwareAsset): void {
  clearSelected()
  selectedHardware.value = row
  hwEdit.value = {
    assigned_employee_id: row.assigned_employee_id ?? '',
    purchase_commitment_id: row.purchase_commitment_id ?? '',
    status: row.status,
    notes: row.notes ?? '',
    custom_fields: (row.custom_fields as Record<string, unknown>) ?? {},
  }
  drawerOpen.value = true
}

function openTicketDrawer(row: ItTicketRequest): void {
  clearSelected()
  selectedTicket.value = row
  ticketEdit.value = {
    status: row.status,
    priority: row.priority,
    estimated_cost: row.estimated_cost ?? '',
    budget_line_id: row.budget_line_id ?? '',
    department_id: row.department_id ?? appStore.departments[0]?.id ?? '',
    custom_fields: (row.custom_fields as Record<string, unknown>) ?? {},
  }
  drawerOpen.value = true
}

async function openAlertDrawer(row: InAppNotification): Promise<void> {
  clearSelected()
  selectedAlert.value = row
  drawerOpen.value = true
  if (!row.is_read) {
    await api.POST('/api/v1/it/alerts/{id}/read', {
      params: { path: { id: row.id } },
    })
    await alertsQuery.refetch()
  }
}

async function saveDrawerChanges(): Promise<void> {
  drawerBusy.value = true
  drawerError.value = null
  try {
    if (selectedSub.value) {
      const { data, error } = await api.PATCH('/api/v1/it/subscriptions/{id}', {
        params: { path: { id: selectedSub.value.id } },
        body: {
          status: subEdit.value.status,
          seat_count: Math.max(1, Number.parseInt(subEdit.value.seat_count, 10) || 1),
          cost: subEdit.value.cost.trim(),
          renewal_date: new Date(`${subEdit.value.renewal_date}T00:00:00Z`).toISOString(),
          auto_renew: subEdit.value.auto_renew,
          custom_fields: subEdit.value.custom_fields,
        },
      })
      if (error || !data) {
        drawerError.value = extractApiError(error, t('table.error')).message
        return
      }
      selectedSub.value = data.data
      actionSuccess.value = t('it.messages.updated')
      await subscriptionsQuery.refetch()
    } else if (selectedDomain.value) {
      const { data, error } = await api.PATCH('/api/v1/it/domains/{id}', {
        params: { path: { id: selectedDomain.value.id } },
        body: {
          status: domainEdit.value.status,
          domain_expiry_date: new Date(`${domainEdit.value.domain_expiry_date}T00:00:00Z`).toISOString(),
          ssl_expiry_date: domainEdit.value.ssl_expiry_date
            ? new Date(`${domainEdit.value.ssl_expiry_date}T00:00:00Z`).toISOString()
            : null,
          auto_renew: domainEdit.value.auto_renew,
          custom_fields: domainEdit.value.custom_fields,
        },
      })
      if (error || !data) {
        drawerError.value = extractApiError(error, t('table.error')).message
        return
      }
      selectedDomain.value = data.data
      actionSuccess.value = t('it.messages.updated')
      await domainsQuery.refetch()
    } else if (selectedHardware.value) {
      const { data, error } = await api.PATCH('/api/v1/it/hardware/{id}', {
        params: { path: { id: selectedHardware.value.id } },
        body: {
          assigned_employee_id: hwEdit.value.assigned_employee_id || null,
          purchase_commitment_id: hwEdit.value.purchase_commitment_id || null,
          status: hwEdit.value.status,
          notes: hwEdit.value.notes.trim() || null,
          custom_fields: hwEdit.value.custom_fields,
        },
      })
      if (error || !data) {
        drawerError.value = extractApiError(error, t('table.error')).message
        return
      }
      selectedHardware.value = data.data
      actionSuccess.value = t('it.messages.updated')
      await hardwareQuery.refetch()
    } else if (selectedTicket.value) {
      const { data, error } = await api.PATCH('/api/v1/it/tickets/{id}', {
        params: { path: { id: selectedTicket.value.id } },
        body: {
          status: ticketEdit.value.status,
          priority: ticketEdit.value.priority,
          estimated_cost: ticketEdit.value.estimated_cost.trim() || null,
          budget_line_id: ticketEdit.value.budget_line_id || null,
          custom_fields: ticketEdit.value.custom_fields,
        },
      })
      if (error || !data) {
        drawerError.value = extractApiError(error, t('table.error')).message
        return
      }
      selectedTicket.value = data.data
      actionSuccess.value = t('it.messages.updated')
      await ticketsQuery.refetch()
    }
  } finally {
    drawerBusy.value = false
  }
}

async function handleRouteTicketToFinance(): Promise<void> {
  if (!selectedTicket.value) return
  drawerBusy.value = true
  drawerError.value = null
  try {
    const body: RouteItTicketToFinanceRequest = {
      budget_line_id: ticketEdit.value.budget_line_id || null,
      department_id: ticketEdit.value.department_id || appStore.departments[0]?.id,
      estimated_cost: ticketEdit.value.estimated_cost.trim() || selectedTicket.value.estimated_cost || '100.00',
      currency_code: selectedTicket.value.currency_code,
    }
    const { data, error } = await api.POST('/api/v1/it/tickets/{id}/route-to-finance', {
      params: { path: { id: selectedTicket.value.id } },
      body,
    })
    if (error || !data) {
      drawerError.value = extractApiError(error, t('table.error')).message
      return
    }
    selectedTicket.value = data.data
    actionSuccess.value = t('it.tickets.routedSuccess')
    await ticketsQuery.refetch()
  } finally {
    drawerBusy.value = false
  }
}

const drawerTitle = computed(() => {
  if (selectedSub.value) return selectedSub.value.name
  if (selectedDomain.value) return selectedDomain.value.domain_name
  if (selectedHardware.value) return `${selectedHardware.value.asset_tag} — ${selectedHardware.value.model_name}`
  if (selectedTicket.value) return `${selectedTicket.value.ticket_no} — ${selectedTicket.value.title}`
  if (selectedAlert.value) return selectedAlert.value.title
  return t('drawer.title')
})

const linkedCommitment = computed(() => {
  if (!hwEdit.value.purchase_commitment_id) return null
  return commitments.value.find((c) => c.id === hwEdit.value.purchase_commitment_id) ?? null
})
</script>

<template>
  <div class="space-y-5">
    <!-- Header -->
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 class="text-xl font-semibold tracking-tight text-[var(--jl-text)]">
          {{ t('it.title') }}
        </h1>
        <p class="mt-1 text-sm text-[var(--jl-text-muted)]">
          {{ t('it.subtitle') }}
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <NuxtLink to="/schedule">
          <UiButton variant="outline" size="sm">
            <CalendarDays class="h-3.5 w-3.5" />
            {{ t('nav.schedule') }}
          </UiButton>
        </NuxtLink>
        <UiButton
          variant="outline"
          size="sm"
          :disabled="checkBusy"
          @click="handleCheckRenewals"
        >
          <RefreshCw class="h-3.5 w-3.5" :class="checkBusy ? 'animate-spin' : ''" />
          {{ checkBusy ? t('it.alerts.checking') : t('it.alerts.checkRenewals') }}
        </UiButton>
        <UiButton
          v-if="viewMode !== 'alerts'"
          variant="default"
          size="sm"
          @click="createOpen = !createOpen"
        >
          <Plus class="h-3.5 w-3.5" />
          {{ t(`it.actions.new_${viewMode}`) }}
        </UiButton>
      </div>
    </div>

    <!-- Manual Renewal Check Result Banner -->
    <div
      v-if="checkSummary"
      class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200"
    >
      <div class="flex items-center gap-2 tabular-nums">
        <BellRing class="h-4 w-4 shrink-0" />
        <span>
          {{ t('it.alerts.checkSummary', {
            subs: checkSummary.checked_subscriptions,
            domains: checkSummary.checked_domains,
            dispatched: checkSummary.dispatched_count,
            skipped: checkSummary.skipped_duplicates,
          }) }}
        </span>
      </div>
      <div class="flex items-center gap-2">
        <button
          type="button"
          class="font-semibold underline cursor-pointer"
          @click="switchView('alerts')"
        >
          {{ t('it.alerts.viewAll') }}
        </button>
        <button type="button" class="cursor-pointer" @click="checkSummary = null">
          <X class="h-3.5 w-3.5" />
        </button>
      </div>
    </div>

    <div
      v-if="actionError"
      class="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
    >
      <AlertTriangle class="h-4 w-4 shrink-0" />
      <span>{{ actionError }}</span>
    </div>

    <div
      v-if="actionSuccess"
      class="flex items-center justify-between rounded-md border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
    >
      <span class="flex items-center gap-1.5">
        <CheckCircle2 class="h-4 w-4 shrink-0" />
        {{ actionSuccess }}
      </span>
      <button type="button" class="cursor-pointer" @click="actionSuccess = null">
        <X class="h-3.5 w-3.5" />
      </button>
    </div>

    <!-- View Mode Segmented Navigation -->
    <div class="flex flex-wrap items-center gap-1.5 border-b border-[var(--jl-border)] pb-3">
      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer"
        :class="
          viewMode === 'subscriptions'
            ? 'border-[var(--jl-accent)] bg-[#B3202F]/10 text-[var(--jl-accent)]'
            : 'border-[var(--jl-border)] bg-[var(--jl-card)] text-[var(--jl-text-muted)]'
        "
        @click="switchView('subscriptions')"
      >
        <ServerCog class="h-3.5 w-3.5" />
        {{ t('it.tabs.subscriptions') }}
      </button>
      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer"
        :class="
          viewMode === 'domains'
            ? 'border-[var(--jl-accent)] bg-[#B3202F]/10 text-[var(--jl-accent)]'
            : 'border-[var(--jl-border)] bg-[var(--jl-card)] text-[var(--jl-text-muted)]'
        "
        @click="switchView('domains')"
      >
        <Globe class="h-3.5 w-3.5" />
        {{ t('it.tabs.domains') }}
      </button>
      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer"
        :class="
          viewMode === 'hardware'
            ? 'border-[var(--jl-accent)] bg-[#B3202F]/10 text-[var(--jl-accent)]'
            : 'border-[var(--jl-border)] bg-[var(--jl-card)] text-[var(--jl-text-muted)]'
        "
        @click="switchView('hardware')"
      >
        <Laptop class="h-3.5 w-3.5" />
        {{ t('it.tabs.hardware') }}
      </button>
      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer"
        :class="
          viewMode === 'tickets'
            ? 'border-[var(--jl-accent)] bg-[#B3202F]/10 text-[var(--jl-accent)]'
            : 'border-[var(--jl-border)] bg-[var(--jl-card)] text-[var(--jl-text-muted)]'
        "
        @click="switchView('tickets')"
      >
        <LifeBuoy class="h-3.5 w-3.5" />
        {{ t('it.tabs.tickets') }}
      </button>
      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer"
        :class="
          viewMode === 'alerts'
            ? 'border-[var(--jl-accent)] bg-[#B3202F]/10 text-[var(--jl-accent)]'
            : 'border-[var(--jl-border)] bg-[var(--jl-card)] text-[var(--jl-text-muted)]'
        "
        @click="switchView('alerts')"
      >
        <BellRing class="h-3.5 w-3.5" />
        {{ t('it.tabs.alerts') }}
      </button>
    </div>

    <!-- Inline Create Form -->
    <form
      v-if="createOpen && viewMode !== 'alerts'"
      class="jl-card rounded-lg p-5 space-y-4"
      @submit.prevent="handleCreateSubmit"
    >
      <div class="flex items-center justify-between border-b border-[var(--jl-border)] pb-3">
        <h2 class="text-sm font-semibold">{{ t(`it.actions.new_${viewMode}`) }}</h2>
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

      <!-- Create SaaS Subscription -->
      <template v-if="viewMode === 'subscriptions'">
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('it.subscriptions.name') }}</label>
            <UiInput v-model="newSub.name" placeholder="Google Workspace Business" />
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('it.subscriptions.vendor') }}</label>
            <UiInput v-model="newSub.vendor" placeholder="Google Cloud" />
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('it.subscriptions.billingCycle') }}</label>
            <select v-model="newSub.billing_cycle" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm">
              <option value="MONTHLY">MONTHLY</option>
              <option value="QUARTERLY">QUARTERLY</option>
              <option value="ANNUAL">ANNUAL</option>
              <option value="CUSTOM">CUSTOM</option>
            </select>
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('it.subscriptions.seats') }}</label>
            <UiInput v-model="newSub.seat_count" type="number" class="font-mono tabular-nums" />
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('expenses.columns.amount') }}</label>
            <div class="flex gap-2">
              <UiInput v-model="newSub.cost" placeholder="144.00" class="font-mono tabular-nums" />
              <select v-model="newSub.currency_code" class="h-9 rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-2 text-sm">
                <option v-for="c in appStore.activeCurrencies" :key="c.code" :value="c.code">{{ c.code }}</option>
              </select>
            </div>
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('it.subscriptions.renewalDate') }}</label>
            <input v-model="newSub.renewal_date" type="date" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm" />
          </div>
        </div>
        <DynamicCustomFields v-model="newSub.custom_fields" entity-type="SAAS_SUBSCRIPTION" />
      </template>

      <!-- Create Domain / SSL -->
      <template v-else-if="viewMode === 'domains'">
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('it.domains.domainName') }}</label>
            <UiInput v-model="newDomain.domain_name" placeholder="sepakamjl.com" class="font-mono" />
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('it.domains.registrar') }}</label>
            <UiInput v-model="newDomain.registrar" placeholder="Cloudflare Registrar" />
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('expenses.columns.amount') }}</label>
            <div class="flex gap-2">
              <UiInput v-model="newDomain.cost" class="font-mono tabular-nums" />
              <select v-model="newDomain.currency_code" class="h-9 rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-2 text-sm">
                <option v-for="c in appStore.activeCurrencies" :key="c.code" :value="c.code">{{ c.code }}</option>
              </select>
            </div>
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('it.domains.domainExpiry') }}</label>
            <input v-model="newDomain.domain_expiry_date" type="date" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm" />
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('it.domains.sslExpiry') }}</label>
            <input v-model="newDomain.ssl_expiry_date" type="date" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm" />
          </div>
        </div>
        <DynamicCustomFields v-model="newDomain.custom_fields" entity-type="DOMAIN_SSL" />
      </template>

      <!-- Create Hardware Asset -->
      <template v-else-if="viewMode === 'hardware'">
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('it.hardware.assetTag') }}</label>
            <UiInput v-model="newHardware.asset_tag" placeholder="IT-LAP-001" class="font-mono" />
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('it.hardware.category') }}</label>
            <UiInput v-model="newHardware.category" placeholder="Laptop / Printer / Router" />
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('it.hardware.modelName') }}</label>
            <UiInput v-model="newHardware.model_name" placeholder="ThinkPad T14 Gen 5" />
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('it.hardware.serialNumber') }}</label>
            <UiInput v-model="newHardware.serial_number" placeholder="SN-8829-KH" class="font-mono" />
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('it.hardware.assignedTo') }}</label>
            <select v-model="newHardware.assigned_employee_id" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm">
              <option value="">— {{ t('it.hardware.unassigned') }} —</option>
              <option v-for="emp in employees" :key="emp.id" :value="emp.id">
                {{ emp.employee_code }} — {{ emp.name }}
              </option>
            </select>
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('it.hardware.linkedPo') }}</label>
            <select v-model="newHardware.purchase_commitment_id" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm">
              <option value="">—</option>
              <option v-for="po in commitments" :key="po.id" :value="po.id">
                {{ po.commitment_no }} — {{ po.title }}
              </option>
            </select>
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('it.hardware.warrantyExpiry') }}</label>
            <input v-model="newHardware.warranty_expiry" type="date" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm" />
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('it.hardware.purchaseCost') }}</label>
            <UiInput v-model="newHardware.purchase_cost" placeholder="1250.00" class="font-mono tabular-nums" />
          </div>
        </div>
        <DynamicCustomFields v-model="newHardware.custom_fields" entity-type="HARDWARE_ASSET" />
      </template>

      <!-- Create IT Ticket / Purchase Request -->
      <template v-else-if="viewMode === 'tickets'">
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div class="space-y-1 sm:col-span-2">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('expenses.columns.title') }}</label>
            <UiInput v-model="newTicket.title" placeholder="Upgrade Warehouse Wi-Fi Access Points" />
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('it.tickets.kind') }}</label>
            <select v-model="newTicket.request_kind" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm">
              <option value="PURCHASE">PURCHASE</option>
              <option value="SUPPORT">SUPPORT</option>
            </select>
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('it.tickets.priority') }}</label>
            <select v-model="newTicket.priority" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm">
              <option value="LOW">LOW</option>
              <option value="MEDIUM">MEDIUM</option>
              <option value="HIGH">HIGH</option>
              <option value="URGENT">URGENT</option>
            </select>
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('it.tickets.estimatedCost') }}</label>
            <div class="flex gap-2">
              <UiInput v-model="newTicket.estimated_cost" placeholder="450.00" class="font-mono tabular-nums" />
              <select v-model="newTicket.currency_code" class="h-9 rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-2 text-sm">
                <option v-for="c in appStore.activeCurrencies" :key="c.code" :value="c.code">{{ c.code }}</option>
              </select>
            </div>
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('budget.views.lines') }}</label>
            <select v-model="newTicket.budget_line_id" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm">
              <option value="">—</option>
              <option v-for="l in budgetLines" :key="l.id" :value="l.id">
                {{ l.category_code }} — {{ l.name }}
              </option>
            </select>
          </div>
          <div class="space-y-1 sm:col-span-3">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('expenses.fields.description') }}</label>
            <textarea v-model="newTicket.description" rows="2" class="w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 py-1.5 text-sm" />
          </div>
          <div class="sm:col-span-3">
            <label class="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input v-model="newTicket.route_to_finance" type="checkbox" class="h-4 w-4 accent-[var(--jl-accent)]" />
              <span>{{ t('it.tickets.routeImmediately') }}</span>
            </label>
          </div>
        </div>
        <DynamicCustomFields v-model="newTicket.custom_fields" entity-type="IT_TICKET" />
      </template>

      <div class="flex justify-end gap-2">
        <UiButton type="button" variant="outline" size="sm" @click="createOpen = false">
          {{ t('common.cancel') }}
        </UiButton>
        <UiButton type="submit" size="sm" :disabled="createSubmitting">
          {{ createSubmitting ? t('common.saving') : t('it.actions.saveRecord') }}
        </UiButton>
      </div>
    </form>

    <!-- Server Data Tables -->
    <UiServerDataTable
      v-if="viewMode === 'subscriptions'"
      :columns="subColumns"
      :data="subscriptionsQuery.data.value?.data ?? []"
      :meta="subscriptionsQuery.data.value?.meta ?? emptyMeta()"
      :table-query="tableQuery"
      :tabs="activeTabs"
      :is-loading="subscriptionsQuery.isLoading.value"
      :is-error="subscriptionsQuery.isError.value"
      @row-click="openSubDrawer"
      @retry="subscriptionsQuery.refetch()"
    />

    <UiServerDataTable
      v-else-if="viewMode === 'domains'"
      :columns="domainColumns"
      :data="domainsQuery.data.value?.data ?? []"
      :meta="domainsQuery.data.value?.meta ?? emptyMeta()"
      :table-query="tableQuery"
      :tabs="activeTabs"
      :is-loading="domainsQuery.isLoading.value"
      :is-error="domainsQuery.isError.value"
      @row-click="openDomainDrawer"
      @retry="domainsQuery.refetch()"
    />

    <UiServerDataTable
      v-else-if="viewMode === 'hardware'"
      :columns="hardwareColumns"
      :data="hardwareQuery.data.value?.data ?? []"
      :meta="hardwareQuery.data.value?.meta ?? emptyMeta()"
      :table-query="tableQuery"
      :tabs="activeTabs"
      :is-loading="hardwareQuery.isLoading.value"
      :is-error="hardwareQuery.isError.value"
      @row-click="openHardwareDrawer"
      @retry="hardwareQuery.refetch()"
    />

    <UiServerDataTable
      v-else-if="viewMode === 'tickets'"
      :columns="ticketColumns"
      :data="ticketsQuery.data.value?.data ?? []"
      :meta="ticketsQuery.data.value?.meta ?? emptyMeta()"
      :table-query="tableQuery"
      :tabs="activeTabs"
      :is-loading="ticketsQuery.isLoading.value"
      :is-error="ticketsQuery.isError.value"
      @row-click="openTicketDrawer"
      @retry="ticketsQuery.refetch()"
    />

    <UiServerDataTable
      v-else
      :columns="alertColumns"
      :data="alertsQuery.data.value?.data ?? []"
      :meta="alertsQuery.data.value?.meta ?? emptyMeta()"
      :table-query="tableQuery"
      :tabs="activeTabs"
      :is-loading="alertsQuery.isLoading.value"
      :is-error="alertsQuery.isError.value"
      @row-click="openAlertDrawer"
      @retry="alertsQuery.refetch()"
    />

    <!-- Right Slide-Over Drawer (Sheet) -->
    <UiSlideOverDrawer
      :open="drawerOpen"
      :title="drawerTitle"
      @update:open="drawerOpen = $event"
    >
      <template #metadata>
        <div
          v-if="drawerError"
          class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
        >
          {{ drawerError }}
        </div>

        <!-- SaaS Subscription Edit -->
        <div v-if="selectedSub" class="space-y-4">
          <div class="grid grid-cols-2 gap-3">
            <div class="space-y-1">
              <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('table.columns.status') }}</label>
              <select v-model="subEdit.status" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm">
                <option value="ACTIVE">ACTIVE</option>
                <option value="PAUSED">PAUSED</option>
                <option value="EXPIRED">EXPIRED</option>
                <option value="CANCELLED">CANCELLED</option>
              </select>
            </div>
            <div class="space-y-1">
              <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('it.subscriptions.seats') }}</label>
              <UiInput v-model="subEdit.seat_count" type="number" class="font-mono tabular-nums" />
            </div>
            <div class="space-y-1">
              <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('expenses.columns.amount') }}</label>
              <UiInput v-model="subEdit.cost" class="font-mono tabular-nums" />
            </div>
            <div class="space-y-1">
              <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('it.subscriptions.renewalDate') }}</label>
              <input v-model="subEdit.renewal_date" type="date" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm" />
            </div>
          </div>
          <DynamicCustomFields v-model="subEdit.custom_fields" entity-type="SAAS_SUBSCRIPTION" />
        </div>

        <!-- Domain / SSL Edit -->
        <div v-else-if="selectedDomain" class="space-y-4">
          <div class="grid grid-cols-2 gap-3">
            <div class="space-y-1">
              <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('table.columns.status') }}</label>
              <select v-model="domainEdit.status" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm">
                <option value="ACTIVE">ACTIVE</option>
                <option value="EXPIRING_SOON">EXPIRING_SOON</option>
                <option value="EXPIRED">EXPIRED</option>
                <option value="TRANSFERRED">TRANSFERRED</option>
                <option value="CANCELLED">CANCELLED</option>
              </select>
            </div>
            <div class="space-y-1">
              <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('it.domains.domainExpiry') }}</label>
              <input v-model="domainEdit.domain_expiry_date" type="date" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm" />
            </div>
            <div class="space-y-1">
              <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('it.domains.sslExpiry') }}</label>
              <input v-model="domainEdit.ssl_expiry_date" type="date" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm" />
            </div>
          </div>
          <DynamicCustomFields v-model="domainEdit.custom_fields" entity-type="DOMAIN_SSL" />
        </div>

        <!-- Hardware Asset Drawer: HR Employee + PO Link + Custom Fields -->
        <div v-else-if="selectedHardware" class="space-y-4">
          <dl class="divide-y divide-[var(--jl-border)] rounded-md border border-[var(--jl-border)] text-xs">
            <div class="flex justify-between px-4 py-2">
              <dt class="text-[var(--jl-text-subtle)]">{{ t('it.hardware.assetTag') }}</dt>
              <dd class="font-mono font-semibold">{{ selectedHardware.asset_tag }}</dd>
            </div>
            <div class="flex justify-between px-4 py-2">
              <dt class="text-[var(--jl-text-subtle)]">{{ t('it.hardware.serialNumber') }}</dt>
              <dd class="font-mono">{{ selectedHardware.serial_number || '—' }}</dd>
            </div>
          </dl>

          <div class="space-y-3">
            <div class="space-y-1">
              <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('it.hardware.assignedTo') }}</label>
              <select v-model="hwEdit.assigned_employee_id" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm">
                <option value="">— {{ t('it.hardware.unassigned') }} —</option>
                <option v-for="emp in employees" :key="emp.id" :value="emp.id">
                  {{ emp.employee_code }} — {{ emp.name }} ({{ emp.job_title }})
                </option>
              </select>
            </div>

            <div class="space-y-1">
              <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('it.hardware.linkedPo') }}</label>
              <select v-model="hwEdit.purchase_commitment_id" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm">
                <option value="">—</option>
                <option v-for="po in commitments" :key="po.id" :value="po.id">
                  {{ po.commitment_no }} — {{ po.title }} ({{ formatMoney(po.total_amount, po.currency_code, appStore.currencies) }})
                </option>
              </select>
              <div v-if="linkedCommitment" class="pt-1 text-xs">
                <NuxtLink to="/payments" class="text-[var(--jl-accent)] underline">
                  {{ linkedCommitment.commitment_no }} · {{ linkedCommitment.status }}
                </NuxtLink>
              </div>
            </div>

            <div class="space-y-1">
              <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('table.columns.status') }}</label>
              <select v-model="hwEdit.status" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm">
                <option value="IN_STOCK">IN_STOCK</option>
                <option value="ASSIGNED">ASSIGNED</option>
                <option value="MAINTENANCE">MAINTENANCE</option>
                <option value="RETIRED">RETIRED</option>
                <option value="LOST">LOST</option>
              </select>
            </div>

            <div class="space-y-1">
              <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('it.fields.notes') }}</label>
              <textarea v-model="hwEdit.notes" rows="2" class="w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 py-1.5 text-sm" />
            </div>
          </div>

          <DynamicCustomFields v-model="hwEdit.custom_fields" entity-type="HARDWARE_ASSET" />
        </div>

        <!-- IT Ticket Drawer: Finance Approval Routing -->
        <div v-else-if="selectedTicket" class="space-y-4">
          <div class="grid grid-cols-2 gap-3">
            <div class="space-y-1">
              <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('table.columns.status') }}</label>
              <select v-model="ticketEdit.status" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm">
                <option value="OPEN">OPEN</option>
                <option value="IN_PROGRESS">IN_PROGRESS</option>
                <option value="PENDING_FINANCE">PENDING_FINANCE</option>
                <option value="RESOLVED">RESOLVED</option>
                <option value="CLOSED">CLOSED</option>
                <option value="CANCELLED">CANCELLED</option>
              </select>
            </div>
            <div class="space-y-1">
              <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('it.tickets.priority') }}</label>
              <select v-model="ticketEdit.priority" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm">
                <option value="LOW">LOW</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="HIGH">HIGH</option>
                <option value="URGENT">URGENT</option>
              </select>
            </div>
            <div class="space-y-1">
              <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('it.tickets.estimatedCost') }}</label>
              <UiInput v-model="ticketEdit.estimated_cost" class="font-mono tabular-nums" />
            </div>
            <div class="space-y-1">
              <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('budget.views.lines') }}</label>
              <select v-model="ticketEdit.budget_line_id" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm">
                <option value="">—</option>
                <option v-for="l in budgetLines" :key="l.id" :value="l.id">
                  {{ l.category_code }} — {{ l.name }}
                </option>
              </select>
            </div>
          </div>

          <div
            v-if="selectedTicket.linked_payment_request_id"
            class="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
          >
            <div class="font-semibold">{{ t('it.tickets.linkedFinanceRequest') }}</div>
            <NuxtLink
              :to="`/expenses?focus=${selectedTicket.linked_payment_request_id}`"
              class="mt-1 inline-block font-mono underline"
            >
              {{ selectedTicket.linked_payment_request_id }}
            </NuxtLink>
          </div>
          <div
            v-else
            class="rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-3 space-y-2"
          >
            <div class="text-xs font-semibold text-[var(--jl-text)]">
              {{ t('it.tickets.financeRoutingTitle') }}
            </div>
            <UiButton size="sm" variant="default" :disabled="drawerBusy" @click="handleRouteTicketToFinance">
              <Send class="h-3.5 w-3.5" />
              {{ t('it.tickets.routeToFinance') }}
            </UiButton>
          </div>

          <DynamicCustomFields v-model="ticketEdit.custom_fields" entity-type="IT_TICKET" />
        </div>

        <!-- Alert Details -->
        <div v-else-if="selectedAlert" class="space-y-3 text-xs">
          <p class="rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-3 text-[var(--jl-text)]">
            {{ selectedAlert.message }}
          </p>
          <dl class="divide-y divide-[var(--jl-border)] rounded-md border border-[var(--jl-border)]">
            <div class="flex justify-between px-4 py-2">
              <dt class="text-[var(--jl-text-subtle)]">{{ t('it.alerts.severity') }}</dt>
              <dd>{{ selectedAlert.severity }}</dd>
            </div>
            <div class="flex justify-between px-4 py-2">
              <dt class="text-[var(--jl-text-subtle)]">{{ t('it.alerts.threshold') }}</dt>
              <dd class="font-mono tabular-nums">{{ selectedAlert.alert_threshold_days ?? '—' }}d</dd>
            </div>
            <div class="flex justify-between px-4 py-2">
              <dt class="text-[var(--jl-text-subtle)]">Telegram</dt>
              <dd>{{ selectedAlert.telegram_sent ? t('workspaces.adminStudio.yes') : t('workspaces.adminStudio.no') }}</dd>
            </div>
          </dl>
        </div>
      </template>

      <template #footer>
        <div v-if="selectedSub || selectedDomain || selectedHardware || selectedTicket" class="flex justify-end gap-2">
          <UiButton variant="outline" size="sm" @click="drawerOpen = false">
            {{ t('common.cancel') }}
          </UiButton>
          <UiButton variant="default" size="sm" :disabled="drawerBusy" @click="saveDrawerChanges">
            {{ drawerBusy ? t('common.saving') : t('it.actions.saveRecord') }}
          </UiButton>
        </div>
      </template>
    </UiSlideOverDrawer>
  </div>
</template>
