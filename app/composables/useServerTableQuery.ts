import { computed, type ComputedRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'

export type SortDirection = 'asc' | 'desc'

export interface ServerTableState {
  tab: string
  dept: string
  q: string
  page: number
  pageSize: number
  sortBy: string
  sortDir: SortDirection
}

export interface ServerTableDefaults {
  tab?: string
  dept?: string
  q?: string
  page?: number
  pageSize?: number
  sortBy?: string
  sortDir?: SortDirection
}

const DEFAULT_PAGE = 1
const DEFAULT_PAGE_SIZE = 20
const MAX_PAGE_SIZE = 100

function readSingleQueryValue(value: unknown): string | undefined {
  if (typeof value === 'string') return value
  if (Array.isArray(value) && typeof value[0] === 'string') return value[0]
  return undefined
}

function parsePositiveInt(value: unknown, fallback: number, max?: number): number {
  const raw = readSingleQueryValue(value)
  if (!raw) return fallback
  const parsed = Number.parseInt(raw, 10)
  if (!Number.isFinite(parsed) || parsed < 1) return fallback
  if (max !== undefined && parsed > max) return max
  return parsed
}

export function parseTableQuery(
  query: Record<string, unknown>,
  defaults: ServerTableDefaults = {},
): ServerTableState {
  const rawSortDir = readSingleQueryValue(query.sortDir)
  const sortDir: SortDirection =
    rawSortDir === 'asc' || rawSortDir === 'desc'
      ? rawSortDir
      : (defaults.sortDir ?? 'asc')

  return {
    tab: readSingleQueryValue(query.tab) ?? defaults.tab ?? 'all',
    dept: readSingleQueryValue(query.dept) ?? defaults.dept ?? 'all',
    q: readSingleQueryValue(query.q) ?? defaults.q ?? '',
    page: parsePositiveInt(query.page, defaults.page ?? DEFAULT_PAGE),
    pageSize: parsePositiveInt(
      query.pageSize,
      defaults.pageSize ?? DEFAULT_PAGE_SIZE,
      MAX_PAGE_SIZE,
    ),
    sortBy: readSingleQueryValue(query.sortBy) ?? defaults.sortBy ?? 'code',
    sortDir,
  }
}

export function serializeTableQuery(state: ServerTableState): Record<string, string> {
  return {
    tab: state.tab,
    dept: state.dept,
    q: state.q,
    page: String(state.page),
    pageSize: String(state.pageSize),
    sortBy: state.sortBy,
    sortDir: state.sortDir,
  }
}

export function extractPresetPatch(
  raw: Record<string, unknown> | null | undefined,
): Partial<ServerTableState> {
  if (!raw || typeof raw !== 'object') return {}
  const patch: Partial<ServerTableState> = {}
  if (typeof raw.tab === 'string' && raw.tab.length > 0) patch.tab = raw.tab
  if (typeof raw.dept === 'string' && raw.dept.length > 0) patch.dept = raw.dept
  if (typeof raw.q === 'string') patch.q = raw.q
  if (typeof raw.sortBy === 'string' && raw.sortBy.length > 0) patch.sortBy = raw.sortBy
  if (raw.sortDir === 'asc' || raw.sortDir === 'desc') patch.sortDir = raw.sortDir
  const rawPageSize =
    typeof raw.pageSize === 'number'
      ? raw.pageSize
      : typeof raw.pageSize === 'string'
        ? Number.parseInt(raw.pageSize, 10)
        : Number.NaN
  if (Number.isFinite(rawPageSize) && rawPageSize >= 1) {
    patch.pageSize = Math.min(MAX_PAGE_SIZE, rawPageSize)
  }
  return patch
}

export interface UseServerTableQueryResult {
  state: ComputedRef<ServerTableState>
  apiQueryParams: ComputedRef<Record<string, string>>
  updateQuery: (patch: Partial<ServerTableState>, options?: { resetPage?: boolean }) => Promise<void>
  setSearch: (q: string) => Promise<void>
  setPage: (page: number) => Promise<void>
  setPageSize: (pageSize: number) => Promise<void>
  setSort: (sortBy: string, sortDir: SortDirection) => Promise<void>
  setDepartment: (dept: string) => Promise<void>
  setTab: (tab: string) => Promise<void>
  resetFilters: () => Promise<void>
}

export function useServerTableQuery(
  defaults: ServerTableDefaults = {},
): UseServerTableQueryResult {
  const route = useRoute()
  const router = useRouter()

  const state = computed<ServerTableState>(() =>
    parseTableQuery(route.query as Record<string, unknown>, defaults),
  )

  const apiQueryParams = computed<Record<string, string>>(() =>
    serializeTableQuery(state.value),
  )

  async function updateQuery(
    patch: Partial<ServerTableState>,
    options: { resetPage?: boolean } = {},
  ): Promise<void> {
    const next: ServerTableState = {
      ...state.value,
      ...patch,
      page: options.resetPage ? 1 : (patch.page ?? state.value.page),
    }
    await router.replace({
      query: {
        ...route.query,
        ...serializeTableQuery(next),
      },
    })
  }

  async function setSearch(q: string): Promise<void> {
    await updateQuery({ q }, { resetPage: true })
  }

  async function setPage(page: number): Promise<void> {
    await updateQuery({ page: Math.max(1, page) })
  }

  async function setPageSize(pageSize: number): Promise<void> {
    await updateQuery({ pageSize }, { resetPage: true })
  }

  async function setSort(sortBy: string, sortDir: SortDirection): Promise<void> {
    await updateQuery({ sortBy, sortDir }, { resetPage: true })
  }

  async function setDepartment(dept: string): Promise<void> {
    await updateQuery({ dept }, { resetPage: true })
  }

  async function setTab(tab: string): Promise<void> {
    await updateQuery({ tab }, { resetPage: true })
  }

  async function resetFilters(): Promise<void> {
    const initial = parseTableQuery({}, defaults)
    await router.replace({
      query: serializeTableQuery(initial),
    })
  }

  return {
    state,
    apiQueryParams,
    updateQuery,
    setSearch,
    setPage,
    setPageSize,
    setSort,
    setDepartment,
    setTab,
    resetFilters,
  }
}
