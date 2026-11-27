<script setup lang="ts">
import { computed, h, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { dispatchShortcutEvent } from '~/composables/useShortcuts'
import { useQuery } from '@tanstack/vue-query'
import { type ColumnDef } from '@tanstack/vue-table'
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Plus,
  X,
} from 'lucide-vue-next'
import { useAppStore } from '~/stores/app'
import { useServerTableQuery } from '~/composables/useServerTableQuery'
import {
  extractApiError,
  useApiClient,
  type CreateDepartmentRequest,
  type DashboardOverviewResponse,
  type Department,
  type PaginatedDepartments,
  type PaginationMeta,
} from '~/composables/useApiClient'
import { formatMoney, parseDecimal } from '~/composables/useCurrencyFormat'
import type {
  ServerTablePreset,
  ServerTableTab,
} from '~/components/ui/ServerDataTable.vue'
import UiBadge from '~/components/ui/Badge.vue'

type DepartmentStatus = NonNullable<CreateDepartmentRequest['status']>

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const appStore = useAppStore()
const api = useApiClient()
const config = useRuntimeConfig()

const fiscalYear = ref(new Date().getFullYear())
const exportLoading = ref(false)
const exportError = ref<string | null>(null)

const tableQuery = useServerTableQuery({
  tab: 'all',
  dept: 'all',
  q: '',
  page: 1,
  pageSize: 20,
  sortBy: 'created_at',
  sortDir: 'asc',
})

watch(
  () => route.query.dept,
  (deptParam) => {
    const val = typeof deptParam === 'string' ? deptParam : 'all'
    if (val !== appStore.activeDepartment) {
      appStore.setDepartment(val)
    }
  },
  { immediate: true },
)

const activeDeptQuery = computed(() =>
  tableQuery.state.value.dept !== 'all'
    ? tableQuery.state.value.dept
    : appStore.activeDepartment,
)

const dashboardCurrencyParam = computed(() =>
  appStore.activeCurrency === 'ORIGINAL'
    ? appStore.baseCurrencyCode
    : appStore.activeCurrency,
)

const overviewQuery = useQuery<DashboardOverviewResponse['data']>({
  queryKey: [
    'dashboard-overview',
    activeDeptQuery,
    dashboardCurrencyParam,
    fiscalYear,
    () => appStore.activeCompanyId,
  ],
  queryFn: async () => {
    const { data, error } = await api.GET('/api/v1/dashboard/overview', {
      params: {
        query: {
          dept: activeDeptQuery.value || 'all',
          currency: dashboardCurrencyParam.value,
          fiscalYear: fiscalYear.value,
        },
      },
    })
    if (error || !data) {
      throw new Error(extractApiError(error, t('table.error')).message)
    }
    return data.data
  },
})

const overview = computed(() => overviewQuery.data.value)
const displayCurrency = computed(
  () => overview.value?.displayCurrencyCode ?? dashboardCurrencyParam.value,
)

function fmtKpi(val: string | undefined): string {
  return formatMoney(val ?? '0', displayCurrency.value, appStore.currencies)
}

const totalBudgetNum = computed(() => parseDecimal(overview.value?.kpis.totalBudget))
const committedNum = computed(() => parseDecimal(overview.value?.kpis.committed))
const paidNum = computed(() => parseDecimal(overview.value?.kpis.actualPaid))
const availableNum = computed(() => parseDecimal(overview.value?.kpis.availableBalance))

const committedPct = computed(() => {
  if (totalBudgetNum.value <= 0) return 0
  return Math.min(100, Math.round((committedNum.value / totalBudgetNum.value) * 100))
})

const paidPct = computed(() => {
  if (totalBudgetNum.value <= 0) return 0
  return Math.min(100, Math.round((paidNum.value / totalBudgetNum.value) * 100))
})

const guardrailStatus = computed<'ok' | 'soft' | 'hard'>(() => {
  if (totalBudgetNum.value > 0 && availableNum.value <= 0) return 'hard'
  if (committedPct.value >= 85) return 'soft'
  return 'ok'
})

