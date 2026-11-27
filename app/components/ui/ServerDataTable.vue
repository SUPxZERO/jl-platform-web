<script setup lang="ts" generic="TData extends object">
import { computed, ref, watch } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import {
  FlexRender,
  getCoreRowModel,
  useVueTable,
  type ColumnDef,
} from '@tanstack/vue-table'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BookmarkPlus,
  ChevronLeft,
  ChevronRight,
  Eye,
  RotateCcw,
  Search,
  X,
} from 'lucide-vue-next'
import {
  extractPresetPatch,
  type ServerTableState,
  type UseServerTableQueryResult,
} from '~/composables/useServerTableQuery'
import {
  useApiClient,
  type FilterPresetListResponse,
  type SavedFilterPreset,
} from '~/composables/useApiClient'
import { useAppStore } from '~/stores/app'

export interface ServerTableMeta {
  page: number
  pageSize: number
  total: number
  totalPages: number
  tabCounts?: Record<string, number>
  aggregates?: Record<string, number | string>
}

export interface ServerTableTab {
  id: string
  label: string
  countKey?: string
}

export interface ServerTablePreset {
  id: string
  label: string
  patch: Partial<ServerTableState>
}

interface Props {
  columns: ColumnDef<TData, unknown>[]
  data: TData[]
  meta: ServerTableMeta
  tableQuery: UseServerTableQueryResult
  isLoading?: boolean
  isError?: boolean
  searchPlaceholder?: string
  tabs?: ServerTableTab[]
  presets?: ServerTablePreset[]
  pageKey?: string
}

const props = withDefaults(defineProps<Props>(), {
  isLoading: false,
  isError: false,
  searchPlaceholder: undefined,
  tabs: undefined,
  presets: undefined,
  pageKey: undefined,
})

const emit = defineEmits<{
  'row-click': [row: TData]
  retry: []
}>()

const { t } = useI18n()
const api = useApiClient()
const appStore = useAppStore()

const savedPresetsQuery = useQuery<FilterPresetListResponse>({
  queryKey: ['filter-presets', () => props.pageKey ?? '', () => appStore.activeCompanyId],
  enabled: () => Boolean(props.pageKey),
  queryFn: async () => {
    const { data, error } = await api.GET('/api/v1/filter-presets', {
      params: { query: { page_key: props.pageKey } },
    })
    if (error || !data) {
      return { data: [] }
    }
    return data
  },
})

const savedPresets = computed<SavedFilterPreset[]>(() => savedPresetsQuery.data.value?.data ?? [])
const savePresetOpen = ref(false)
const savePresetName = ref('')
const savePresetShared = ref(false)
const savePresetBusy = ref(false)

async function handleSavePreset(): Promise<void> {
  if (!props.pageKey || !savePresetName.value.trim()) return
  savePresetBusy.value = true
  try {
    const { error } = await api.POST('/api/v1/filter-presets', {
      body: {
        page_key: props.pageKey,
        name: savePresetName.value.trim(),
        query_params_json: {
          tab: props.tableQuery.state.value.tab,
          dept: props.tableQuery.state.value.dept,
          q: props.tableQuery.state.value.q,
          sortBy: props.tableQuery.state.value.sortBy,
          sortDir: props.tableQuery.state.value.sortDir,
          pageSize: props.tableQuery.state.value.pageSize,
        },
        is_shared: savePresetShared.value,
      },
    })
    if (!error) {
      savePresetName.value = ''
      savePresetShared.value = false
      savePresetOpen.value = false
      await savedPresetsQuery.refetch()
    }
  } finally {
    savePresetBusy.value = false
  }
}

async function handleDeletePreset(presetId: string): Promise<void> {
  savePresetBusy.value = true
  try {
    await api.DELETE('/api/v1/filter-presets/{id}', {
      params: { path: { id: presetId } },
    })
    await savedPresetsQuery.refetch()
  } finally {
    savePresetBusy.value = false
  }
}

function applySavedPreset(preset: SavedFilterPreset): void {
  const patch = extractPresetPatch(preset.query_params_json)
  void props.tableQuery.updateQuery(patch, { resetPage: true })
}

const localSearch = ref(props.tableQuery.state.value.q)
let searchTimer: ReturnType<typeof setTimeout> | undefined

watch(
  () => props.tableQuery.state.value.q,
  (nextQ) => {
    if (nextQ !== localSearch.value) {
      localSearch.value = nextQ
    }
  },
)

function handleSearchInput(val: string): void {
  localSearch.value = val
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    void props.tableQuery.setSearch(val.trim())
  }, 250)
}

