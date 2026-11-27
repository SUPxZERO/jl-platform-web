<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import { Download, FileSpreadsheet, FileText, Lock, Send } from 'lucide-vue-next'
import { useAppStore } from '~/stores/app'
import {
  extractApiError,
  useApiClient,
  type BudgetLine,
  type PayrollBatch,
  type PayrollLine,
} from '~/composables/useApiClient'
import { formatMoney } from '~/composables/useCurrencyFormat'

interface Props {
  open: boolean
  batchId: string | null
  initialBatch?: PayrollBatch | null
  budgetLines?: BudgetLine[]
}

const props = withDefaults(defineProps<Props>(), {
  initialBatch: null,
  budgetLines: () => [],
})

const emit = defineEmits<{
  'update:open': [value: boolean]
  updated: []
}>()

const { t } = useI18n()
const appStore = useAppStore()
const api = useApiClient()
const config = useRuntimeConfig()

const detail = ref<PayrollBatch | null>(props.initialBatch)
const lines = ref<PayrollLine[]>([])
const loading = ref(false)
const submitting = ref(false)
const pdfLoading = ref(false)
const xlsxLoading = ref(false)
const actionError = ref<string | null>(null)
const actionSuccess = ref<string | null>(null)
const pdfUrl = ref<string | null>(null)
const pdfError = ref<string | null>(null)

const submitForm = ref({
  budget_line_id: '',
  needed_by_date: '',
  note: '',
})

function revokePdfUrl(): void {
  if (pdfUrl.value) {
    URL.revokeObjectURL(pdfUrl.value)
    pdfUrl.value = null
  }
}

async function loadBatch(): Promise<void> {
  if (!props.batchId) return
  loading.value = true
  actionError.value = null
  try {
    const { data, error } = await api.GET('/api/v1/hr/payroll-batches/{id}', {
      params: { path: { id: props.batchId } },
    })
    if (error || !data) {
      throw new Error(extractApiError(error, t('table.error')).message)
    }
    detail.value = data.data

    if (!data.data.lines_redacted) {
      const linesRes = await api.GET('/api/v1/hr/payroll-batches/{id}/lines', {
        params: { path: { id: props.batchId } },
      })
      if (linesRes.data) {
        lines.value = linesRes.data.data
      } else {
        lines.value = data.data.lines ?? []
      }
    } else {
      lines.value = []
    }
  } catch (err) {
    actionError.value = err instanceof Error ? err.message : t('table.error')
  } finally {
    loading.value = false
  }
}

watch(
  () => [props.open, props.batchId],
  ([open, id]) => {
    if (open && id) {
      actionError.value = null
      actionSuccess.value = null
      pdfError.value = null
      revokePdfUrl()
      detail.value = props.initialBatch
      lines.value = props.initialBatch?.lines ?? []
      void loadBatch()
    }
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  revokePdfUrl()
})

function statusVariant(
  status: string,
): 'success' | 'warning' | 'destructive' | 'gold' | 'default' {
  if (status === 'APPROVED' || status === 'PAID') return 'success'
  if (status === 'SUBMITTED') return 'gold'
  if (status === 'CANCELLED') return 'destructive'
  return 'default'
}

async function handleSubmitToFinance(): Promise<void> {
  if (!detail.value) return
  submitting.value = true
  actionError.value = null
  actionSuccess.value = null
  try {
    const { data, error } = await api.POST('/api/v1/hr/payroll-batches/{id}/submit', {
      params: { path: { id: detail.value.id } },
      body: {
        budget_line_id: submitForm.value.budget_line_id || null,
        needed_by_date: submitForm.value.needed_by_date
          ? new Date(submitForm.value.needed_by_date).toISOString()
          : null,
        note: submitForm.value.note.trim() || null,
      },
    })
    if (error || !data) {
      actionError.value = extractApiError(error, t('table.error')).message
      return
    }
    detail.value = data.data
    actionSuccess.value = t('hr.payroll.messages.submitted')
    emit('updated')
  } finally {
    submitting.value = false
  }
}

