<script setup lang="ts">
import { computed, h, ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { type ColumnDef } from '@tanstack/vue-table'
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  GanttChartSquare,
  Kanban,
  Plus,
  ShieldAlert,
  Table2,
  X,
} from 'lucide-vue-next'
import { useAppStore } from '~/stores/app'
import { useServerTableQuery } from '~/composables/useServerTableQuery'
import {
  extractApiError,
  useApiClient,
  type Budget,
  type CreateActivityForProjectRequest,
  type CreateProjectRequest,
  type CreateRiskItemRequest,
  type PaginatedBudgets,
  type PaginatedProjects,
  type PaginatedRiskItems,
  type PaginationMeta,
  type Project,
  type ProjectActivity,
  type ProjectGanttResponse,
  type ProjectsKanbanResponse,
  type RiskItem,
} from '~/composables/useApiClient'
import {
  computeBarPercent,
  computeGanttBounds,
  computeRiskExposure,
  computeSlippageDays,
} from '~/composables/useProjectMetrics'
import type { ServerTableTab } from '~/components/ui/ServerDataTable.vue'
import UiBadge from '~/components/ui/Badge.vue'

type DisplayView = 'table' | 'kanban'
type DrawerTab = 'gantt' | 'risks' | 'details'
type KanbanColumnData = ProjectsKanbanResponse['data']['columns'][number]
type KanbanActivityItem = KanbanColumnData['items'][number]

const { t } = useI18n()
const appStore = useAppStore()
const api = useApiClient()

const displayView = ref<DisplayView>('table')
const columnPages = ref<Record<string, number>>({})
const kanbanColumnsOverride = ref<Record<string, KanbanColumnData>>({})

const tableQuery = useServerTableQuery({
  tab: 'all',
  dept: 'all',
  q: '',
  page: 1,
  pageSize: 20,
  sortBy: 'created_at',
  sortDir: 'desc',
})

const effectiveDept = computed(() =>
  tableQuery.state.value.dept !== 'all'
    ? tableQuery.state.value.dept
    : appStore.activeDepartment,
)