const table = useVueTable({
  get data() {
    return props.data
  },
  get columns() {
    return props.columns
  },
  getCoreRowModel: getCoreRowModel(),
  manualPagination: true,
  manualSorting: true,
  manualFiltering: true,
  get pageCount() {
    return Math.max(1, props.meta.totalPages)
  },
})

function handleColumnSort(columnId: string, canSort: boolean): void {
  if (!canSort) return
  const currentSortBy = props.tableQuery.state.value.sortBy
  const currentSortDir = props.tableQuery.state.value.sortDir
  const nextDir =
    currentSortBy === columnId && currentSortDir === 'asc' ? 'desc' : 'asc'
  void props.tableQuery.setSort(columnId, nextDir)
}

function handlePageSizeChange(event: Event): void {
  const target = event.target as HTMLSelectElement
  const nextSize = Number.parseInt(target.value, 10)
  if (Number.isFinite(nextSize)) {
    void props.tableQuery.setPageSize(nextSize)
  }
}

function getTabCount(tab: ServerTableTab): number | undefined {
  const key = tab.countKey ?? tab.id
  const value = props.meta.tabCounts?.[key]
  return typeof value === 'number' ? value : undefined
}

function isPresetActive(patch: Partial<ServerTableState>): boolean {
  const current = props.tableQuery.state.value
  const entries = Object.entries(patch) as Array<
    [keyof ServerTableState, ServerTableState[keyof ServerTableState]]
  >
  if (entries.length === 0) return false
  return entries.every(([key, value]) => current[key] === value)
}

const totalColumnCount = computed(() => props.columns.length + 1)

const rangeStart = computed(() => {
  if (props.meta.total === 0) return 0
  return (props.meta.page - 1) * props.meta.pageSize + 1
})

const rangeEnd = computed(() => {
  if (props.meta.total === 0) return 0
  return Math.min(props.meta.page * props.meta.pageSize, props.meta.total)
})
</script>

