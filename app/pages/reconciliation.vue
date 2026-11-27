<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import {
  CheckCircle2,
  Link2,
  Plus,
  Search,
  Sparkles,
  Unlink,
  UploadCloud,
  X,
} from 'lucide-vue-next'
import { useAppStore } from '~/stores/app'
import { useServerTableQuery } from '~/composables/useServerTableQuery'
import {
  extractApiError,
  useApiClient,
  type BankStatementBatch,
  type BankStatementLine,
  type CreateBankBatchRequest,
  type PaginatedBankBatches,
  type PaginatedBankLines,
  type PaginatedPayments,
  type Payment,
} from '~/composables/useApiClient'
import { arrayBufferToBase64, detectImportFormat } from '~/composables/useImportParser'
import { formatMoney } from '~/composables/useCurrencyFormat'
import type { ServerTableTab } from '~/components/ui/ServerDataTable.vue'
import UiBadge from '~/components/ui/Badge.vue'

const { t } = useI18n()
const appStore = useAppStore()
const api = useApiClient()

const selectedBatchId = ref('')
const selectedLineId = ref<string | null>(null)
const paymentSearch = ref('')
const showUploadPanel = ref(false)
const actionLoading = ref(false)
const actionError = ref<string | null>(null)
const actionSuccess = ref<string | null>(null)

const uploadForm = ref({
  bank_name: 'ABA Bank',
  account_no: '',
  currency_code: appStore.baseCurrencyCode || 'USD',
  filename: '',
  source_format: 'CSV' as 'CSV' | 'JSON' | 'XLSX',
  csv_text: '',
  content_base64: '',
})

const lineTableQuery = useServerTableQuery({
  tab: 'all',
  dept: 'all',
  q: '',
  page: 1,
  pageSize: 20,
  sortBy: 'line_no',
  sortDir: 'asc',
})

const batchesQuery = useQuery<PaginatedBankBatches>({
  queryKey: ['reconciliation-batches', () => appStore.activeCompanyId],
  queryFn: async () => {
    const { data, error } = await api.GET('/api/v1/reconciliation/batches', {
      params: { query: { pageSize: 50, sortBy: 'created_at', sortDir: 'desc' } },
    })
    if (error || !data) {
      throw new Error(extractApiError(error, t('table.error')).message)
    }
    return data
  },
})

const batches = computed<BankStatementBatch[]>(() => batchesQuery.data.value?.data ?? [])

watch(
  batches,
  (list) => {
    if (!selectedBatchId.value && list[0]) {
      selectedBatchId.value = list[0].id
    }
  },
  { immediate: true },
)

const activeBatch = computed<BankStatementBatch | null>(
  () => batches.value.find((b) => b.id === selectedBatchId.value) ?? null,
)