async function handlePreviewPdf(): Promise<void> {
  if (!detail.value) return
  pdfLoading.value = true
  pdfError.value = null
  revokePdfUrl()
  try {
    const res = await fetch(
      `${config.public.apiBaseUrl}/api/v1/exports/payroll/${detail.value.id}/pdf`,
      {
        method: 'POST',
        credentials: 'include',
      },
    )
    if (!res.ok) {
      const payload = (await res.json().catch(() => null)) as
        | { error?: { message?: string } }
        | null
      throw new Error(payload?.error?.message ?? t('drawer.pdfError'))
    }
    const blob = await res.blob()
    pdfUrl.value = URL.createObjectURL(blob)
  } catch (err) {
    pdfError.value = err instanceof Error ? err.message : t('drawer.pdfError')
  } finally {
    pdfLoading.value = false
  }
}

async function handleDownloadExcel(): Promise<void> {
  if (!detail.value) return
  xlsxLoading.value = true
  actionError.value = null
  try {
    const res = await fetch(
      `${config.public.apiBaseUrl}/api/v1/exports/payroll/${detail.value.id}/xlsx`,
      { credentials: 'include' },
    )
    if (!res.ok) {
      const payload = (await res.json().catch(() => null)) as
        | { error?: { message?: string } }
        | null
      throw new Error(payload?.error?.message ?? t('dashboard.exportError'))
    }
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${detail.value.batch_no}.xlsx`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  } catch (err) {
    actionError.value = err instanceof Error ? err.message : t('dashboard.exportError')
  } finally {
    xlsxLoading.value = false
  }
}
</script>

<template>
  <UiSlideOverDrawer
    :open="props.open"
    :title="detail?.title ?? t('drawer.title')"
    :subtitle="detail ? `${detail.batch_no} · ${detail.period_year}-${String(detail.period_month).padStart(2, '0')}` : undefined"
    :pdf-url="pdfUrl"
    :pdf-loading="pdfLoading"
    :pdf-error="pdfError"
    :side-by-side="true"
    @update:open="emit('update:open', $event)"
    @preview-pdf="handlePreviewPdf"
  >
    <template #header-actions>
      <UiBadge v-if="detail" :variant="statusVariant(detail.status)">
        {{ detail.status }}
      </UiBadge>
      <UiButton
        v-if="detail && !detail.lines_redacted"
        size="sm"
        variant="outline"
        :disabled="xlsxLoading"
        @click="handleDownloadExcel"
      >
        <FileSpreadsheet class="h-3.5 w-3.5" />
        {{ xlsxLoading ? t('dashboard.exporting') : t('hr.payroll.actions.exportExcel') }}
      </UiButton>
    </template>

    <template #metadata>
      <div v-if="loading" class="text-xs text-[var(--jl-text-subtle)]">
        {{ t('table.loading') }}
      </div>

      <div
        v-if="actionError"
        class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
      >
        {{ actionError }}
      </div>

      <div
        v-if="actionSuccess"
        class="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
      >
        {{ actionSuccess }}
      </div>

      <template v-if="detail">
        <!-- Totals Strip -->
        <div class="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div class="rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-2.5">
            <div class="text-[10px] uppercase tracking-wide text-[var(--jl-text-subtle)]">
              {{ t('hr.payroll.fields.headcount') }}
            </div>
            <div class="mt-0.5 text-sm font-semibold font-mono tabular-nums">
              {{ detail.headcount }}
            </div>
          </div>
          <div class="rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-2.5">
            <div class="text-[10px] uppercase tracking-wide text-[var(--jl-text-subtle)]">
              {{ t('hr.payroll.fields.allowances') }}
            </div>
            <div class="mt-0.5 text-sm font-semibold font-mono tabular-nums">
              {{ formatMoney(detail.total_allowances, detail.currency_code, appStore.currencies) }}
            </div>
          </div>
          <div class="rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-2.5">
            <div class="text-[10px] uppercase tracking-wide text-[var(--jl-text-subtle)]">
              {{ t('hr.payroll.fields.deductions') }}
            </div>
            <div class="mt-0.5 text-sm font-semibold font-mono tabular-nums">
              {{ formatMoney(detail.total_deductions, detail.currency_code, appStore.currencies) }}
            </div>
          </div>
          <div class="rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-2.5">
            <div class="text-[10px] uppercase tracking-wide text-[var(--jl-text-subtle)]">
              {{ t('hr.payroll.fields.netTotal') }}
            </div>
            <div class="mt-0.5 text-sm font-semibold font-mono tabular-nums text-[var(--jl-accent)]">
              {{ formatMoney(detail.total_net_amount, detail.currency_code, appStore.currencies) }}
            </div>
          </div>
        </div>

        <!-- Locked FX + Finance Request Link -->
        <div class="rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div class="flex items-center gap-1.5 font-mono tabular-nums text-[var(--jl-text-muted)]">
            <Lock class="h-3.5 w-3.5 text-[var(--jl-gold)]" />
            1 {{ detail.currency_code }} = {{ detail.exchange_rate_to_base }} {{ detail.base_currency_code }}
            · {{ formatMoney(detail.base_amount, detail.base_currency_code, appStore.currencies) }}
          </div>
          <NuxtLink
            v-if="detail.payment_request_id"
            :to="`/expenses?focus=${detail.payment_request_id}`"
            class="font-medium text-[var(--jl-accent)] underline"
          >
            {{ t('hr.payroll.actions.openFinanceRequest') }}
          </NuxtLink>
        </div>

        <!-- Submit Draft Batch to Finance -->
        <div
          v-if="detail.status === 'DRAFT' && appStore.canManageHr"
          class="rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-3.5 space-y-3"
        >
          <h3 class="text-xs font-semibold text-[var(--jl-text)]">
            {{ t('hr.payroll.submitTitle') }}
          </h3>
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div class="space-y-1">
              <label class="block text-[11px] font-medium text-[var(--jl-text-muted)]">
                {{ t('budget.views.lines') }}
              </label>
              <select
                v-model="submitForm.budget_line_id"
                class="flex h-8 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-2.5 text-xs"
              >
                <option value="">—</option>
                <option v-for="line in props.budgetLines" :key="line.id" :value="line.id">
                  {{ line.category_code }} — {{ line.name }}
                </option>
              </select>
            </div>
            <div class="space-y-1">
              <label class="block text-[11px] font-medium text-[var(--jl-text-muted)]">
                {{ t('expenses.fields.neededByDate') }}
              </label>
              <input
                v-model="submitForm.needed_by_date"
                type="date"
                class="flex h-8 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-2.5 text-xs"
              />
            </div>
          </div>
          <UiInput
            v-model="submitForm.note"
            :placeholder="t('hr.payroll.fields.submitNotePlaceholder')"
          />
          <div class="flex justify-end">
            <UiButton
              size="sm"
              variant="default"
              :disabled="submitting"
              @click="handleSubmitToFinance"
            >
              <Send class="h-3.5 w-3.5" />
              {{ submitting ? t('common.saving') : t('hr.payroll.actions.submitToFinance') }}
            </UiButton>
          </div>
        </div>

        <!-- Employee Payroll Lines (RBAC Protected) -->
        <div class="space-y-2">
          <h3 class="text-xs font-semibold uppercase tracking-wider text-[var(--jl-text-subtle)]">
            {{ t('hr.payroll.linesTitle') }}
          </h3>

          <div
            v-if="detail.lines_redacted"
            class="flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200"
          >
            <Lock class="h-4 w-4 shrink-0" />
            <span>{{ t('hr.payroll.linesRedactedNotice') }}</span>
          </div>

          <div
            v-else
            class="overflow-x-auto rounded-md border border-[var(--jl-border)]"
          >
            <table class="w-full border-collapse text-left text-xs">
              <thead class="border-b border-[var(--jl-border)] bg-[var(--jl-surface-elevated)] text-[11px] font-semibold uppercase text-[var(--jl-text-muted)]">
                <tr>
                  <th class="px-3 py-2">{{ t('hr.employees.fields.name') }}</th>
                  <th class="px-3 py-2 text-right">{{ t('hr.employees.fields.baseSalary') }}</th>
                  <th class="px-3 py-2 text-right">{{ t('hr.payroll.fields.allowances') }}</th>
                  <th class="px-3 py-2 text-right">{{ t('hr.payroll.fields.deductions') }}</th>
                  <th class="px-3 py-2 text-right">{{ t('hr.payroll.fields.netTotal') }}</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[var(--jl-border)]">
                <tr v-for="line in lines" :key="line.id">
                  <td class="px-3 py-2">
                    <div class="font-medium text-[var(--jl-text)]">
                      {{ line.employee_name || line.employee_code }}
                    </div>
                    <div class="text-[10px] text-[var(--jl-text-subtle)] font-mono">
                      {{ line.bank_name_snapshot || '—' }} · {{ line.bank_account_no_snapshot || '—' }}
                    </div>
                  </td>
                  <td class="px-3 py-2 text-right font-mono tabular-nums">
                    {{ formatMoney(line.base_salary, line.currency_code, appStore.currencies) }}
                  </td>
                  <td class="px-3 py-2 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                    +{{ formatMoney(line.allowances, line.currency_code, appStore.currencies) }}
                  </td>
                  <td class="px-3 py-2 text-right font-mono tabular-nums text-red-700 dark:text-red-400">
                    -{{
                      formatMoney(
                        Number(line.advance_deductions) + Number(line.other_deductions),
                        line.currency_code,
                        appStore.currencies,
                      )
                    }}
                  </td>
                  <td class="px-3 py-2 text-right font-mono font-semibold tabular-nums">
                    {{ formatMoney(line.net_amount, line.currency_code, appStore.currencies) }}
                  </td>
                </tr>
                <tr v-if="lines.length === 0">
                  <td colspan="5" class="px-3 py-6 text-center text-[var(--jl-text-subtle)]">
                    {{ t('table.empty') }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </template>
    </template>

    <template #document>
      <div v-if="detail" class="flex h-full flex-col gap-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-xs text-[var(--jl-text-subtle)]">
            {{ detail.lines_redacted ? t('hr.payroll.linesRedactedNotice') : t('hr.payroll.pdfPrompt') }}
          </span>
          <div class="flex items-center gap-2">
            <a
              v-if="pdfUrl"
              :href="pdfUrl"
              :download="`${detail.batch_no}.pdf`"
              class="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--jl-border)] px-2.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Download class="h-3.5 w-3.5" />
              PDF
            </a>
            <UiButton
              size="sm"
              variant="outline"
              :disabled="pdfLoading || detail.lines_redacted"
              @click="handlePreviewPdf"
            >
              <FileText class="h-3.5 w-3.5" />
              {{ pdfLoading ? t('drawer.generatingPdf') : t('hr.payroll.actions.previewPdf') }}
            </UiButton>
          </div>
        </div>

        <div
          v-if="pdfError"
          class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
        >
          {{ pdfError }}
        </div>

        <iframe
          v-if="pdfUrl"
          :src="pdfUrl"
          title="Payroll Summary Khmer PDF"
          class="min-h-[460px] w-full flex-1 rounded-md border border-[var(--jl-border)] bg-white"
        />
        <div
          v-else
          class="flex min-h-[280px] flex-1 items-center justify-center rounded-md border border-dashed border-[var(--jl-border)] bg-[var(--jl-surface)] p-6 text-center text-xs text-[var(--jl-text-subtle)]"
        >
          {{ t('hr.payroll.pdfPrompt') }}
        </div>
      </div>
    </template>
  </UiSlideOverDrawer>
</template>
