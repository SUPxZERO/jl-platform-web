<script setup lang="ts">
import { computed, ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { CalendarRange } from 'lucide-vue-next'
import { useAppStore } from '~/stores/app'
import {
  extractApiError,
  useApiClient,
  type CashFlowForecastResponse,
  type CashFlowMonthBucket,
} from '~/composables/useApiClient'
import { formatMoney, parseDecimal } from '~/composables/useCurrencyFormat'

const { t } = useI18n()
const appStore = useAppStore()
const api = useApiClient()

const monthsHorizon = ref<3 | 6>(6)
const hoveredMonth = ref<string | null>(null)

const currencyParam = computed(() =>
  appStore.activeCurrency === 'ORIGINAL'
    ? appStore.baseCurrencyCode
    : appStore.activeCurrency,
)

const forecastQuery = useQuery<CashFlowForecastResponse['data']>({
  queryKey: [
    'cash-flow-forecast',
    monthsHorizon,
    currencyParam,
    () => appStore.activeCompanyId,
  ],
  queryFn: async () => {
    const { data, error } = await api.GET('/api/v1/forecast/cash-flow', {
      params: {
        query: {
          months: monthsHorizon.value,
          currency: currencyParam.value,
        },
      },
    })
    if (error || !data) {
      throw new Error(extractApiError(error, t('table.error')).message)
    }
    return data.data
  },
})

const forecast = computed(() => forecastQuery.data.value)
const displayCurrency = computed(
  () => forecast.value?.display_currency_code ?? currencyParam.value,
)
const buckets = computed<CashFlowMonthBucket[]>(() => forecast.value?.buckets ?? [])

const maxBucketTotal = computed(() => {
  let max = 1
  for (const b of buckets.value) {
    const total = parseDecimal(b.total_projected_amount)
    if (total > max) max = total
  }
  return max
})

const hoveredBucket = computed<CashFlowMonthBucket | null>(() => {
  if (!hoveredMonth.value) return null
  return buckets.value.find((b) => b.month === hoveredMonth.value) ?? null
})

function segmentPct(amount: string): number {
  const num = parseDecimal(amount)
  if (num <= 0) return 0
  return Math.max(1, Math.min(100, (num / maxBucketTotal.value) * 100))
}

function fmt(val: string | undefined): string {
  return formatMoney(val ?? '0', displayCurrency.value, appStore.currencies)
}
</script>

<template>
  <section class="jl-card rounded-lg p-5 space-y-5">
    <div class="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--jl-border)] pb-3">
      <div>
        <div class="flex items-center gap-2">
          <CalendarRange class="h-4 w-4 text-[var(--jl-accent)]" />
          <h2 class="text-sm font-semibold text-[var(--jl-text)]">
            {{ t('forecast.title') }}
          </h2>
        </div>
        <p class="mt-0.5 text-xs text-[var(--jl-text-subtle)]">
          {{ t('forecast.subtitle') }}
        </p>
      </div>

      <div class="inline-flex rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-0.5 text-xs">
        <button
          type="button"
          class="rounded px-2.5 py-1 font-medium cursor-pointer tabular-nums"
          :class="
            monthsHorizon === 3
              ? 'border border-[var(--jl-border)] bg-[var(--jl-card)] text-[var(--jl-text)]'
              : 'border border-transparent text-[var(--jl-text-subtle)]'
          "
          @click="monthsHorizon = 3"
        >
          {{ t('forecast.threeMonths') }}
        </button>
        <button
          type="button"
          class="rounded px-2.5 py-1 font-medium cursor-pointer tabular-nums"
          :class="
            monthsHorizon === 6
              ? 'border border-[var(--jl-border)] bg-[var(--jl-card)] text-[var(--jl-text)]'
              : 'border border-transparent text-[var(--jl-text-subtle)]'
          "
          @click="monthsHorizon = 6"
        >
          {{ t('forecast.sixMonths') }}
        </button>
      </div>
    </div>

    <!-- Totals Strip -->
    <div class="grid grid-cols-2 gap-3 lg:grid-cols-5">
      <div class="rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-3">
        <div class="text-[11px] text-[var(--jl-text-subtle)]">{{ t('forecast.categories.installments') }}</div>
        <div class="mt-1 font-mono text-sm font-semibold tabular-nums text-[var(--jl-text)]">
          {{ fmt(forecast?.totals.installments_amount) }}
        </div>
      </div>
      <div class="rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-3">
        <div class="text-[11px] text-[var(--jl-text-subtle)]">{{ t('forecast.categories.payroll') }}</div>
        <div class="mt-1 font-mono text-sm font-semibold tabular-nums text-[var(--jl-text)]">
          {{ fmt(forecast?.totals.payroll_amount) }}
        </div>
      </div>
      <div class="rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-3">
        <div class="text-[11px] text-[var(--jl-text-subtle)]">{{ t('forecast.categories.saasRenewals') }}</div>
        <div class="mt-1 font-mono text-sm font-semibold tabular-nums text-[var(--jl-text)]">
          {{ fmt(forecast?.totals.saas_renewals_amount) }}
        </div>
      </div>
      <div class="rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-3">
        <div class="text-[11px] text-[var(--jl-text-subtle)]">{{ t('forecast.categories.commitments') }}</div>
        <div class="mt-1 font-mono text-sm font-semibold tabular-nums text-[var(--jl-text)]">
          {{ fmt(forecast?.totals.commitments_amount) }}
        </div>
      </div>
      <div class="rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-3 col-span-2 lg:col-span-1">
        <div class="text-[11px] text-[var(--jl-text-subtle)]">{{ t('forecast.totalProjected') }}</div>
        <div class="mt-1 font-mono text-sm font-semibold tabular-nums text-[var(--jl-accent)]">
          {{ fmt(forecast?.totals.total_projected_amount) }}
        </div>
      </div>
    </div>

    <!-- Projected Outflow Stacked Chart -->
    <div v-if="forecastQuery.isLoading.value" class="flex h-44 items-center justify-center text-xs text-[var(--jl-text-subtle)]">
      {{ t('table.loading') }}
    </div>
    <div v-else class="space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div class="flex flex-wrap items-center gap-3 text-[var(--jl-text-muted)]">
          <span class="inline-flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-xs bg-[var(--jl-accent)]" />
            {{ t('forecast.categories.installments') }}
          </span>
          <span class="inline-flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-xs bg-amber-500" />
            {{ t('forecast.categories.payroll') }}
          </span>
          <span class="inline-flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-xs bg-emerald-600" />
            {{ t('forecast.categories.saasRenewals') }}
          </span>
          <span class="inline-flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-xs bg-slate-500" />
            {{ t('forecast.categories.commitments') }}
          </span>
        </div>

        <div class="font-mono text-xs tabular-nums text-[var(--jl-text-muted)]">
          <template v-if="hoveredBucket">
            <strong class="text-[var(--jl-text)]">{{ hoveredBucket.label }}</strong> ·
            {{ fmt(hoveredBucket.total_projected_amount) }}
          </template>
          <span v-else class="text-[var(--jl-text-subtle)]">{{ t('dashboard.charts.hoverHint') }}</span>
        </div>
      </div>

      <div
        class="grid gap-3 items-end h-44 border-b border-l border-[var(--jl-border)] px-3 pt-3 pb-1"
        :style="{ gridTemplateColumns: `repeat(${Math.max(1, buckets.length)}, minmax(0, 1fr))` }"
      >
        <div
          v-for="bucket in buckets"
          :key="bucket.month"
          class="flex h-full flex-col items-center justify-end gap-1 rounded-t px-1 hover:bg-slate-100/70 dark:hover:bg-slate-800/60 cursor-pointer"
          @mouseenter="hoveredMonth = bucket.month"
          @mouseleave="hoveredMonth = null"
        >
          <div class="flex w-8 sm:w-10 flex-1 flex-col-reverse justify-start overflow-hidden rounded-t-xs">
            <div
              v-if="parseDecimal(bucket.installments_amount) > 0"
              class="w-full bg-[var(--jl-accent)] transition-all"
              :style="{ height: `${segmentPct(bucket.installments_amount)}%` }"
              :title="`${t('forecast.categories.installments')}: ${fmt(bucket.installments_amount)}`"
            />
            <div
              v-if="parseDecimal(bucket.payroll_amount) > 0"
              class="w-full bg-amber-500 transition-all"
              :style="{ height: `${segmentPct(bucket.payroll_amount)}%` }"
              :title="`${t('forecast.categories.payroll')}: ${fmt(bucket.payroll_amount)}`"
            />
            <div
              v-if="parseDecimal(bucket.saas_renewals_amount) > 0"
              class="w-full bg-emerald-600 transition-all"
              :style="{ height: `${segmentPct(bucket.saas_renewals_amount)}%` }"
              :title="`${t('forecast.categories.saasRenewals')}: ${fmt(bucket.saas_renewals_amount)}`"
            />
            <div
              v-if="parseDecimal(bucket.commitments_amount) > 0"
              class="w-full bg-slate-500 transition-all"
              :style="{ height: `${segmentPct(bucket.commitments_amount)}%` }"
              :title="`${t('forecast.categories.commitments')}: ${fmt(bucket.commitments_amount)}`"
            />
          </div>
          <span class="text-[11px] font-medium tabular-nums text-[var(--jl-text-subtle)]">
            {{ bucket.label }}
          </span>
        </div>
      </div>
    </div>

    <!-- Breakdown Table -->
    <div class="overflow-x-auto rounded-md border border-[var(--jl-border)]">
      <table class="w-full border-collapse text-left text-xs">
        <thead class="border-b border-[var(--jl-border)] bg-[var(--jl-surface-elevated)] text-[11px] font-semibold uppercase tracking-wide text-[var(--jl-text-muted)]">
          <tr>
            <th class="px-3.5 py-2">{{ t('forecast.columns.month') }}</th>
            <th class="px-3.5 py-2 text-right">{{ t('forecast.categories.installments') }}</th>
            <th class="px-3.5 py-2 text-right">{{ t('forecast.categories.payroll') }}</th>
            <th class="px-3.5 py-2 text-right">{{ t('forecast.categories.saasRenewals') }}</th>
            <th class="px-3.5 py-2 text-right">{{ t('forecast.categories.commitments') }}</th>
            <th class="px-3.5 py-2 text-right">{{ t('forecast.columns.total') }}</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-[var(--jl-border)]">
          <tr v-for="bucket in buckets" :key="bucket.month">
            <td class="px-3.5 py-2 font-medium tabular-nums text-[var(--jl-text)]">
              {{ bucket.label }}
              <span class="ml-1 font-mono text-[10px] text-[var(--jl-text-subtle)]">({{ bucket.month }})</span>
            </td>
            <td class="px-3.5 py-2 text-right font-mono tabular-nums">{{ fmt(bucket.installments_amount) }}</td>
            <td class="px-3.5 py-2 text-right font-mono tabular-nums">{{ fmt(bucket.payroll_amount) }}</td>
            <td class="px-3.5 py-2 text-right font-mono tabular-nums">{{ fmt(bucket.saas_renewals_amount) }}</td>
            <td class="px-3.5 py-2 text-right font-mono tabular-nums">{{ fmt(bucket.commitments_amount) }}</td>
            <td class="px-3.5 py-2 text-right font-mono font-semibold tabular-nums text-[var(--jl-accent)]">
              {{ fmt(bucket.total_projected_amount) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
