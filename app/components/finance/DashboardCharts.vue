<script setup lang="ts">
import { computed, ref } from 'vue'
import { useAppStore } from '~/stores/app'
import { formatMoney, parseDecimal } from '~/composables/useCurrencyFormat'
import type { DashboardOverviewResponse } from '~/composables/useApiClient'

type OverviewData = DashboardOverviewResponse['data']

interface Props {
  monthlySeries: OverviewData['monthlySeries']
  spendByDepartment: OverviewData['spendByDepartment']
  spendByCategory: OverviewData['spendByCategory']
  currencyCode: string
  loading?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  loading: false,
})

const emit = defineEmits<{
  'select-department': [departmentCode: string]
  'select-category': [categoryCode: string]
}>()

const { t } = useI18n()
const appStore = useAppStore()

const breakdownMode = ref<'department' | 'category'>('department')
const hoveredMonth = ref<number | null>(null)

const maxMonthlyValue = computed(() => {
  let max = 1
  for (const item of props.monthlySeries) {
    const p = parseDecimal(item.budgetPlanned)
    const a = parseDecimal(item.actualCashOut)
    if (p > max) max = p
    if (a > max) max = a
  }
  return max
})

const hoveredMonthItem = computed(() => {
  if (hoveredMonth.value === null) return null
  return props.monthlySeries.find((m) => m.month === hoveredMonth.value) ?? null
})

function barHeightPct(val: string): number {
  const num = parseDecimal(val)
  if (num <= 0) return 0
  return Math.max(2, Math.min(100, (num / maxMonthlyValue.value) * 100))
}

const maxBreakdownValue = computed(() => {
  let max = 1
  const items =
    breakdownMode.value === 'department'
      ? props.spendByDepartment
      : props.spendByCategory
  for (const item of items) {
    const approved = parseDecimal(item.approved)
    const committed = parseDecimal(item.committed)
    const paid = parseDecimal(item.actualPaid)
    const top = Math.max(approved, committed, paid)
    if (top > max) max = top
  }
  return max
})

function pctWidth(val: string): number {
  const num = parseDecimal(val)
  if (num <= 0) return 0
  return Math.max(2, Math.min(100, (num / maxBreakdownValue.value) * 100))
}

function fmt(val: string): string {
  return formatMoney(val, props.currencyCode, appStore.currencies)
}
</script>