function handleDeptSelectChange(event: Event): void {
  const val = (event.target as HTMLSelectElement).value
  appStore.setDepartment(val)
  void tableQuery.setDepartment(val)
}

function handleDrillDepartment(departmentCode: string): void {
  appStore.setDepartment(departmentCode)
  void tableQuery.setDepartment(departmentCode)
}

function handleDrillCategory(categoryCode: string): void {
  void router.push({ path: '/budget', query: { q: categoryCode, page: '1' } })
}

async function handleExportExcel(): Promise<void> {
  exportLoading.value = true
  exportError.value = null
  try {
    const params = new URLSearchParams({
      dept: activeDeptQuery.value || 'all',
      currency: dashboardCurrencyParam.value,
      fiscalYear: String(fiscalYear.value),
    })
    const res = await fetch(
      `${config.public.apiBaseUrl}/api/v1/exports/finance.xlsx?${params.toString()}`,
      { credentials: 'include' },
    )
    if (!res.ok) {
      throw new Error(t('dashboard.exportError'))
    }
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `jl-finance-${fiscalYear.value}.xlsx`
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    URL.revokeObjectURL(url)
  } catch (err) {
    exportError.value =
      err instanceof Error ? err.message : t('dashboard.exportError')
  } finally {
    exportLoading.value = false
  }
}

// Action Queue -> Request Detail Slide-Over Drawer + Keyboard A/R
const requestDrawerOpen = ref(false)
const activeRequestId = ref<string | null>(null)
const focusedApprovalId = ref<string | null>(null)
const queueActionBusy = ref(false)
const queueActionError = ref<string | null>(null)
const queueRejectModalOpen = ref(false)
const queueRejectReason = ref('')

const pendingApprovalsList = computed(
  () => overview.value?.actionQueue.pendingApprovals ?? [],
)

watch(
  pendingApprovalsList,
  (list) => {
    if (list.length === 0) {
      focusedApprovalId.value = null
      return
    }
    if (!focusedApprovalId.value || !list.some((item) => item.id === focusedApprovalId.value)) {
      focusedApprovalId.value = list[0]?.id ?? null
    }
  },
  { immediate: true },
)

function openPendingRequestDrawer(requestId: string): void {
  focusedApprovalId.value = requestId
  activeRequestId.value = requestId
  requestDrawerOpen.value = true
}

async function handleQueueApproveFocused(): Promise<void> {
  if (!focusedApprovalId.value || queueActionBusy.value) return
  queueActionBusy.value = true
  queueActionError.value = null
  try {
    const { error } = await api.POST('/api/v1/requests/{id}/approve', {
      params: { path: { id: focusedApprovalId.value } },
      body: { note: null },
    })
    if (error) {
      queueActionError.value = extractApiError(error, t('table.error')).message
      return
    }
    await overviewQuery.refetch()
  } finally {
    queueActionBusy.value = false
  }
}

async function handleQueueConfirmReject(): Promise<void> {
  if (!focusedApprovalId.value || !queueRejectReason.value.trim() || queueActionBusy.value) return
  queueActionBusy.value = true
  queueActionError.value = null
  try {
    const { error } = await api.POST('/api/v1/requests/{id}/reject', {
      params: { path: { id: focusedApprovalId.value } },
      body: { note: queueRejectReason.value.trim() },
    })
    if (error) {
      queueActionError.value = extractApiError(error, t('table.error')).message
      return
    }
    queueRejectReason.value = ''
    queueRejectModalOpen.value = false
    await overviewQuery.refetch()
  } finally {
    queueActionBusy.value = false
  }
}