<template>
  <div class="jl-card rounded-lg overflow-hidden">
    <div
      v-if="props.tabs && props.tabs.length > 0"
      role="tablist"
      class="flex flex-wrap items-center gap-1 border-b border-[var(--jl-border)] bg-[var(--jl-surface)]/60 px-4 pt-1.5"
    >
      <button
        v-for="tab in props.tabs"
        :key="tab.id"
        type="button"
        role="tab"
        :aria-selected="props.tableQuery.state.value.tab === tab.id"
        class="-mb-px inline-flex items-center gap-2 border-b-2 px-3 py-2 text-xs font-medium transition-colors cursor-pointer"
        :class="
          props.tableQuery.state.value.tab === tab.id
            ? 'border-[var(--jl-accent)] text-[var(--jl-text)]'
            : 'border-transparent text-[var(--jl-text-muted)] hover:border-[var(--jl-border-strong)] hover:text-[var(--jl-text)]'
        "
        @click="props.tableQuery.setTab(tab.id)"
      >
        <span>{{ tab.label }}</span>
        <span
          v-if="getTabCount(tab) !== undefined"
          class="rounded border border-[var(--jl-border)] bg-[var(--jl-card)] px-1.5 py-0.5 text-[11px] leading-none font-medium text-[var(--jl-text-muted)] tabular-nums"
        >
          {{ getTabCount(tab) }}
        </span>
      </button>
    </div>

    <div
      class="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--jl-border)] px-4 py-3"
    >
      <div class="relative w-full max-w-sm">
        <Search
          class="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[var(--jl-text-subtle)]"
        />
        <UiInput
          :model-value="localSearch"
          :placeholder="props.searchPlaceholder ?? t('table.searchPlaceholder')"
          class="pl-8"
          @update:model-value="handleSearchInput"
        />
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <slot name="toolbar-actions" />
        <UiButton
          variant="outline"
          size="sm"
          @click="props.tableQuery.resetFilters()"
        >
          <RotateCcw class="h-3.5 w-3.5" />
          {{ t('table.clearFilters') }}
        </UiButton>
      </div>
    </div>

    <div
      v-if="(props.presets && props.presets.length > 0) || Boolean(props.pageKey)"
      class="flex flex-wrap items-center gap-1.5 border-b border-[var(--jl-border)] bg-[var(--jl-surface)]/40 px-4 py-2"
    >
      <span class="mr-1 text-[11px] font-medium uppercase tracking-wide text-[var(--jl-text-subtle)]">
        {{ t('table.presets.label') }}
      </span>
      <button
        v-for="preset in props.presets ?? []"
        :key="preset.id"
        type="button"
        class="inline-flex items-center rounded border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer"
        :class="
          isPresetActive(preset.patch)
            ? 'border-[var(--jl-accent)] bg-[var(--jl-accent)]/10 text-[var(--jl-accent)]'
            : 'border-[var(--jl-border)] bg-[var(--jl-card)] text-[var(--jl-text-muted)] hover:border-[var(--jl-border-strong)] hover:text-[var(--jl-text)]'
        "
        @click="props.tableQuery.updateQuery(preset.patch, { resetPage: true })"
      >
        {{ preset.label }}
      </button>

      <div
        v-for="saved in savedPresets"
        :key="saved.id"
        class="inline-flex items-center rounded border transition-colors"
        :class="
          isPresetActive(extractPresetPatch(saved.query_params_json))
            ? 'border-[var(--jl-accent)] bg-[var(--jl-accent)]/10 text-[var(--jl-accent)]'
            : 'border-[var(--jl-border)] bg-[var(--jl-card)] text-[var(--jl-text-muted)] hover:border-[var(--jl-border-strong)]'
        "
      >
        <button
          type="button"
          class="px-2.5 py-1 text-xs font-medium cursor-pointer"
          @click="applySavedPreset(saved)"
        >
          {{ saved.name }}
        </button>
        <button
          type="button"
          class="pr-1.5 text-[var(--jl-text-subtle)] hover:text-red-600 cursor-pointer"
          :aria-label="t('table.presets.delete')"
          :disabled="savePresetBusy"
          @click.stop="handleDeletePreset(saved.id)"
        >
          <X class="h-3 w-3" />
        </button>
      </div>

      <template v-if="props.pageKey">
        <button
          v-if="!savePresetOpen"
          type="button"
          class="inline-flex items-center gap-1 rounded border border-dashed border-[var(--jl-border-strong)] bg-[var(--jl-card)] px-2 py-1 text-xs font-medium text-[var(--jl-text-muted)] hover:text-[var(--jl-text)] cursor-pointer"
          @click="savePresetOpen = true"
        >
          <BookmarkPlus class="h-3 w-3" />
          {{ t('table.presets.saveView') }}
        </button>

        <form
          v-else
          class="inline-flex flex-wrap items-center gap-1.5"
          @submit.prevent="handleSavePreset"
        >
          <input
            v-model="savePresetName"
            type="text"
            :placeholder="t('table.presets.namePlaceholder')"
            class="h-7 w-36 rounded border border-[var(--jl-border)] bg-[var(--jl-card)] px-2 text-xs text-[var(--jl-text)]"
          />
          <label class="inline-flex items-center gap-1 text-[11px] text-[var(--jl-text-muted)]">
            <input v-model="savePresetShared" type="checkbox" />
            {{ t('table.presets.shared') }}
          </label>
          <UiButton type="submit" size="sm" :disabled="savePresetBusy || !savePresetName.trim()">
            {{ t('table.presets.saveButton') }}
          </UiButton>
          <button
            type="button"
            class="inline-flex h-7 w-7 items-center justify-center rounded border border-[var(--jl-border)] text-[var(--jl-text-subtle)] cursor-pointer"
            @click="savePresetOpen = false"
          >
            <X class="h-3 w-3" />
          </button>
        </form>
      </template>
    </div>

    <div class="max-h-[640px] overflow-auto">
      <table class="w-full border-collapse text-left text-sm">
        <thead
          class="sticky top-0 z-10 border-b border-[var(--jl-border)] bg-[var(--jl-surface-elevated)] text-xs font-semibold uppercase tracking-wide text-[var(--jl-text-muted)]"
        >
          <tr v-for="headerGroup in table.getHeaderGroups()" :key="headerGroup.id">
            <th
              v-for="header in headerGroup.headers"
              :key="header.id"
              class="whitespace-nowrap px-4 py-2.5 select-none"
              :class="
                header.column.columnDef.enableSorting !== false
                  ? 'cursor-pointer hover:text-[var(--jl-text)]'
                  : ''
              "
              @click="
                handleColumnSort(
                  header.column.id,
                  header.column.columnDef.enableSorting !== false,
                )
              "
            >
              <div class="inline-flex items-center gap-1.5">
                <FlexRender
                  v-if="!header.isPlaceholder"
                  :render="header.column.columnDef.header"
                  :props="header.getContext()"
                />
                <template v-if="header.column.columnDef.enableSorting !== false">
                  <ArrowUp
                    v-if="
                      props.tableQuery.state.value.sortBy === header.column.id &&
                      props.tableQuery.state.value.sortDir === 'asc'
                    "
                    class="h-3.5 w-3.5 text-[var(--jl-accent)]"
                  />
                  <ArrowDown
                    v-else-if="
                      props.tableQuery.state.value.sortBy === header.column.id &&
                      props.tableQuery.state.value.sortDir === 'desc'
                    "
                    class="h-3.5 w-3.5 text-[var(--jl-accent)]"
                  />
                  <ArrowUpDown v-else class="h-3.5 w-3.5 opacity-40" />
                </template>
              </div>
            </th>
            <th
              scope="col"
              class="sticky right-0 z-20 whitespace-nowrap border-l border-[var(--jl-border)] bg-[var(--jl-surface-elevated)] px-4 py-2.5 text-right select-none"
            >
              {{ t('table.actions') }}
            </th>
          </tr>
        </thead>

        <tbody class="divide-y divide-[var(--jl-border)]">
          <tr v-if="props.isLoading">
            <td
              :colspan="totalColumnCount"
              class="px-4 py-10 text-center text-xs text-[var(--jl-text-subtle)]"
            >
              {{ t('table.loading') }}
            </td>
          </tr>

          <tr v-else-if="props.isError">
            <td
              :colspan="totalColumnCount"
              class="px-4 py-10 text-center text-xs text-red-600 dark:text-red-400"
            >
              <div class="flex flex-col items-center gap-2">
                <span>{{ t('table.error') }}</span>
                <UiButton size="sm" variant="outline" @click="emit('retry')">
                  {{ t('table.retry') }}
                </UiButton>
              </div>
            </td>
          </tr>

          <tr v-else-if="table.getRowModel().rows.length === 0">
            <td
              :colspan="totalColumnCount"
              class="px-4 py-10 text-center text-xs text-[var(--jl-text-subtle)]"
            >
              {{ t('table.empty') }}
            </td>
          </tr>

          <tr
            v-for="row in table.getRowModel().rows"
            v-else
            :key="row.id"
            class="group transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer"
            @click="emit('row-click', row.original)"
          >
            <td
              v-for="cell in row.getVisibleCells()"
              :key="cell.id"
              class="whitespace-nowrap px-4 py-2.5 text-sm"
            >
              <FlexRender
                :render="cell.column.columnDef.cell"
                :props="cell.getContext()"
              />
            </td>
            <td
              class="sticky right-0 z-[1] whitespace-nowrap border-l border-[var(--jl-border)] bg-[var(--jl-card)] px-4 py-2 text-right transition-colors group-hover:bg-slate-50 dark:group-hover:bg-slate-800/60"
            >
              <UiButton
                size="sm"
                variant="ghost"
                class="h-7 px-2 text-xs font-medium text-[var(--jl-accent)] hover:bg-[var(--jl-accent)]/10 hover:text-[var(--jl-accent)]"
                @click.stop="emit('row-click', row.original)"
              >
                <Eye class="h-3.5 w-3.5" />
                {{ t('table.inspect') }}
              </UiButton>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div
      class="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--jl-border)] px-4 py-2.5 text-xs text-[var(--jl-text-muted)]"
    >
      <div class="tabular-nums">
        {{ t('table.showing') }} {{ rangeStart }}–{{ rangeEnd }} {{ t('table.of') }}
        {{ props.meta.total }}
      </div>

      <div class="flex items-center gap-3">
        <label class="inline-flex items-center gap-1.5">
          <span>{{ t('table.rowsPerPage') }}</span>
          <select
            :value="props.meta.pageSize"
            class="h-7 rounded border border-[var(--jl-border)] bg-[var(--jl-card)] px-1.5 text-xs tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--jl-ring)]"
            @change="handlePageSizeChange"
          >
            <option value="10">10</option>
            <option value="20">20</option>
            <option value="50">50</option>
          </select>
        </label>

        <div class="flex items-center gap-1.5 tabular-nums">
          <UiButton
            size="sm"
            variant="outline"
            :disabled="props.meta.page <= 1 || props.isLoading"
            @click="props.tableQuery.setPage(props.meta.page - 1)"
          >
            <ChevronLeft class="h-3.5 w-3.5" />
            {{ t('table.previous') }}
          </UiButton>
          <span class="px-2">
            {{ t('table.page') }} {{ props.meta.page }} / {{ Math.max(1, props.meta.totalPages) }}
          </span>
          <UiButton
            size="sm"
            variant="outline"
            :disabled="props.meta.page >= props.meta.totalPages || props.isLoading"
            @click="props.tableQuery.setPage(props.meta.page + 1)"
          >
            {{ t('table.next') }}
            <ChevronRight class="h-3.5 w-3.5" />
          </UiButton>
        </div>
      </div>
    </div>
  </div>
</template>