<template>
  <div class="grid grid-cols-1 gap-4 lg:grid-cols-12">
    <!-- Chart 1: Monthly Budget vs. Actual Cash Out -->
    <section class="jl-card rounded-lg p-5 lg:col-span-7 flex flex-col justify-between">
      <div class="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--jl-border)] pb-3">
        <div>
          <h2 class="text-sm font-semibold text-[var(--jl-text)]">
            {{ t('dashboard.charts.monthlyTitle') }}
          </h2>
          <p class="text-xs text-[var(--jl-text-subtle)]">
            {{ t('dashboard.charts.monthlySubtitle') }}
          </p>
        </div>

        <div class="flex items-center gap-4 text-xs">
          <span class="inline-flex items-center gap-1.5 text-[var(--jl-text-muted)]">
            <span class="h-2.5 w-2.5 rounded-xs bg-slate-300 dark:bg-slate-600" />
            {{ t('dashboard.charts.budgetPlanned') }}
          </span>
          <span class="inline-flex items-center gap-1.5 text-[var(--jl-text-muted)]">
            <span class="h-2.5 w-2.5 rounded-xs bg-[var(--jl-accent)]" />
            {{ t('dashboard.charts.actualCashOut') }}
          </span>
        </div>
      </div>

      <div class="mt-4">
        <div
          v-if="props.loading"
          class="flex h-52 items-center justify-center text-xs text-[var(--jl-text-subtle)]"
        >
          {{ t('table.loading') }}
        </div>

        <div v-else class="space-y-2">
          <div class="flex h-6 items-center justify-end text-xs tabular-nums text-[var(--jl-text-muted)]">
            <template v-if="hoveredMonthItem">
              <span class="font-medium text-[var(--jl-text)] mr-2">{{ hoveredMonthItem.label }}:</span>
              <span class="mr-3">
                {{ t('dashboard.charts.budgetPlanned') }}:
                <strong class="text-[var(--jl-text)]">{{ fmt(hoveredMonthItem.budgetPlanned) }}</strong>
              </span>
              <span>
                {{ t('dashboard.charts.actualCashOut') }}:
                <strong class="text-[var(--jl-accent)]">{{ fmt(hoveredMonthItem.actualCashOut) }}</strong>
              </span>
            </template>
            <span v-else class="text-[var(--jl-text-subtle)]">
              {{ t('dashboard.charts.hoverHint') }}
            </span>
          </div>

          <div
            class="grid grid-cols-12 items-end gap-1.5 h-44 border-b border-l border-[var(--jl-border)] px-2 pt-3 pb-1"
          >
            <div
              v-for="item in props.monthlySeries"
              :key="item.month"
              class="flex h-full flex-col items-center justify-end gap-1 cursor-pointer rounded-t px-0.5 hover:bg-slate-100/70 dark:hover:bg-slate-800/60"
              @mouseenter="hoveredMonth = item.month"
              @mouseleave="hoveredMonth = null"
            >
              <div class="flex w-full flex-1 items-end justify-center gap-0.5">
                <div
                  class="w-2.5 sm:w-3 rounded-t-xs bg-slate-300 dark:bg-slate-600 transition-all"
                  :style="{ height: `${barHeightPct(item.budgetPlanned)}%` }"
                  :title="`${item.label} ${t('dashboard.charts.budgetPlanned')}: ${fmt(item.budgetPlanned)}`"
                />
                <div
                  class="w-2.5 sm:w-3 rounded-t-xs bg-[var(--jl-accent)] transition-all"
                  :style="{ height: `${barHeightPct(item.actualCashOut)}%` }"
                  :title="`${item.label} ${t('dashboard.charts.actualCashOut')}: ${fmt(item.actualCashOut)}`"
                />
              </div>
              <span class="text-[10px] font-medium text-[var(--jl-text-subtle)] tabular-nums">
                {{ item.label }}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- Chart 2: Spend by Category / Department (click-to-filter drill-down) -->
    <section class="jl-card rounded-lg p-5 lg:col-span-5 flex flex-col">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--jl-border)] pb-3">
        <div>
          <h2 class="text-sm font-semibold text-[var(--jl-text)]">
            {{ t('dashboard.charts.breakdownTitle') }}
          </h2>
          <p class="text-xs text-[var(--jl-text-subtle)]">
            {{ t('dashboard.charts.breakdownSubtitle') }}
          </p>
        </div>

        <div class="inline-flex rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-0.5 text-xs">
          <button
            type="button"
            class="rounded px-2 py-1 font-medium cursor-pointer"
            :class="
              breakdownMode === 'department'
                ? 'bg-[var(--jl-card)] text-[var(--jl-text)] border border-[var(--jl-border)]'
                : 'text-[var(--jl-text-subtle)] border border-transparent'
            "
            @click="breakdownMode = 'department'"
          >
            {{ t('dashboard.charts.byDepartment') }}
          </button>
          <button
            type="button"
            class="rounded px-2 py-1 font-medium cursor-pointer"
            :class="
              breakdownMode === 'category'
                ? 'bg-[var(--jl-card)] text-[var(--jl-text)] border border-[var(--jl-border)]'
                : 'text-[var(--jl-text-subtle)] border border-transparent'
            "
            @click="breakdownMode = 'category'"
          >
            {{ t('dashboard.charts.byCategory') }}
          </button>
        </div>
      </div>

      <div class="mt-4 flex-1 space-y-3 overflow-y-auto max-h-60 pr-1">
        <template v-if="breakdownMode === 'department'">
          <div
            v-if="props.spendByDepartment.length === 0"
            class="flex h-44 items-center justify-center text-xs text-[var(--jl-text-subtle)]"
          >
            {{ t('dashboard.charts.emptyBreakdown') }}
          </div>
          <button
            v-for="row in props.spendByDepartment"
            :key="row.departmentId"
            type="button"
            class="w-full rounded-md border border-transparent p-2 text-left transition-colors hover:border-[var(--jl-border)] hover:bg-[var(--jl-surface)] cursor-pointer"
            @click="emit('select-department', row.departmentCode)"
          >
            <div class="flex items-center justify-between gap-2 text-xs">
              <span class="font-medium text-[var(--jl-text)] truncate">
                {{ row.departmentName }}
                <span class="font-mono text-[10px] text-[var(--jl-text-subtle)]">({{ row.departmentCode }})</span>
              </span>
              <span class="font-mono font-semibold tabular-nums text-[var(--jl-text)]">
                {{ fmt(row.actualPaid) }}
                <span class="text-[var(--jl-text-subtle)] font-normal">/ {{ fmt(row.approved) }}</span>
              </span>
            </div>
            <div class="mt-1.5 h-2 w-full overflow-hidden rounded-xs bg-slate-200 dark:bg-slate-800">
              <div class="relative h-full w-full">
                <div
                  class="absolute inset-y-0 left-0 bg-amber-500/70"
                  :style="{ width: `${pctWidth(row.committed)}%` }"
                />
                <div
                  class="absolute inset-y-0 left-0 bg-[var(--jl-accent)]"
                  :style="{ width: `${pctWidth(row.actualPaid)}%` }"
                />
              </div>
            </div>
          </button>
        </template>

        <template v-else>
          <div
            v-if="props.spendByCategory.length === 0"
            class="flex h-44 items-center justify-center text-xs text-[var(--jl-text-subtle)]"
          >
            {{ t('dashboard.charts.emptyBreakdown') }}
          </div>
          <button
            v-for="row in props.spendByCategory"
            :key="row.categoryCode"
            type="button"
            class="w-full rounded-md border border-transparent p-2 text-left transition-colors hover:border-[var(--jl-border)] hover:bg-[var(--jl-surface)] cursor-pointer"
            @click="emit('select-category', row.categoryCode)"
          >
            <div class="flex items-center justify-between gap-2 text-xs">
              <span class="font-medium text-[var(--jl-text)] truncate">
                {{ row.categoryName }}
                <span class="font-mono text-[10px] text-[var(--jl-text-subtle)]">({{ row.categoryCode }})</span>
              </span>
              <span class="font-mono font-semibold tabular-nums text-[var(--jl-text)]">
                {{ fmt(row.actualPaid) }}
                <span class="text-[var(--jl-text-subtle)] font-normal">/ {{ fmt(row.approved) }}</span>
              </span>
            </div>
            <div class="mt-1.5 h-2 w-full overflow-hidden rounded-xs bg-slate-200 dark:bg-slate-800">
              <div class="relative h-full w-full">
                <div
                  class="absolute inset-y-0 left-0 bg-amber-500/70"
                  :style="{ width: `${pctWidth(row.committed)}%` }"
                />
                <div
                  class="absolute inset-y-0 left-0 bg-[var(--jl-accent)]"
                  :style="{ width: `${pctWidth(row.actualPaid)}%` }"
                />
              </div>
            </div>
          </button>
        </template>
      </div>
    </section>
  </div>
</template>