function handleActionQueueKeydown(event: KeyboardEvent): void {
  if (
    requestDrawerOpen.value ||
    drawerOpen.value ||
    appStore.commandPaletteOpen ||
    !focusedApprovalId.value
  ) {
    return
  }
  dispatchShortcutEvent(
    event,
    {
      onApprove: () => {
        void handleQueueApproveFocused()
      },
      onReject: () => {
        queueRejectModalOpen.value = true
      },
    },
    { modalOrPaletteOpen: queueRejectModalOpen.value },
  )
}

onMounted(() => {
  window.addEventListener('keydown', handleActionQueueKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleActionQueueKeydown)
})

// Departments Directory Table (M0 preserved)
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
      params: { path: { id: row.id } },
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
        voucherNumber: 'JL-M1-PREVIEW-001',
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
    <!-- Top Dashboard Header & Controls -->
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
        <select
          :aria-label="t('nav.departments')"
          :value="activeDeptQuery"
          class="h-9 rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-2.5 text-xs font-medium text-[var(--jl-text)]"
          @change="handleDeptSelectChange"
        >
          <option value="all">{{ t('departments.all') }}</option>
          <option
            v-for="dept in appStore.departments"
            :key="dept.id"
            :value="dept.code"
          >
            {{ dept.name }} ({{ dept.code }})
          </option>
        </select>

        <select
          v-model.number="fiscalYear"
          :aria-label="t('dashboard.fiscalYear')"
          class="h-9 rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-2.5 text-xs font-medium tabular-nums text-[var(--jl-text)]"
        >
          <option :value="2025">FY 2025</option>
          <option :value="2026">FY 2026</option>
          <option :value="2027">FY 2027</option>
        </select>

        <UiButton
          variant="outline"
          size="md"
          :disabled="exportLoading"
          @click="handleExportExcel"
        >
          <Download class="h-4 w-4" />
          {{ exportLoading ? t('dashboard.exporting') : t('dashboard.exportExcel') }}
        </UiButton>

        <NuxtLink to="/expenses?new=1">
          <UiButton variant="default" size="md">
            <Plus class="h-4 w-4" />
            {{ t('expenses.newRequest') }}
          </UiButton>
        </NuxtLink>
      </div>
    </div>

    <div
      v-if="exportError"
      class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
    >
      {{ exportError }}
    </div>

    <!-- 4-Card KPI Strip -->
    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <!-- Card 1: Total Budget -->
      <div class="jl-card rounded-lg p-4 space-y-2">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-[var(--jl-text-subtle)]">
            {{ t('dashboard.kpi.totalBudget') }}
          </span>
          <UiBadge variant="default">{{ displayCurrency }}</UiBadge>
        </div>
        <div class="text-2xl font-semibold tabular-nums text-[var(--jl-text)]">
          {{ fmtKpi(overview?.kpis.totalBudget) }}
        </div>
        <div class="h-1.5 w-full rounded-xs bg-slate-200 dark:bg-slate-800">
          <div class="h-full w-full rounded-xs bg-slate-500" />
        </div>
        <div class="text-[11px] text-[var(--jl-text-subtle)] tabular-nums">
          FY {{ fiscalYear }} · {{ activeDeptQuery === 'all' ? t('departments.all') : activeDeptQuery }}
        </div>
      </div>

      <!-- Card 2: Committed -->
      <div class="jl-card rounded-lg p-4 space-y-2">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-[var(--jl-text-subtle)]">
            {{ t('dashboard.kpi.committed') }}
          </span>
          <span class="text-xs font-mono font-medium tabular-nums text-[var(--jl-text-muted)]">
            {{ committedPct }}%
          </span>
        </div>
        <div class="text-2xl font-semibold tabular-nums text-[var(--jl-text)]">
          {{ fmtKpi(overview?.kpis.committed) }}
        </div>
        <div class="h-1.5 w-full overflow-hidden rounded-xs bg-slate-200 dark:bg-slate-800">
          <div
            class="h-full rounded-xs bg-amber-500 transition-all"
            :style="{ width: `${committedPct}%` }"
          />
        </div>
        <div class="text-[11px] text-[var(--jl-text-subtle)] tabular-nums">
          {{ t('dashboard.kpi.approvedNotCommitted') }}: {{ fmtKpi(overview?.kpis.approvedNotCommitted) }}
        </div>
      </div>

      <!-- Card 3: Actual Paid -->
      <div class="jl-card rounded-lg p-4 space-y-2">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-[var(--jl-text-subtle)]">
            {{ t('dashboard.kpi.actualPaid') }}
          </span>
          <span class="text-xs font-mono font-medium tabular-nums text-[var(--jl-accent)]">
            {{ paidPct }}%
          </span>
        </div>
        <div class="text-2xl font-semibold tabular-nums text-[var(--jl-text)]">
          {{ fmtKpi(overview?.kpis.actualPaid) }}
        </div>
        <div class="h-1.5 w-full overflow-hidden rounded-xs bg-slate-200 dark:bg-slate-800">
          <div
            class="h-full rounded-xs bg-[var(--jl-accent)] transition-all"
            :style="{ width: `${paidPct}%` }"
          />
        </div>
        <div class="text-[11px] text-[var(--jl-text-subtle)] tabular-nums">
          {{ t('dashboard.kpi.remainingToPay') }}: {{ fmtKpi(overview?.kpis.remainingToPay) }}
        </div>
      </div>

      <!-- Card 4: Available Balance -->
      <div class="jl-card rounded-lg p-4 space-y-2">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-[var(--jl-text-subtle)]">
            {{ t('dashboard.kpi.availableBalance') }}
          </span>
          <UiBadge
            :variant="
              guardrailStatus === 'hard'
                ? 'destructive'
                : guardrailStatus === 'soft'
                  ? 'warning'
                  : 'success'
            "
          >
            {{
              guardrailStatus === 'hard'
                ? t('dashboard.kpi.guardrailHard')
                : guardrailStatus === 'soft'
                  ? t('dashboard.kpi.guardrailSoft')
                  : t('dashboard.kpi.guardrailOk')
            }}
          </UiBadge>
        </div>
        <div
          class="text-2xl font-semibold tabular-nums"
          :class="availableNum < 0 ? 'text-red-600 dark:text-red-400' : 'text-[var(--jl-text)]'"
        >
          {{ fmtKpi(overview?.kpis.availableBalance) }}
        </div>
        <div class="h-1.5 w-full overflow-hidden rounded-xs bg-slate-200 dark:bg-slate-800">
          <div
            class="h-full rounded-xs transition-all"
            :class="availableNum < 0 ? 'bg-red-600' : 'bg-emerald-600'"
            :style="{ width: `${Math.max(0, 100 - committedPct)}%` }"
          />
        </div>
        <div class="text-[11px] text-[var(--jl-text-subtle)]">
          {{ t('dashboard.kpi.formulaHint') }}
        </div>
      </div>
    </div>

    <!-- 2 Clean Actionable Charts -->
    <FinanceDashboardCharts
      :monthly-series="overview?.monthlySeries ?? []"
      :spend-by-department="overview?.spendByDepartment ?? []"
      :spend-by-category="overview?.spendByCategory ?? []"
      :currency-code="displayCurrency"
      :loading="overviewQuery.isLoading.value"
      @select-department="handleDrillDepartment"
      @select-category="handleDrillCategory"
    />

    <!-- "Requires Your Action" Queue -->
    <div class="space-y-3">
      <div class="flex items-center justify-between">
        <div>
          <h2 class="text-sm font-semibold text-[var(--jl-text)]">
            {{ t('dashboard.actionQueue.title') }}
          </h2>
          <p class="text-xs text-[var(--jl-text-subtle)]">
            {{ t('dashboard.actionQueue.subtitle') }}
          </p>
        </div>
      </div>

      <div class="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <!-- Pending Manager Approvals -->
        <div class="jl-card rounded-lg overflow-hidden">
          <div class="flex items-center justify-between border-b border-[var(--jl-border)] px-4 py-3">
            <div class="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[var(--jl-text)]">
              <CheckCircle2 class="h-4 w-4 text-[var(--jl-accent)]" />
              {{ t('dashboard.actionQueue.pendingApprovals') }}
            </div>
            <div class="flex items-center gap-2">
              <span
                v-if="focusedApprovalId"
                class="hidden sm:inline-flex items-center gap-1 rounded border border-[var(--jl-border)] bg-[var(--jl-surface)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--jl-text-subtle)]"
              >
                A / R
              </span>
              <UiBadge variant="warning">
                {{ overview?.actionQueue.pendingApprovals.length ?? 0 }}
              </UiBadge>
            </div>
          </div>

          <div
            v-if="queueActionError"
            class="border-b border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
          >
            {{ queueActionError }}
          </div>

          <div
            v-if="queueRejectModalOpen"
            class="border-b border-red-200 bg-red-50/70 p-3 space-y-2 dark:border-red-900 dark:bg-red-950/30"
          >
            <label class="block text-xs font-semibold text-red-800 dark:text-red-300">
              {{ t('expenses.actions.rejectReasonLabel') }}
            </label>
            <textarea
              v-model="queueRejectReason"
              rows="2"
              :placeholder="t('expenses.actions.rejectReasonPlaceholder')"
              class="w-full rounded border border-[var(--jl-border)] bg-[var(--jl-card)] px-2.5 py-1.5 text-xs"
            />
            <div class="flex justify-end gap-2">
              <UiButton size="sm" variant="outline" @click="queueRejectModalOpen = false">
                {{ t('common.cancel') }}
              </UiButton>
              <UiButton
                size="sm"
                variant="destructive"
                :disabled="queueActionBusy || !queueRejectReason.trim()"
                @click="handleQueueConfirmReject"
              >
                {{ t('expenses.actions.confirmReject') }}
              </UiButton>
            </div>
          </div>

          <div
            v-if="(overview?.actionQueue.pendingApprovals ?? []).length === 0"
            class="px-4 py-8 text-center text-xs text-[var(--jl-text-subtle)]"
          >
            {{ t('dashboard.actionQueue.noPendingApprovals') }}
          </div>

          <div v-else class="divide-y divide-[var(--jl-border)]">
            <div
              v-for="item in overview?.actionQueue.pendingApprovals ?? []"
              :key="item.id"
              tabindex="0"
              class="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer focus:outline-none"
              :class="
                focusedApprovalId === item.id
                  ? 'border-l-2 border-l-[var(--jl-accent)] bg-[var(--jl-accent)]/5'
                  : ''
              "
              @click="focusedApprovalId = item.id"
              @focus="focusedApprovalId = item.id"
            >
              <div class="min-w-0">
                <div class="flex items-center gap-2">
                  <span class="font-mono text-xs font-semibold text-[var(--jl-text)] tabular-nums">
                    {{ item.request_no }}
                  </span>
                  <UiBadge v-if="item.over_budget" variant="destructive">
                    {{ t('dashboard.actionQueue.overBudgetBadge') }}
                  </UiBadge>
                </div>
                <div class="truncate text-sm font-medium text-[var(--jl-text)]">
                  {{ item.title }}
                </div>
                <div class="text-[11px] text-[var(--jl-text-subtle)]">
                  {{ item.department_name }}
                </div>
              </div>

              <div class="flex shrink-0 items-center gap-3">
                <div class="text-right">
                  <div class="text-sm font-semibold tabular-nums text-[var(--jl-text)]">
                    {{ formatMoney(item.display_amount, displayCurrency, appStore.currencies) }}
                  </div>
                  <div class="text-[11px] text-[var(--jl-text-subtle)] tabular-nums">
                    {{ formatMoney(item.total_amount, item.currency_code, appStore.currencies) }}
                  </div>
                </div>
                <UiButton
                  size="sm"
                  variant="outline"
                  @click="openPendingRequestDrawer(item.id)"
                >
                  {{ t('table.inspect') }}
                </UiButton>
              </div>
            </div>
          </div>
        </div>

        <!-- Overdue Installments -->
        <div class="jl-card rounded-lg overflow-hidden">
          <div class="flex items-center justify-between border-b border-[var(--jl-border)] px-4 py-3">
            <div class="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[var(--jl-text)]">
              <Clock class="h-4 w-4 text-red-600" />
              {{ t('dashboard.actionQueue.overdueInstallments') }}
            </div>
            <UiBadge variant="destructive">
              {{ overview?.actionQueue.overdueInstallments.length ?? 0 }}
            </UiBadge>
          </div>

          <div
            v-if="(overview?.actionQueue.overdueInstallments ?? []).length === 0"
            class="px-4 py-8 text-center text-xs text-[var(--jl-text-subtle)]"
          >
            {{ t('dashboard.actionQueue.noOverdueInstallments') }}
          </div>

          <div v-else class="divide-y divide-[var(--jl-border)]">
            <div
              v-for="inst in overview?.actionQueue.overdueInstallments ?? []"
              :key="inst.id"
              class="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/50"
            >
              <div class="min-w-0">
                <div class="flex items-center gap-2">
                  <span class="font-mono text-xs font-semibold text-[var(--jl-text)] tabular-nums">
                    {{ inst.commitment_no }}
                  </span>
                  <UiBadge variant="destructive">
                    <AlertCircle class="h-3 w-3" />
                    {{ new Date(inst.due_date).toLocaleDateString() }}
                  </UiBadge>
                </div>
                <div class="truncate text-sm font-medium text-[var(--jl-text)]">
                  {{ inst.title }}
                </div>
              </div>

              <div class="flex shrink-0 items-center gap-3">
                <div class="text-right">
                  <div class="text-sm font-semibold tabular-nums text-red-600 dark:text-red-400">
                    {{ formatMoney(inst.display_remaining_amount, displayCurrency, appStore.currencies) }}
                  </div>
                  <div class="text-[11px] text-[var(--jl-text-subtle)] tabular-nums">
                    {{ formatMoney(inst.remaining_amount, inst.currency_code, appStore.currencies) }}
                  </div>
                </div>
                <NuxtLink :to="`/payments?focus=${inst.commitment_id}`">
                  <UiButton size="sm" variant="outline">
                    {{ t('dashboard.actionQueue.payNow') }}
                  </UiButton>
                </NuxtLink>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 3–6 Month Cash-Flow Forecast -->
    <FinanceCashFlowForecastPanel />

    <!-- Departments Directory Table -->
    <div class="space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="text-sm font-semibold text-[var(--jl-text)]">
            {{ t('overview.tableTitle') }}
          </h2>
          <p class="text-xs text-[var(--jl-text-subtle)]">
            {{ t('overview.tableDescription') }}
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <UiButton
            variant="outline"
            size="sm"
            @click="createOpen ? closeCreateForm() : openCreateForm()"
          >
            <Plus class="h-3.5 w-3.5" />
            {{ t('overview.newDepartment.button') }}
          </UiButton>

          <UiButton
            variant="outline"
            size="sm"
            :disabled="pdfLoading"
            @click="generateKhmerPdfPreview"
          >
            <FileText class="h-3.5 w-3.5" />
            {{ pdfLoading ? t('drawer.generatingPdf') : t('overview.khmerPdfButton') }}
          </UiButton>
        </div>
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
        page-key="departments"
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

    <!-- Department Inspection Drawer -->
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

    <!-- Action Queue Request Inspection Drawer -->
    <FinanceRequestDetailDrawer
      :open="requestDrawerOpen"
      :request-id="activeRequestId"
      @update:open="requestDrawerOpen = $event"
      @updated="overviewQuery.refetch()"
      @convert-commitment="router.push({ path: '/payments', query: { fromRequest: $event.id } })"
    />
  </div>
</template>