const linesQuery = useQuery<PaginatedBankLines>({
  queryKey: [
    'reconciliation-lines',
    selectedBatchId,
    lineTableQuery.apiQueryParams,
    () => appStore.activeCompanyId,
  ],
  queryFn: async () => {
    const qState = lineTableQuery.state.value
    const { data, error } = await api.GET('/api/v1/reconciliation/lines', {
      params: {
        query: {
          batch_id: selectedBatchId.value || undefined,
          tab: qState.tab,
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

const lines = computed<BankStatementLine[]>(() => linesQuery.data.value?.data ?? [])
const linesMeta = computed(() => linesQuery.data.value?.meta)

const selectedLine = computed<BankStatementLine | null>(
  () => lines.value.find((l) => l.id === selectedLineId.value) ?? null,
)

const paymentsQuery = useQuery<PaginatedPayments>({
  queryKey: ['reconciliation-payments', paymentSearch, () => appStore.activeCompanyId],
  queryFn: async () => {
    const { data, error } = await api.GET('/api/v1/payments', {
      params: {
        query: {
          tab: 'POSTED',
          q: paymentSearch.value.trim() || undefined,
          page: 1,
          pageSize: 30,
          sortBy: 'paid_at',
          sortDir: 'desc',
        },
      },
    })
    if (error || !data) {
      throw new Error(extractApiError(error, t('table.error')).message)
    }
    return data
  },
})

const recordedPayments = computed<Payment[]>(() => paymentsQuery.data.value?.data ?? [])

const lineTabs = computed<ServerTableTab[]>(() => [
  { id: 'all', label: t('table.tabs.all'), countKey: 'all' },
  { id: 'UNMATCHED', label: t('reconciliation.tabs.unmatched'), countKey: 'UNMATCHED' },
  { id: 'SUGGESTED', label: t('reconciliation.tabs.suggested'), countKey: 'SUGGESTED' },
  { id: 'MATCHED', label: t('reconciliation.tabs.matched'), countKey: 'MATCHED' },
])

function matchVariant(status: BankStatementLine['match_status']): 'success' | 'warning' | 'default' {
  if (status === 'MATCHED') return 'success'
  if (status === 'SUGGESTED') return 'warning'
  return 'default'
}

async function handleBatchFileChange(event: Event): Promise<void> {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) return
  uploadForm.value.filename = file.name
  const fmt = detectImportFormat(file.name)
  uploadForm.value.source_format = fmt
  if (fmt === 'XLSX') {
    uploadForm.value.content_base64 = arrayBufferToBase64(await file.arrayBuffer())
    uploadForm.value.csv_text = ''
  } else {
    uploadForm.value.csv_text = await file.text()
    uploadForm.value.content_base64 = ''
  }
}

async function handleUploadBatch(): Promise<void> {
  actionError.value = null
  actionSuccess.value = null
  if (!uploadForm.value.bank_name.trim()) {
    actionError.value = t('reconciliation.errors.bankRequired')
    return
  }
  actionLoading.value = true
  try {
    const body: CreateBankBatchRequest = {
      bank_name: uploadForm.value.bank_name.trim(),
      account_no: uploadForm.value.account_no.trim() || null,
      filename: uploadForm.value.filename || 'statement.csv',
      currency_code: uploadForm.value.currency_code,
      source_format: uploadForm.value.source_format,
    }
    if (uploadForm.value.source_format === 'XLSX') {
      body.content_base64 = uploadForm.value.content_base64
    } else if (uploadForm.value.source_format === 'JSON') {
      body.lines = JSON.parse(uploadForm.value.csv_text) as CreateBankBatchRequest['lines']
    } else {
      body.csv_text = uploadForm.value.csv_text
    }

    const { data, error } = await api.POST('/api/v1/reconciliation/batches', { body })
    if (error || !data) {
      actionError.value = extractApiError(error, t('table.error')).message
      return
    }
    showUploadPanel.value = false
    selectedBatchId.value = data.data.id
    actionSuccess.value = t('reconciliation.messages.batchUploaded')
    await Promise.all([batchesQuery.refetch(), linesQuery.refetch()])
  } catch (err) {
    actionError.value = err instanceof Error ? err.message : t('table.error')
  } finally {
    actionLoading.value = false
  }
}

async function handleAutoSuggest(): Promise<void> {
  actionError.value = null
  actionSuccess.value = null
  actionLoading.value = true
  try {
    const { data, error } = await api.POST('/api/v1/reconciliation/suggest', {
      body: { batch_id: selectedBatchId.value || undefined },
    })
    if (error || !data) {
      actionError.value = extractApiError(error, t('table.error')).message
      return
    }
    actionSuccess.value = t('reconciliation.messages.suggestSummary', {
      suggested: data.data.suggested,
      evaluated: data.data.evaluated,
    })
    await Promise.all([batchesQuery.refetch(), linesQuery.refetch()])
  } finally {
    actionLoading.value = false
  }
}

async function handleMatchLine(lineId: string, paymentId: string): Promise<void> {
  actionError.value = null
  actionSuccess.value = null
  actionLoading.value = true
  try {
    const { error } = await api.POST('/api/v1/reconciliation/lines/{id}/match', {
      params: { path: { id: lineId } },
      body: { payment_id: paymentId },
    })
    if (error) {
      actionError.value = extractApiError(error, t('table.error')).message
      return
    }
    actionSuccess.value = t('reconciliation.messages.matched')
    await Promise.all([batchesQuery.refetch(), linesQuery.refetch(), paymentsQuery.refetch()])
  } finally {
    actionLoading.value = false
  }
}

async function handleUnmatchLine(lineId: string): Promise<void> {
  actionError.value = null
  actionSuccess.value = null
  actionLoading.value = true
  try {
    const { error } = await api.POST('/api/v1/reconciliation/lines/{id}/unmatch', {
      params: { path: { id: lineId } },
    })
    if (error) {
      actionError.value = extractApiError(error, t('table.error')).message
      return
    }
    actionSuccess.value = t('reconciliation.messages.unmatched')
    await Promise.all([batchesQuery.refetch(), linesQuery.refetch()])
  } finally {
    actionLoading.value = false
  }
}

const isBatchReconciled = computed(() => {
  if (!activeBatch.value || activeBatch.value.total_lines === 0) return false
  return activeBatch.value.matched_lines >= activeBatch.value.total_lines
})
</script>

<template>
  <div class="space-y-6">
    <!-- Header -->
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <div class="flex flex-wrap items-center gap-2">
          <h1 class="text-xl font-semibold tracking-tight text-[var(--jl-text)]">
            {{ t('reconciliation.title') }}
          </h1>
          <UiBadge v-if="isBatchReconciled" variant="success">
            <CheckCircle2 class="h-3 w-3" />
            {{ t('reconciliation.reconciledBadge') }}
          </UiBadge>
        </div>
        <p class="mt-1 text-sm text-[var(--jl-text-muted)]">
          {{ t('reconciliation.subtitle') }}
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <UiButton
          variant="outline"
          size="sm"
          :disabled="actionLoading"
          @click="handleAutoSuggest"
        >
          <Sparkles class="h-3.5 w-3.5" />
          {{ t('reconciliation.actions.autoSuggest') }}
        </UiButton>
        <UiButton size="sm" @click="showUploadPanel = !showUploadPanel">
          <Plus class="h-3.5 w-3.5" />
          {{ t('reconciliation.actions.uploadBatch') }}
        </UiButton>
      </div>
    </div>

    <div
      v-if="actionError"
      class="rounded-md border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
    >
      {{ actionError }}
    </div>
    <div
      v-if="actionSuccess"
      class="flex items-center justify-between rounded-md border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
    >
      <span>{{ actionSuccess }}</span>
      <button type="button" class="cursor-pointer" @click="actionSuccess = null">
        <X class="h-3.5 w-3.5" />
      </button>
    </div>

    <!-- Upload Batch Form -->
    <form
      v-if="showUploadPanel"
      class="jl-card rounded-lg p-5 space-y-4"
      @submit.prevent="handleUploadBatch"
    >
      <div class="flex items-center justify-between border-b border-[var(--jl-border)] pb-3">
        <h2 class="text-sm font-semibold">{{ t('reconciliation.actions.uploadBatch') }}</h2>
        <button type="button" class="cursor-pointer" @click="showUploadPanel = false">
          <X class="h-4 w-4" />
        </button>
      </div>

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">
            {{ t('reconciliation.fields.bankName') }}
          </label>
          <UiInput v-model="uploadForm.bank_name" placeholder="ABA Bank" />
        </div>
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">
            {{ t('reconciliation.fields.accountNo') }}
          </label>
          <UiInput v-model="uploadForm.account_no" placeholder="001-234-567" class="font-mono" />
        </div>
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">
            {{ t('header.currency') }}
          </label>
          <select
            v-model="uploadForm.currency_code"
            class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm"
          >
            <option v-for="c in appStore.activeCurrencies" :key="c.code" :value="c.code">
              {{ c.code }}
            </option>
          </select>
        </div>
      </div>

      <div class="space-y-2">
        <label class="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] px-3 text-xs font-medium">
          <UploadCloud class="h-3.5 w-3.5" />
          <span>{{ uploadForm.filename || t('reconciliation.fields.chooseStatementFile') }}</span>
          <input type="file" accept=".csv,.json,.xlsx,.xls" class="sr-only" @change="handleBatchFileChange" />
        </label>
        <textarea
          v-if="uploadForm.source_format !== 'XLSX'"
          v-model="uploadForm.csv_text"
          rows="4"
          :placeholder="t('reconciliation.fields.csvPlaceholder')"
          class="w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] p-2.5 font-mono text-xs"
        />
      </div>

      <div class="flex justify-end gap-2">
        <UiButton type="button" variant="outline" size="sm" @click="showUploadPanel = false">
          {{ t('common.cancel') }}
        </UiButton>
        <UiButton type="submit" size="sm" :disabled="actionLoading">
          {{ actionLoading ? t('common.saving') : t('reconciliation.actions.uploadBatch') }}
        </UiButton>
      </div>
    </form>

    <!-- Batch Selector & Summary Strip -->
    <div class="jl-card rounded-lg p-4">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div class="flex items-center gap-3">
          <label class="text-xs font-medium text-[var(--jl-text-muted)]">
            {{ t('reconciliation.fields.activeBatch') }}
          </label>
          <select
            v-model="selectedBatchId"
            class="h-8 rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] px-2.5 text-xs font-medium text-[var(--jl-text)]"
          >
            <option value="">{{ t('reconciliation.fields.allBatches') }}</option>
            <option v-for="b in batches" :key="b.id" :value="b.id">
              {{ b.batch_no }} · {{ b.bank_name }} ({{ b.matched_lines }}/{{ b.total_lines }})
            </option>
          </select>
        </div>

        <div v-if="activeBatch" class="flex flex-wrap items-center gap-5 text-xs tabular-nums">
          <div>
            <span class="text-[var(--jl-text-subtle)]">{{ t('reconciliation.summary.totalLines') }}: </span>
            <strong class="font-mono">{{ activeBatch.total_lines }}</strong>
          </div>
          <div>
            <span class="text-[var(--jl-text-subtle)]">{{ t('reconciliation.summary.matched') }}: </span>
            <strong class="font-mono text-emerald-700 dark:text-emerald-400">{{ activeBatch.matched_lines }}</strong>
          </div>
          <div>
            <span class="text-[var(--jl-text-subtle)]">{{ t('reconciliation.summary.totalAmount') }}: </span>
            <strong class="font-mono">
              {{ formatMoney(activeBatch.total_amount, activeBatch.currency_code, appStore.currencies) }}
            </strong>
          </div>
        </div>
      </div>
    </div>

    <!-- Split-Pane Matching Workspace -->
    <div class="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <!-- Left Pane: Bank Statement Lines -->
      <section class="jl-card rounded-lg overflow-hidden lg:col-span-7 flex flex-col">
        <div class="border-b border-[var(--jl-border)] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="text-sm font-semibold text-[var(--jl-text)]">
              {{ t('reconciliation.panes.bankLines') }}
            </h2>
            <p class="text-[11px] text-[var(--jl-text-subtle)]">
              {{ t('reconciliation.panes.bankLinesHint') }}
            </p>
          </div>
          <div class="flex items-center gap-1">
            <button
              v-for="tab in lineTabs"
              :key="tab.id"
              type="button"
              class="rounded border px-2 py-1 text-[11px] font-medium cursor-pointer"
              :class="
                lineTableQuery.state.value.tab === tab.id
                  ? 'border-[var(--jl-accent)] bg-[var(--jl-accent)]/10 text-[var(--jl-accent)]'
                  : 'border-[var(--jl-border)] text-[var(--jl-text-muted)]'
              "
              @click="lineTableQuery.setTab(tab.id)"
            >
              {{ tab.label }}
              <span v-if="linesMeta?.tabCounts?.[tab.id] !== undefined" class="ml-1 font-mono tabular-nums">
                ({{ linesMeta.tabCounts[tab.id] }})
              </span>
            </button>
          </div>
        </div>

        <div class="border-b border-[var(--jl-border)] px-4 py-2">
          <div class="relative">
            <Search class="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--jl-text-subtle)]" />
            <input
              :value="lineTableQuery.state.value.q"
              type="text"
              :placeholder="t('table.searchPlaceholder')"
              class="h-8 w-full rounded border border-[var(--jl-border)] bg-[var(--jl-surface)] pl-8 pr-3 text-xs"
              @input="lineTableQuery.setSearch(($event.target as HTMLInputElement).value)"
            />
          </div>
        </div>

        <div class="divide-y divide-[var(--jl-border)] max-h-[540px] overflow-y-auto">
          <div
            v-if="linesQuery.isLoading.value"
            class="px-4 py-8 text-center text-xs text-[var(--jl-text-subtle)]"
          >
            {{ t('table.loading') }}
          </div>
          <div
            v-else-if="lines.length === 0"
            class="px-4 py-8 text-center text-xs text-[var(--jl-text-subtle)]"
          >
            {{ t('reconciliation.emptyLines') }}
          </div>
          <div
            v-for="line in lines"
            :key="line.id"
            class="px-4 py-3 text-xs transition-colors cursor-pointer"
            :class="
              selectedLineId === line.id
                ? 'bg-[var(--jl-accent)]/5 border-l-2 border-l-[var(--jl-accent)]'
                : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
            "
            @click="selectedLineId = line.id"
          >
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0 space-y-1">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="font-mono text-[11px] font-semibold tabular-nums text-[var(--jl-text-subtle)]">
                    #{{ line.line_no }} · {{ new Date(line.statement_date).toLocaleDateString() }}
                  </span>
                  <UiBadge :variant="matchVariant(line.match_status)">
                    {{ line.match_status }}
                  </UiBadge>
                  <span v-if="line.match_confidence" class="font-mono text-[10px] text-[var(--jl-text-subtle)] tabular-nums">
                    {{ line.match_confidence }}%
                  </span>
                </div>
                <div class="font-medium text-[var(--jl-text)] truncate">
                  {{ line.description }}
                </div>
                <div v-if="line.reference" class="font-mono text-[11px] text-[var(--jl-text-subtle)]">
                  {{ t('payments.columns.bankRef') }}: {{ line.reference }}
                </div>
                <div v-if="line.matched_payment" class="text-[11px] text-emerald-700 dark:text-emerald-400 font-mono">
                  {{ t('reconciliation.linkedTo') }}: {{ line.matched_payment.voucher_no }}
                </div>
                <div v-else-if="line.suggested_payment" class="text-[11px] text-amber-700 dark:text-amber-400 font-mono">
                  {{ t('reconciliation.suggestedMatch') }}: {{ line.suggested_payment.voucher_no }}
                </div>
              </div>

              <div class="flex shrink-0 flex-col items-end gap-1.5">
                <span class="font-mono text-sm font-semibold tabular-nums text-[var(--jl-text)]">
                  {{ formatMoney(line.amount, line.currency_code, appStore.currencies) }}
                </span>

                <div class="flex items-center gap-1.5">
                  <UiButton
                    v-if="line.match_status === 'SUGGESTED' && line.suggested_payment_id"
                    size="sm"
                    variant="default"
                    :disabled="actionLoading"
                    @click.stop="handleMatchLine(line.id, line.suggested_payment_id)"
                  >
                    <Link2 class="h-3 w-3" />
                    {{ t('reconciliation.actions.confirmMatch') }}
                  </UiButton>
                  <UiButton
                    v-if="line.match_status === 'MATCHED'"
                    size="sm"
                    variant="outline"
                    :disabled="actionLoading"
                    @click.stop="handleUnmatchLine(line.id)"
                  >
                    <Unlink class="h-3 w-3" />
                    {{ t('reconciliation.actions.unmatch') }}
                  </UiButton>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Right Pane: Recorded Payments -->
      <section class="jl-card rounded-lg overflow-hidden lg:col-span-5 flex flex-col">
        <div class="border-b border-[var(--jl-border)] px-4 py-3">
          <h2 class="text-sm font-semibold text-[var(--jl-text)]">
            {{ t('reconciliation.panes.recordedPayments') }}
          </h2>
          <p class="text-[11px] text-[var(--jl-text-subtle)]">
            <template v-if="selectedLine">
              {{ t('reconciliation.panes.matchingLine', { lineNo: selectedLine.line_no, amount: formatMoney(selectedLine.amount, selectedLine.currency_code, appStore.currencies) }) }}
            </template>
            <template v-else>
              {{ t('reconciliation.panes.selectLinePrompt') }}
            </template>
          </p>
        </div>

        <div class="border-b border-[var(--jl-border)] px-4 py-2">
          <div class="relative">
            <Search class="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--jl-text-subtle)]" />
            <input
              v-model="paymentSearch"
              type="text"
              :placeholder="t('reconciliation.panes.searchPayments')"
              class="h-8 w-full rounded border border-[var(--jl-border)] bg-[var(--jl-surface)] pl-8 pr-3 text-xs"
            />
          </div>
        </div>

        <div class="divide-y divide-[var(--jl-border)] max-h-[540px] overflow-y-auto">
          <div
            v-if="paymentsQuery.isLoading.value"
            class="px-4 py-8 text-center text-xs text-[var(--jl-text-subtle)]"
          >
            {{ t('table.loading') }}
          </div>
          <div
            v-else-if="recordedPayments.length === 0"
            class="px-4 py-8 text-center text-xs text-[var(--jl-text-subtle)]"
          >
            {{ t('table.empty') }}
          </div>
          <div
            v-for="pay in recordedPayments"
            :key="pay.id"
            class="flex items-center justify-between gap-3 px-4 py-3 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/50"
          >
            <div class="min-w-0 space-y-0.5">
              <div class="flex items-center gap-2">
                <span class="font-mono font-semibold text-[var(--jl-text)] tabular-nums">
                  {{ pay.voucher_no }}
                </span>
                <UiBadge variant="default">{{ pay.payment_method }}</UiBadge>
              </div>
              <div class="text-[11px] text-[var(--jl-text-subtle)] tabular-nums">
                {{ new Date(pay.paid_at).toLocaleDateString() }} · {{ pay.bank_reference || '—' }}
              </div>
            </div>

            <div class="flex shrink-0 items-center gap-2.5">
              <span class="font-mono font-semibold tabular-nums text-[var(--jl-text)]">
                {{ formatMoney(pay.total_amount, pay.currency_code, appStore.currencies) }}
              </span>
              <UiButton
                v-if="selectedLine && selectedLine.match_status !== 'MATCHED'"
                size="sm"
                variant="outline"
                :disabled="actionLoading"
                @click="handleMatchLine(selectedLine.id, pay.id)"
              >
                <Link2 class="h-3 w-3" />
                {{ t('reconciliation.actions.match') }}
              </UiButton>
            </div>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>