const projectsQuery = useQuery<PaginatedProjects>({
  queryKey: ['projects-list', tableQuery.apiQueryParams, effectiveDept, () => appStore.activeCompanyId],
  enabled: () => displayView.value === 'table',
  queryFn: async () => {
    const qState = tableQuery.state.value
    const { data, error } = await api.GET('/api/v1/projects', {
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

const kanbanQuery = useQuery<ProjectsKanbanResponse>({
  queryKey: ['projects-kanban', effectiveDept, () => tableQuery.state.value.q, () => appStore.activeCompanyId],
  enabled: () => displayView.value === 'kanban',
  queryFn: async () => {
    kanbanColumnsOverride.value = {}
    const { data, error } = await api.GET('/api/v1/projects/kanban', {
      params: {
        query: {
          dept: effectiveDept.value,
          q: tableQuery.state.value.q || undefined,
          page: 1,
          pageSize: 10,
        },
      },
    })
    if (error || !data) throw new Error(extractApiError(error, t('table.error')).message)
    return data
  },
})

const budgetsQuery = useQuery<PaginatedBudgets>({
  queryKey: ['projects-budgets-lookup', () => appStore.activeCompanyId],
  queryFn: async () => {
    const { data, error } = await api.GET('/api/v1/budgets', {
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

const budgets = computed<Budget[]>(() => budgetsQuery.data.value?.data ?? [])

const tableRows = computed<Project[]>(() => projectsQuery.data.value?.data ?? [])
const tableMeta = computed<PaginationMeta>(
  () =>
    projectsQuery.data.value?.meta ?? {
      page: tableQuery.state.value.page,
      pageSize: tableQuery.state.value.pageSize,
      total: 0,
      totalPages: 1,
      tabCounts: {},
      aggregates: {},
    },
)

const kanbanColumns = computed<KanbanColumnData[]>(() => {
  const base = kanbanQuery.data.value?.data.columns ?? []
  return base.map((col) => kanbanColumnsOverride.value[col.status] ?? col)
})

async function loadKanbanColumnPage(status: string, nextPage: number): Promise<void> {
  const safePage = Math.max(1, nextPage)
  columnPages.value = { ...columnPages.value, [status]: safePage }
  const { data } = await api.GET('/api/v1/projects/kanban', {
    params: {
      query: {
        dept: effectiveDept.value,
        q: tableQuery.state.value.q || undefined,
        column: status,
        page: safePage,
        pageSize: 10,
      },
    },
  })
  const updatedCol = data?.data.columns.find((c) => c.status === status)
  if (updatedCol) {
    kanbanColumnsOverride.value = {
      ...kanbanColumnsOverride.value,
      [status]: updatedCol,
    }
  }
}

async function moveKanbanActivity(
  item: KanbanActivityItem,
  nextStatus: ProjectActivity['status'],
): Promise<void> {
  await api.PATCH('/api/v1/projects/{id}/activities/{activityId}', {
    params: { path: { id: item.project_id, activityId: item.id } },
    body: {
      status: nextStatus,
      percent_complete: nextStatus === 'DONE' ? '100.00' : item.percent_complete,
    },
  })
  await kanbanQuery.refetch()
}

function projectStatusVariant(
  status: string,
): 'success' | 'warning' | 'destructive' | 'gold' | 'default' {
  if (status === 'ACTIVE' || status === 'COMPLETED' || status === 'DONE') return 'success'
  if (status === 'ON_HOLD' || status === 'IN_PROGRESS') return 'gold'
  if (status === 'BLOCKED' || status === 'CANCELLED') return 'destructive'
  return 'default'
}

const projectTabs = computed<ServerTableTab[]>(() => [
  { id: 'all', label: t('table.tabs.all'), countKey: 'all' },
  { id: 'PLANNING', label: t('projects.status.planning'), countKey: 'PLANNING' },
  { id: 'ACTIVE', label: t('projects.status.active'), countKey: 'ACTIVE' },
  { id: 'ON_HOLD', label: t('projects.status.onHold'), countKey: 'ON_HOLD' },
  { id: 'COMPLETED', label: t('projects.status.completed'), countKey: 'COMPLETED' },
])

const columns = computed<ColumnDef<Project, unknown>[]>(() => [
  {
    id: 'project_no',
    accessorKey: 'project_no',
    header: () => t('projects.columns.projectNo'),
    cell: ({ row }) =>
      h('span', { class: 'font-mono text-xs font-semibold tabular-nums' }, row.original.project_no),
  },
  {
    id: 'name',
    accessorKey: 'name',
    header: () => t('projects.columns.name'),
    cell: ({ row }) =>
      h('div', { class: 'space-y-0.5' }, [
        h('div', { class: 'font-medium text-[var(--jl-text)]' }, row.original.name),
        h('div', { class: 'text-xs text-[var(--jl-text-subtle)]' }, row.original.department_name),
      ]),
  },
  {
    id: 'weighted_progress',
    accessorKey: 'weighted_progress',
    header: () => t('projects.columns.weightedProgress'),
    cell: ({ row }) => {
      const pct = Math.min(100, Math.max(0, Number.parseFloat(row.original.weighted_progress) || 0))
      return h('div', { class: 'flex items-center gap-2 min-w-[140px]' }, [
        h('div', { class: 'h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700' }, [
          h('div', {
            class: 'h-full bg-[var(--jl-accent)]',
            style: { width: `${pct}%` },
          }),
        ]),
        h('span', { class: 'font-mono text-xs font-semibold tabular-nums w-12 text-right' }, `${pct.toFixed(1)}%`),
      ])
    },
  },
  {
    id: 'target_end_date',
    accessorKey: 'target_end_date',
    header: () => t('projects.columns.timeline'),
    cell: ({ row }) =>
      h(
        'span',
        { class: 'font-mono text-xs text-[var(--jl-text-muted)] tabular-nums' },
        `${row.original.start_date ? row.original.start_date.slice(0, 10) : '—'} → ${row.original.target_end_date ? row.original.target_end_date.slice(0, 10) : '—'}`,
      ),
  },
  {
    id: 'status',
    accessorKey: 'status',
    header: () => t('table.columns.status'),
    cell: ({ row }) => h(UiBadge, { variant: projectStatusVariant(row.original.status) }, () => row.original.status),
  },
])

// Create Project Form
const createOpen = ref(false)
const createSubmitting = ref(false)
const createError = ref<string | null>(null)
const createSuccess = ref<string | null>(null)

const newProject = ref({
  department_id: '',
  budget_id: '',
  name: '',
  description: '',
  status: 'PLANNING' as NonNullable<CreateProjectRequest['status']>,
  start_date: new Date().toISOString().slice(0, 10),
  target_end_date: new Date(Date.now() + 60 * 86_400_000).toISOString().slice(0, 10),
  initial_phase_name: 'Phase 1 — Initiation & Procurement',
  custom_fields: {} as Record<string, unknown>,
})

async function handleCreateProject(): Promise<void> {
  createError.value = null
  const deptId = newProject.value.department_id || appStore.departments[0]?.id || ''
  if (!deptId || !newProject.value.name.trim()) {
    createError.value = t('projects.errors.required')
    return
  }

  createSubmitting.value = true
  try {
    const { data, error } = await api.POST('/api/v1/projects', {
      body: {
        department_id: deptId,
        budget_id: newProject.value.budget_id || null,
        name: newProject.value.name.trim(),
        description: newProject.value.description.trim() || null,
        status: newProject.value.status,
        start_date: newProject.value.start_date
          ? new Date(`${newProject.value.start_date}T00:00:00Z`).toISOString()
          : null,
        target_end_date: newProject.value.target_end_date
          ? new Date(`${newProject.value.target_end_date}T00:00:00Z`).toISOString()
          : null,
        custom_fields: newProject.value.custom_fields,
        phases: newProject.value.initial_phase_name.trim()
          ? [{ name: newProject.value.initial_phase_name.trim(), sort_order: 1, weight: '1.0000' }]
          : undefined,
      },
    })
    if (error || !data) {
      createError.value = extractApiError(error, t('table.error')).message
      return
    }
    createOpen.value = false
    newProject.value.name = ''
    newProject.value.description = ''
    newProject.value.custom_fields = {}
    createSuccess.value = `${data.data.project_no} — ${t('projects.messages.created')}`
    await projectsQuery.refetch()
    openProjectDrawer(data.data)
  } finally {
    createSubmitting.value = false
  }
}

// Project Drawer: Gantt + Risks + Details
const drawerOpen = ref(false)
const drawerTab = ref<DrawerTab>('gantt')
const selectedProjectId = ref<string | null>(null)
const selectedProject = ref<Project | null>(null)
const drawerBusy = ref(false)
const drawerError = ref<string | null>(null)

const ganttQuery = useQuery<ProjectGanttResponse>({
  queryKey: ['project-gantt', selectedProjectId],
  enabled: () => Boolean(drawerOpen.value && selectedProjectId.value),
  queryFn: async () => {
    const { data, error } = await api.GET('/api/v1/projects/{id}/gantt', {
      params: { path: { id: selectedProjectId.value ?? '' } },
    })
    if (error || !data) throw new Error(extractApiError(error, t('table.error')).message)
    return data
  },
})

const risksQuery = useQuery<PaginatedRiskItems>({
  queryKey: ['project-risks', selectedProjectId],
  enabled: () => Boolean(drawerOpen.value && selectedProjectId.value),
  queryFn: async () => {
    const { data, error } = await api.GET('/api/v1/projects/{id}/risks', {
      params: {
        path: { id: selectedProjectId.value ?? '' },
        query: { pageSize: 50 },
      },
    })
    if (error || !data) throw new Error(extractApiError(error, t('table.error')).message)
    return data
  },
})

const ganttData = computed(() => ganttQuery.data.value?.data ?? null)
const risksList = computed<RiskItem[]>(() => risksQuery.data.value?.data ?? [])

const ganttBounds = computed(() => {
  const phases = ganttData.value?.phases ?? []
  const spans = phases.flatMap((ph) => [
    {
      baseline_start: ph.baseline_start,
      baseline_end: ph.baseline_end,
      actual_start: ph.actual_start,
      actual_end: ph.actual_end,
    },
    ...ph.activities,
  ])
  return computeGanttBounds(
    spans,
    ganttData.value?.project.start_date,
    ganttData.value?.project.target_end_date,
  )
})

const projectEdit = ref({
  status: 'PLANNING' as Project['status'],
  custom_fields: {} as Record<string, unknown>,
})

function openProjectDrawer(project: Project): void {
  selectedProject.value = project
  selectedProjectId.value = project.id
  projectEdit.value = {
    status: project.status,
    custom_fields: (project.custom_fields as Record<string, unknown>) ?? {},
  }
  drawerTab.value = 'gantt'
  drawerError.value = null
  drawerOpen.value = true
}

function openKanbanCardProject(item: KanbanActivityItem): void {
  selectedProjectId.value = item.project_id
  selectedProject.value = null
  drawerTab.value = 'gantt'
  drawerError.value = null
  drawerOpen.value = true
}

// Add Phase & Activity inside Gantt
const newPhaseName = ref('')
const newPhaseWeight = ref('1.0000')

async function handleAddPhase(): Promise<void> {
  if (!selectedProjectId.value || !newPhaseName.value.trim()) return
  drawerBusy.value = true
  drawerError.value = null
  try {
    const nextOrder = (ganttData.value?.phases.length ?? 0) + 1
    const { error } = await api.POST('/api/v1/projects/{id}/phases', {
      params: { path: { id: selectedProjectId.value } },
      body: {
        name: newPhaseName.value.trim(),
        sort_order: nextOrder,
        weight: newPhaseWeight.value.trim() || '1.0000',
      },
    })
    if (error) {
      drawerError.value = extractApiError(error, t('table.error')).message
      return
    }
    newPhaseName.value = ''
    await ganttQuery.refetch()
    await projectsQuery.refetch()
  } finally {
    drawerBusy.value = false
  }
}

const newActivityPhaseId = ref('')
const newActivity = ref({
  name: '',
  weight: '1.0000',
  percent_complete: '0.00',
  baseline_start: new Date().toISOString().slice(0, 10),
  baseline_end: new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10),
  status: 'TODO' as NonNullable<CreateActivityForProjectRequest['status']>,
})

async function handleAddActivity(phaseId: string): Promise<void> {
  if (!selectedProjectId.value || !newActivity.value.name.trim()) return
  drawerBusy.value = true
  drawerError.value = null
  try {
    const { error } = await api.POST('/api/v1/projects/{id}/activities', {
      params: { path: { id: selectedProjectId.value } },
      body: {
        phase_id: phaseId,
        name: newActivity.value.name.trim(),
        weight: newActivity.value.weight.trim() || '1.0000',
        percent_complete: newActivity.value.percent_complete.trim() || '0.00',
        baseline_start: newActivity.value.baseline_start
          ? new Date(`${newActivity.value.baseline_start}T00:00:00Z`).toISOString()
          : null,
        baseline_end: newActivity.value.baseline_end
          ? new Date(`${newActivity.value.baseline_end}T00:00:00Z`).toISOString()
          : null,
        status: newActivity.value.status,
        sort_order: 0,
      },
    })
    if (error) {
      drawerError.value = extractApiError(error, t('table.error')).message
      return
    }
    newActivity.value.name = ''
    newActivityPhaseId.value = ''
    await ganttQuery.refetch()
    await projectsQuery.refetch()
  } finally {
    drawerBusy.value = false
  }
}

async function handleQuickActivityUpdate(
  activityId: string,
  patch: { status?: ProjectActivity['status']; percent_complete?: string },
): Promise<void> {
  if (!selectedProjectId.value) return
  drawerBusy.value = true
  try {
    await api.PATCH('/api/v1/projects/{id}/activities/{activityId}', {
      params: { path: { id: selectedProjectId.value, activityId } },
      body: patch,
    })
    await ganttQuery.refetch()
    await projectsQuery.refetch()
  } finally {
    drawerBusy.value = false
  }
}

// Risk Register Create & Update
const newRisk = ref({
  title: '',
  likelihood: 'MEDIUM' as CreateRiskItemRequest['likelihood'],
  impact: 'HIGH' as CreateRiskItemRequest['impact'],
  mitigation_plan: '',
  due_date: '',
})

async function handleAddRisk(): Promise<void> {
  if (!selectedProjectId.value || !newRisk.value.title.trim()) return
  drawerBusy.value = true
  drawerError.value = null
  try {
    const { error } = await api.POST('/api/v1/projects/{id}/risks', {
      params: { path: { id: selectedProjectId.value } },
      body: {
        title: newRisk.value.title.trim(),
        likelihood: newRisk.value.likelihood,
        impact: newRisk.value.impact,
        mitigation_plan: newRisk.value.mitigation_plan.trim() || null,
        due_date: newRisk.value.due_date
          ? new Date(`${newRisk.value.due_date}T00:00:00Z`).toISOString()
          : null,
        status: 'OPEN',
      },
    })
    if (error) {
      drawerError.value = extractApiError(error, t('table.error')).message
      return
    }
    newRisk.value.title = ''
    newRisk.value.mitigation_plan = ''
    await risksQuery.refetch()
  } finally {
    drawerBusy.value = false
  }
}

async function handleUpdateRiskStatus(riskId: string, status: RiskItem['status']): Promise<void> {
  if (!selectedProjectId.value) return
  drawerBusy.value = true
  try {
    await api.PATCH('/api/v1/projects/{id}/risks/{riskId}', {
      params: { path: { id: selectedProjectId.value, riskId } },
      body: { status },
    })
    await risksQuery.refetch()
  } finally {
    drawerBusy.value = false
  }
}

async function handleSaveProjectDetails(): Promise<void> {
  if (!selectedProjectId.value) return
  drawerBusy.value = true
  drawerError.value = null
  try {
    const { data, error } = await api.PATCH('/api/v1/projects/{id}', {
      params: { path: { id: selectedProjectId.value } },
      body: {
        status: projectEdit.value.status,
        custom_fields: projectEdit.value.custom_fields,
      },
    })
    if (error || !data) {
      drawerError.value = extractApiError(error, t('table.error')).message
      return
    }
    selectedProject.value = data.data
    await projectsQuery.refetch()
    await ganttQuery.refetch()
  } finally {
    drawerBusy.value = false
  }
}
</script>

<template>
  <div class="space-y-5">
    <!-- Header -->
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 class="text-xl font-semibold tracking-tight text-[var(--jl-text)]">
          {{ t('workspaces.projects.title') }}
        </h1>
        <p class="mt-1 text-sm text-[var(--jl-text-muted)]">
          {{ t('workspaces.projects.subtitle') }}
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <!-- Table vs Kanban Toggle -->
        <div
          class="inline-flex items-center rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-0.5 text-xs"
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

        <UiButton variant="default" size="sm" @click="createOpen = !createOpen">
          <Plus class="h-3.5 w-3.5" />
          {{ t('projects.actions.newProject') }}
        </UiButton>
      </div>
    </div>

    <div
      v-if="createSuccess"
      class="flex items-center justify-between rounded-md border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
    >
      <span class="flex items-center gap-1.5">
        <CheckCircle2 class="h-4 w-4" />
        {{ createSuccess }}
      </span>
      <button type="button" class="cursor-pointer" @click="createSuccess = null">
        <X class="h-3.5 w-3.5" />
      </button>
    </div>

    <!-- New Project Form -->
    <form
      v-if="createOpen"
      class="jl-card rounded-lg p-5 space-y-4"
      @submit.prevent="handleCreateProject"
    >
      <div class="flex items-center justify-between border-b border-[var(--jl-border)] pb-3">
        <h2 class="text-sm font-semibold">{{ t('projects.actions.newProject') }}</h2>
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
          <select v-model="newProject.department_id" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm">
            <option value="">{{ t('common.selectDefault') }}</option>
            <option v-for="d in appStore.departments" :key="d.id" :value="d.id">
              {{ d.name }} ({{ d.code }})
            </option>
          </select>
        </div>
        <div class="space-y-1 sm:col-span-2">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('projects.columns.name') }}</label>
          <UiInput v-model="newProject.name" placeholder="Cold Chain Warehouse Expansion Phase 2" />
        </div>
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('nav.budget') }}</label>
          <select v-model="newProject.budget_id" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm">
            <option value="">—</option>
            <option v-for="b in budgets" :key="b.id" :value="b.id">
              {{ b.name }} ({{ b.fiscal_year }})
            </option>
          </select>
        </div>
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('projects.fields.startDate') }}</label>
          <input v-model="newProject.start_date" type="date" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm" />
        </div>
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('projects.fields.targetEndDate') }}</label>
          <input v-model="newProject.target_end_date" type="date" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm" />
        </div>
        <div class="space-y-1 sm:col-span-2">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('projects.fields.initialPhase') }}</label>
          <UiInput v-model="newProject.initial_phase_name" />
        </div>
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('table.columns.status') }}</label>
          <select v-model="newProject.status" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm">
            <option value="PLANNING">PLANNING</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="ON_HOLD">ON_HOLD</option>
          </select>
        </div>
      </div>

      <DynamicCustomFields v-model="newProject.custom_fields" entity-type="PROJECT" />

      <div class="flex justify-end gap-2">
        <UiButton type="button" variant="outline" size="sm" @click="createOpen = false">
          {{ t('common.cancel') }}
        </UiButton>
        <UiButton type="submit" size="sm" :disabled="createSubmitting">
          {{ createSubmitting ? t('common.saving') : t('projects.actions.createProject') }}
        </UiButton>
      </div>
    </form>

    <!-- High-Density Table View -->
    <UiServerDataTable
      v-if="displayView === 'table'"
      :columns="columns"
      :data="tableRows"
      :meta="tableMeta"
      :table-query="tableQuery"
      :tabs="projectTabs"
      :is-loading="projectsQuery.isLoading.value"
      :is-error="projectsQuery.isError.value"
      @row-click="openProjectDrawer"
      @retry="projectsQuery.refetch()"
    />

    <!-- Server-Paginated Kanban Board (WBS Activities) -->
    <div v-else class="space-y-3">
      <div
        v-if="kanbanQuery.isLoading.value"
        class="jl-card rounded-lg p-8 text-center text-xs text-[var(--jl-text-subtle)]"
      >
        {{ t('table.loading') }}
      </div>

      <div v-else class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <div
          v-for="col in kanbanColumns"
          :key="col.status"
          class="jl-card flex flex-col rounded-lg overflow-hidden"
        >
          <div class="flex items-center justify-between border-b border-[var(--jl-border)] bg-[var(--jl-surface)] px-3.5 py-2.5">
            <div class="flex items-center gap-2">
              <UiBadge :variant="projectStatusVariant(col.status)">{{ col.status }}</UiBadge>
            </div>
            <span class="font-mono text-xs font-semibold tabular-nums text-[var(--jl-text-muted)]">
              {{ col.total }}
            </span>
          </div>

          <div class="flex-1 space-y-2.5 p-3">
            <div
              v-if="col.items.length === 0"
              class="rounded border border-dashed border-[var(--jl-border)] p-4 text-center text-xs text-[var(--jl-text-subtle)]"
            >
              {{ t('table.empty') }}
            </div>

            <div
              v-for="item in col.items"
              :key="item.id"
              class="rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] p-3 space-y-2 hover:border-[var(--jl-border-strong)] cursor-pointer"
              @click="openKanbanCardProject(item)"
            >
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="font-mono text-[10px] text-[var(--jl-text-subtle)]">
                    {{ item.project_no }} · {{ item.phase_name }}
                  </div>
                  <div class="text-xs font-semibold text-[var(--jl-text)] truncate">
                    {{ item.name }}
                  </div>
                </div>
                <span class="font-mono text-xs font-semibold tabular-nums text-[var(--jl-accent)]">
                  {{ item.percent_complete }}%
                </span>
              </div>

              <div class="flex items-center justify-between text-[11px] text-[var(--jl-text-subtle)] tabular-nums">
                <span>{{ item.baseline_end ? item.baseline_end.slice(0, 10) : '—' }}</span>
                <UiBadge
                  v-if="computeSlippageDays(item.baseline_end, item.actual_end, item.status) > 0"
                  variant="destructive"
                >
                  +{{ computeSlippageDays(item.baseline_end, item.actual_end, item.status) }}d
                </UiBadge>
              </div>

              <div class="flex flex-wrap gap-1 pt-1" @click.stop>
                <button
                  v-for="targetStatus in (['TODO', 'IN_PROGRESS', 'BLOCKED', 'DONE'] as const)"
                  :key="targetStatus"
                  type="button"
                  class="rounded border px-1.5 py-0.5 text-[10px] font-medium cursor-pointer"
                  :class="
                    item.status === targetStatus
                      ? 'border-[var(--jl-accent)] bg-[#B3202F]/10 text-[var(--jl-accent)]'
                      : 'border-[var(--jl-border)] text-[var(--jl-text-subtle)] hover:text-[var(--jl-text)]'
                  "
                  @click="moveKanbanActivity(item, targetStatus)"
                >
                  {{ targetStatus }}
                </button>
              </div>
            </div>
          </div>

          <div class="flex items-center justify-between border-t border-[var(--jl-border)] bg-[var(--jl-surface)]/50 px-3 py-2 text-[11px] tabular-nums">
            <span>{{ t('table.page') }} {{ col.page }} / {{ Math.max(1, col.totalPages) }}</span>
            <div class="flex items-center gap-1">
              <button
                type="button"
                class="inline-flex h-6 w-6 items-center justify-center rounded border border-[var(--jl-border)] bg-[var(--jl-card)] disabled:opacity-40 cursor-pointer"
                :disabled="col.page <= 1"
                @click="loadKanbanColumnPage(col.status, col.page - 1)"
              >
                <ChevronLeft class="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                class="inline-flex h-6 w-6 items-center justify-center rounded border border-[var(--jl-border)] bg-[var(--jl-card)] disabled:opacity-40 cursor-pointer"
                :disabled="col.page >= col.totalPages"
                @click="loadKanbanColumnPage(col.status, col.page + 1)"
              >
                <ChevronRight class="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Wide Project Workspace Drawer (Gantt + Risk Register + Custom Fields) -->
    <UiSlideOverDrawer
      :open="drawerOpen"
      :title="ganttData?.project.name ?? selectedProject?.name ?? t('drawer.title')"
      :subtitle="ganttData?.project.project_no ?? selectedProject?.project_no"
      :wide="true"
      @update:open="drawerOpen = $event"
    >
      <template #header-actions>
        <UiBadge
          v-if="ganttData || selectedProject"
          :variant="projectStatusVariant((ganttData?.project ?? selectedProject)!.status)"
        >
          {{ (ganttData?.project ?? selectedProject)!.status }}
        </UiBadge>
      </template>

      <template #metadata>
        <div
          v-if="drawerError"
          class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
        >
          {{ drawerError }}
        </div>

        <!-- Drawer Section Switcher -->
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--jl-border)] pb-3">
          <div class="flex items-center gap-1.5">
            <button
              type="button"
              class="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium cursor-pointer"
              :class="
                drawerTab === 'gantt'
                  ? 'border-[var(--jl-accent)] bg-[#B3202F]/10 text-[var(--jl-accent)]'
                  : 'border-[var(--jl-border)] text-[var(--jl-text-muted)]'
              "
              @click="drawerTab = 'gantt'"
            >
              <GanttChartSquare class="h-3.5 w-3.5" />
              {{ t('projects.tabs.gantt') }}
            </button>
            <button
              type="button"
              class="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium cursor-pointer"
              :class="
                drawerTab === 'risks'
                  ? 'border-[var(--jl-accent)] bg-[#B3202F]/10 text-[var(--jl-accent)]'
                  : 'border-[var(--jl-border)] text-[var(--jl-text-muted)]'
              "
              @click="drawerTab = 'risks'"
            >
              <ShieldAlert class="h-3.5 w-3.5" />
              {{ t('projects.tabs.risks') }} ({{ risksList.length }})
            </button>
            <button
              type="button"
              class="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium cursor-pointer"
              :class="
                drawerTab === 'details'
                  ? 'border-[var(--jl-accent)] bg-[#B3202F]/10 text-[var(--jl-accent)]'
                  : 'border-[var(--jl-border)] text-[var(--jl-text-muted)]'
              "
              @click="drawerTab = 'details'"
            >
              {{ t('projects.tabs.details') }}
            </button>
          </div>

          <div v-if="ganttData" class="flex items-center gap-2 text-xs tabular-nums">
            <span class="text-[var(--jl-text-subtle)]">{{ t('projects.columns.weightedProgress') }}:</span>
            <span class="font-mono font-bold text-[var(--jl-accent)]">{{ ganttData.weighted_progress }}%</span>
          </div>
        </div>

        <!-- TAB 1: Interactive Gantt / Timeline View -->
        <div v-if="drawerTab === 'gantt'" class="space-y-4">
          <div v-if="ganttQuery.isLoading.value" class="text-xs text-[var(--jl-text-subtle)]">
            {{ t('table.loading') }}
          </div>

          <template v-else-if="ganttData">
            <!-- Legend + Date Span -->
            <div class="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] px-3 py-2 text-[11px]">
              <div class="flex items-center gap-4">
                <span class="inline-flex items-center gap-1.5">
                  <span class="h-2.5 w-4 rounded-sm bg-slate-400" />
                  {{ t('projects.gantt.baselineBar') }}
                </span>
                <span class="inline-flex items-center gap-1.5">
                  <span class="h-2.5 w-4 rounded-sm bg-[var(--jl-accent)]" />
                  {{ t('projects.gantt.actualBar') }}
                </span>
              </div>
              <span class="font-mono tabular-nums text-[var(--jl-text-subtle)]">
                {{ new Date(ganttBounds.minMs).toISOString().slice(0, 10) }} →
                {{ new Date(ganttBounds.maxMs).toISOString().slice(0, 10) }}
                ({{ ganttBounds.totalDays }}d)
              </span>
            </div>

            <!-- WBS Phases & Activities Timeline -->
            <div class="space-y-3">
              <div
                v-for="phase in ganttData.phases"
                :key="phase.id"
                class="rounded-md border border-[var(--jl-border)] overflow-hidden"
              >
                <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--jl-border)] bg-[var(--jl-surface)] px-3.5 py-2">
                  <div class="flex items-center gap-2">
                    <span class="text-xs font-semibold text-[var(--jl-text)]">{{ phase.name }}</span>
                    <UiBadge variant="default">w={{ phase.weight }}</UiBadge>
                  </div>
                  <div class="flex items-center gap-2">
                    <span class="font-mono text-xs font-semibold tabular-nums text-[var(--jl-accent)]">
                      {{ phase.weighted_progress }}%
                    </span>
                    <UiButton
                      size="sm"
                      variant="outline"
                      @click="newActivityPhaseId = newActivityPhaseId === phase.id ? '' : phase.id"
                    >
                      <Plus class="h-3 w-3" />
                      {{ t('projects.gantt.addActivity') }}
                    </UiButton>
                  </div>
                </div>

                <!-- Inline Add Activity for this Phase -->
                <div
                  v-if="newActivityPhaseId === phase.id"
                  class="grid grid-cols-1 gap-2 border-b border-[var(--jl-border)] bg-[var(--jl-surface)]/40 p-3 sm:grid-cols-6"
                >
                  <UiInput
                    v-model="newActivity.name"
                    :placeholder="t('projects.gantt.activityNamePlaceholder')"
                    class="sm:col-span-2"
                  />
                  <UiInput v-model="newActivity.weight" placeholder="Weight" class="font-mono tabular-nums" />
                  <input v-model="newActivity.baseline_start" type="date" class="h-9 rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-2 text-xs" />
                  <input v-model="newActivity.baseline_end" type="date" class="h-9 rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-2 text-xs" />
                  <UiButton size="sm" :disabled="drawerBusy" @click="handleAddActivity(phase.id)">
                    {{ t('projects.gantt.saveActivity') }}
                  </UiButton>
                </div>

                <!-- Activities Rows with Gantt Bars -->
                <div class="divide-y divide-[var(--jl-border)]">
                  <div
                    v-if="phase.activities.length === 0"
                    class="px-4 py-3 text-xs text-[var(--jl-text-subtle)]"
                  >
                    {{ t('projects.gantt.noActivities') }}
                  </div>

                  <div
                    v-for="act in phase.activities"
                    :key="act.id"
                    class="grid grid-cols-1 gap-3 px-3.5 py-2.5 lg:grid-cols-12 lg:items-center"
                  >
                    <div class="lg:col-span-5 space-y-1">
                      <div class="flex items-center justify-between gap-2">
                        <span class="text-xs font-medium text-[var(--jl-text)]">{{ act.name }}</span>
                        <div class="flex items-center gap-1.5">
                          <UiBadge
                            v-if="computeSlippageDays(act.baseline_end, act.actual_end, act.status) > 0"
                            variant="destructive"
                          >
                            +{{ computeSlippageDays(act.baseline_end, act.actual_end, act.status) }}d {{ t('projects.gantt.slip') }}
                          </UiBadge>
                          <UiBadge :variant="projectStatusVariant(act.status)">{{ act.status }}</UiBadge>
                        </div>
                      </div>
                      <div class="flex items-center gap-2 text-[11px] text-[var(--jl-text-subtle)] tabular-nums">
                        <span>w={{ act.weight }}</span>
                        <span>·</span>
                        <span class="font-mono font-semibold text-[var(--jl-text)]">{{ act.percent_complete }}%</span>
                        <select
                          :value="act.status"
                          class="ml-auto h-6 rounded border border-[var(--jl-border)] bg-[var(--jl-card)] px-1 text-[10px]"
                          @change="
                            handleQuickActivityUpdate(act.id, {
                              status: ($event.target as HTMLSelectElement).value as ProjectActivity['status'],
                              percent_complete:
                                ($event.target as HTMLSelectElement).value === 'DONE' ? '100.00' : act.percent_complete,
                            })
                          "
                        >
                          <option value="TODO">TODO</option>
                          <option value="IN_PROGRESS">IN_PROGRESS</option>
                          <option value="BLOCKED">BLOCKED</option>
                          <option value="DONE">DONE</option>
                        </select>
                      </div>
                    </div>

                    <!-- Dual Baseline vs Actual Gantt Track -->
                    <div class="lg:col-span-7 space-y-1">
                      <div class="relative h-5 w-full rounded bg-[var(--jl-surface)] border border-[var(--jl-border)]">
                        <div
                          v-if="computeBarPercent(act.baseline_start, act.baseline_end, ganttBounds.minMs, ganttBounds.maxMs)"
                          class="absolute top-0.5 h-1.5 rounded-sm bg-slate-400/80"
                          :style="{
                            left: `${computeBarPercent(act.baseline_start, act.baseline_end, ganttBounds.minMs, ganttBounds.maxMs)!.leftPct}%`,
                            width: `${computeBarPercent(act.baseline_start, act.baseline_end, ganttBounds.minMs, ganttBounds.maxMs)!.widthPct}%`,
                          }"
                        />
                        <div
                          v-if="computeBarPercent(act.actual_start ?? act.baseline_start, act.actual_end ?? act.baseline_end, ganttBounds.minMs, ganttBounds.maxMs)"
                          class="absolute bottom-0.5 h-2 rounded-sm"
                          :class="act.status === 'DONE' ? 'bg-emerald-600' : 'bg-[var(--jl-accent)]'"
                          :style="{
                            left: `${computeBarPercent(act.actual_start ?? act.baseline_start, act.actual_end ?? act.baseline_end, ganttBounds.minMs, ganttBounds.maxMs)!.leftPct}%`,
                            width: `${computeBarPercent(act.actual_start ?? act.baseline_start, act.actual_end ?? act.baseline_end, ganttBounds.minMs, ganttBounds.maxMs)!.widthPct}%`,
                          }"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <!-- Add New WBS Phase -->
            <div class="flex flex-wrap items-center gap-2 rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-3">
              <UiInput
                v-model="newPhaseName"
                :placeholder="t('projects.gantt.phaseNamePlaceholder')"
                class="flex-1 min-w-[200px]"
              />
              <UiInput v-model="newPhaseWeight" class="w-28 font-mono tabular-nums" placeholder="1.0000" />
              <UiButton size="sm" variant="outline" :disabled="drawerBusy || !newPhaseName.trim()" @click="handleAddPhase">
                <Plus class="h-3.5 w-3.5" />
                {{ t('projects.gantt.addPhase') }}
              </UiButton>
            </div>
          </template>
        </div>

        <!-- TAB 2: Project Risk Register -->
        <div v-else-if="drawerTab === 'risks'" class="space-y-4">
          <div class="grid grid-cols-1 gap-2 rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-3 sm:grid-cols-6">
            <UiInput
              v-model="newRisk.title"
              :placeholder="t('projects.risks.titlePlaceholder')"
              class="sm:col-span-2"
            />
            <select v-model="newRisk.likelihood" class="h-9 rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-2 text-xs">
              <option value="LOW">L: LOW</option>
              <option value="MEDIUM">L: MEDIUM</option>
              <option value="HIGH">L: HIGH</option>
              <option value="CRITICAL">L: CRITICAL</option>
            </select>
            <select v-model="newRisk.impact" class="h-9 rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-2 text-xs">
              <option value="LOW">I: LOW</option>
              <option value="MEDIUM">I: MEDIUM</option>
              <option value="HIGH">I: HIGH</option>
              <option value="CRITICAL">I: CRITICAL</option>
            </select>
            <input v-model="newRisk.due_date" type="date" class="h-9 rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-2 text-xs" />
            <UiButton size="sm" :disabled="drawerBusy || !newRisk.title.trim()" @click="handleAddRisk">
              <Plus class="h-3.5 w-3.5" />
              {{ t('projects.risks.addRisk') }}
            </UiButton>
            <UiInput
              v-model="newRisk.mitigation_plan"
              :placeholder="t('projects.risks.mitigationPlaceholder')"
              class="sm:col-span-6"
            />
          </div>

          <div class="overflow-x-auto rounded-md border border-[var(--jl-border)]">
            <table class="w-full border-collapse text-left text-xs">
              <thead class="border-b border-[var(--jl-border)] bg-[var(--jl-surface)] text-[11px] font-semibold uppercase text-[var(--jl-text-muted)]">
                <tr>
                  <th class="px-3 py-2">{{ t('projects.risks.riskTitle') }}</th>
                  <th class="px-3 py-2">{{ t('projects.risks.exposure') }}</th>
                  <th class="px-3 py-2">{{ t('projects.risks.dueDate') }}</th>
                  <th class="px-3 py-2">{{ t('table.columns.status') }}</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[var(--jl-border)]">
                <tr v-if="risksList.length === 0">
                  <td colspan="4" class="px-4 py-6 text-center text-[var(--jl-text-subtle)]">
                    {{ t('projects.risks.empty') }}
                  </td>
                </tr>
                <tr v-for="risk in risksList" :key="risk.id">
                  <td class="px-3 py-2.5">
                    <div class="font-medium text-[var(--jl-text)]">{{ risk.title }}</div>
                    <div v-if="risk.mitigation_plan" class="text-[11px] text-[var(--jl-text-subtle)]">
                      {{ risk.mitigation_plan }}
                    </div>
                  </td>
                  <td class="px-3 py-2.5">
                    <div class="flex items-center gap-1.5">
                      <UiBadge :variant="computeRiskExposure(risk.likelihood, risk.impact).badgeVariant">
                        {{ computeRiskExposure(risk.likelihood, risk.impact).score }}/16 ·
                        {{ computeRiskExposure(risk.likelihood, risk.impact).level }}
                      </UiBadge>
                    </div>
                  </td>
                  <td class="px-3 py-2.5 font-mono tabular-nums">
                    {{ risk.due_date ? risk.due_date.slice(0, 10) : '—' }}
                  </td>
                  <td class="px-3 py-2.5">
                    <select
                      :value="risk.status"
                      class="h-7 rounded border border-[var(--jl-border)] bg-[var(--jl-card)] px-1.5 text-xs"
                      @change="handleUpdateRiskStatus(risk.id, ($event.target as HTMLSelectElement).value as RiskItem['status'])"
                    >
                      <option value="OPEN">OPEN</option>
                      <option value="MITIGATING">MITIGATING</option>
                      <option value="CLOSED">CLOSED</option>
                    </select>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- TAB 3: Project Metadata & Dynamic Custom Fields -->
        <div v-else class="space-y-4">
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('table.columns.status') }}</label>
            <select v-model="projectEdit.status" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm">
              <option value="PLANNING">PLANNING</option>
              <option value="ACTIVE">ACTIVE</option>
              <option value="ON_HOLD">ON_HOLD</option>
              <option value="COMPLETED">COMPLETED</option>
              <option value="CANCELLED">CANCELLED</option>
            </select>
          </div>
          <DynamicCustomFields v-model="projectEdit.custom_fields" entity-type="PROJECT" />
          <div class="flex justify-end">
            <UiButton size="sm" :disabled="drawerBusy" @click="handleSaveProjectDetails">
              {{ drawerBusy ? t('common.saving') : t('projects.actions.saveDetails') }}
            </UiButton>
          </div>
        </div>
      </template>
    </UiSlideOverDrawer>
  </div>
</template>
