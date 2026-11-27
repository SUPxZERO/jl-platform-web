<script setup lang="ts" generic="TData extends object">
import { computed, ref, watch } from 'vue'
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
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Search,
} from 'lucide-vue-next'
import type { UseServerTableQueryResult } from '~/composables/useServerTableQuery'

export interface ServerTableMeta {
  page: number
  pageSize: number
  total: number
  totalPages: number
}

interface Props {
  columns: ColumnDef<TData, unknown>[]
  data: TData[]
  meta: ServerTableMeta
  tableQuery: UseServerTableQueryResult
  isLoading?: boolean
  isError?: boolean
  searchPlaceholder?: string
}

const props = withDefaults(defineProps<Props>(), {
  isLoading: false,
  isError: false,
  searchPlaceholder: undefined,
})

const emit = defineEmits<{
  'row-click': [row: TData]
  retry: []
}>()

const { t } = useI18n()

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

      <div class="flex items-center gap-2">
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

    <div class="overflow-x-auto">
      <table class="w-full border-collapse text-left text-sm">
        <thead
          class="border-b border-[var(--jl-border)] bg-[var(--jl-surface-elevated)] text-xs font-semibold uppercase tracking-wide text-[var(--jl-text-muted)]"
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
          </tr>
        </thead>

        <tbody class="divide-y divide-[var(--jl-border)]">
          <tr v-if="props.isLoading">
            <td
              :colspan="props.columns.length"
              class="px-4 py-10 text-center text-xs text-[var(--jl-text-subtle)]"
            >
              {{ t('table.loading') }}
            </td>
          </tr>

          <tr v-else-if="props.isError">
            <td
              :colspan="props.columns.length"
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
              :colspan="props.columns.length"
              class="px-4 py-10 text-center text-xs text-[var(--jl-text-subtle)]"
            >
              {{ t('table.empty') }}
            </td>
          </tr>

          <tr
            v-for="row in table.getRowModel().rows"
            v-else
            :key="row.id"
            class="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer"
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
