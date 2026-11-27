<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Check, Lock, Wallet, XCircle } from 'lucide-vue-next'
import { useAppStore } from '~/stores/app'
import {
  extractApiError,
  useApiClient,
  type BudgetLine,
  type CashAdvance,
  type DocumentAttachment,
  type ExpenseClaim,
  type LeaveRequest,
  type SettleCashAdvanceRequest,
} from '~/composables/useApiClient'
import { formatMoney } from '~/composables/useCurrencyFormat'

export type HrOperationItem =
  | { kind: 'claim'; data: ExpenseClaim }
  | { kind: 'advance'; data: CashAdvance }
  | { kind: 'leave'; data: LeaveRequest }

interface Props {
  open: boolean
  item: HrOperationItem | null
  budgetLines?: BudgetLine[]
}

const props = withDefaults(defineProps<Props>(), {
  budgetLines: () => [],
})

const emit = defineEmits<{
  'update:open': [value: boolean]
  updated: []
}>()

const { t } = useI18n()
const appStore = useAppStore()
const api = useApiClient()

const actionBusy = ref(false)
const actionError = ref<string | null>(null)
const actionSuccess = ref<string | null>(null)

const rejectReason = ref('')
const rejectOpen = ref(false)
const createPaymentRequestOnApprove = ref(true)
const selectedBudgetLineId = ref('')
const settleAmount = ref('')
const settleMethod = ref<SettleCashAdvanceRequest['settlement_method']>('RECEIPT')
const settleNote = ref('')
const previewDoc = ref<{ attachment: DocumentAttachment; downloadUrl: string } | null>(null)

watch(
  () => [props.open, props.item],
  () => {
    actionError.value = null
    actionSuccess.value = null
    rejectOpen.value = false
    rejectReason.value = ''
    previewDoc.value = null
    if (props.item?.kind === 'advance') {
      settleAmount.value = props.item.data.remaining_amount
      settleNote.value = ''
    }
  },
)

const title = computed(() => {
  if (!props.item) return t('drawer.title')
  if (props.item.kind === 'leave') {
    return `${props.item.data.employee_name || props.item.data.request_no} · ${props.item.data.leave_type}`
  }
  return props.item.data.title
})

const subtitle = computed(() => {
  if (!props.item) return undefined
  if (props.item.kind === 'claim') return props.item.data.claim_no
  if (props.item.kind === 'advance') return props.item.data.advance_no
  return props.item.data.request_no
})

function statusVariant(
  status: string,
): 'success' | 'warning' | 'destructive' | 'gold' | 'default' {
  if (status === 'APPROVED' || status === 'PAID' || status === 'SETTLED') return 'success'
  if (status === 'PENDING' || status === 'PARTIALLY_SETTLED') return 'warning'
  if (status === 'REJECTED' || status === 'CANCELLED') return 'destructive'
  return 'default'
}

async function handleApproveClaim(): Promise<void> {
  if (props.item?.kind !== 'claim') return
  actionBusy.value = true
  actionError.value = null
  try {
    const { error } = await api.POST('/api/v1/hr/expense-claims/{id}/approve', {
      params: { path: { id: props.item.data.id } },
      body: {
        create_payment_request: createPaymentRequestOnApprove.value,
        budget_line_id: selectedBudgetLineId.value || null,
      },
    })
    if (error) {
      actionError.value = extractApiError(error, t('table.error')).message
      return
    }
    actionSuccess.value = t('hr.messages.approved')
    emit('updated')
    emit('update:open', false)
  } finally {
    actionBusy.value = false
  }
}

async function handleRejectClaim(): Promise<void> {
  if (props.item?.kind !== 'claim' || !rejectReason.value.trim()) return
  actionBusy.value = true
  actionError.value = null
  try {
    const { error } = await api.POST('/api/v1/hr/expense-claims/{id}/reject', {
      params: { path: { id: props.item.data.id } },
      body: { reason: rejectReason.value.trim() },
    })
    if (error) {
      actionError.value = extractApiError(error, t('table.error')).message
      return
    }
    emit('updated')
    emit('update:open', false)
  } finally {
    actionBusy.value = false
  }
}

async function handleApproveAdvance(): Promise<void> {
  if (props.item?.kind !== 'advance') return
  actionBusy.value = true
  actionError.value = null
  try {
    const { error } = await api.POST('/api/v1/hr/cash-advances/{id}/approve', {
      params: { path: { id: props.item.data.id } },
    })
    if (error) {
      actionError.value = extractApiError(error, t('table.error')).message
      return
    }
    emit('updated')
    emit('update:open', false)
  } finally {
    actionBusy.value = false
  }
}

async function handleSettleAdvance(): Promise<void> {
  if (props.item?.kind !== 'advance' || !settleAmount.value.trim()) return
  actionBusy.value = true
  actionError.value = null
  try {
    const { error } = await api.POST('/api/v1/hr/cash-advances/{id}/settle', {
      params: { path: { id: props.item.data.id } },
      body: {
        settled_amount: settleAmount.value.trim(),
        settlement_method: settleMethod.value,
        settlement_note: settleNote.value.trim() || null,
      },
    })
    if (error) {
      actionError.value = extractApiError(error, t('table.error')).message
      return
    }
    emit('updated')
    emit('update:open', false)
  } finally {
    actionBusy.value = false
  }
}

async function handleApproveLeave(): Promise<void> {
  if (props.item?.kind !== 'leave') return
  actionBusy.value = true
  actionError.value = null
  try {
    const { error } = await api.POST('/api/v1/hr/leave-requests/{id}/approve', {
      params: { path: { id: props.item.data.id } },
      body: {},
    })
    if (error) {
      actionError.value = extractApiError(error, t('table.error')).message
      return
    }
    emit('updated')
    emit('update:open', false)
  } finally {
    actionBusy.value = false
  }
}

async function handleRejectLeave(): Promise<void> {
  if (props.item?.kind !== 'leave' || !rejectReason.value.trim()) return
  actionBusy.value = true
  actionError.value = null
  try {
    const { error } = await api.POST('/api/v1/hr/leave-requests/{id}/reject', {
      params: { path: { id: props.item.data.id } },
      body: { reason: rejectReason.value.trim() },
    })
    if (error) {
      actionError.value = extractApiError(error, t('table.error')).message
      return
    }
    emit('updated')
    emit('update:open', false)
  } finally {
    actionBusy.value = false
  }
}
</script>

<template>
  <UiSlideOverDrawer
    :open="props.open"
    :title="title"
    :subtitle="subtitle"
    :side-by-side="props.item?.kind === 'claim'"
    @update:open="emit('update:open', $event)"
  >
    <template #header-actions>
      <UiBadge v-if="props.item" :variant="statusVariant(props.item.data.status)">
        {{ props.item.data.status }}
      </UiBadge>
    </template>

    <template #metadata>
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

      <!-- Expense Claim Detail -->
      <template v-if="props.item?.kind === 'claim'">
        <div class="rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-3.5 space-y-2">
          <div class="flex items-center justify-between text-xs">
            <span class="inline-flex items-center gap-1.5 font-semibold">
              <Lock class="h-3.5 w-3.5 text-[var(--jl-gold)]" />
              {{ t('expenses.drawer.lockedSnapshot') }}
            </span>
            <span class="font-mono text-[11px] text-[var(--jl-text-subtle)] tabular-nums">
              1 {{ props.item.data.currency_code }} = {{ props.item.data.exchange_rate_to_base }} {{ props.item.data.base_currency_code }}
            </span>
          </div>
          <div class="grid grid-cols-2 gap-3 text-xs">
            <div>
              <div class="text-[var(--jl-text-subtle)]">{{ t('expenses.drawer.originalTotal') }}</div>
              <div class="text-base font-semibold font-mono tabular-nums">
                {{ formatMoney(props.item.data.amount, props.item.data.currency_code, appStore.currencies) }}
              </div>
            </div>
            <div>
              <div class="text-[var(--jl-text-subtle)]">{{ t('expenses.drawer.lockedBaseTotal') }}</div>
              <div class="text-base font-semibold font-mono tabular-nums text-[var(--jl-accent)]">
                {{ formatMoney(props.item.data.base_amount, props.item.data.base_currency_code, appStore.currencies) }}
              </div>
            </div>
          </div>
        </div>

        <dl class="divide-y divide-[var(--jl-border)] rounded-md border border-[var(--jl-border)] text-xs">
          <div class="flex justify-between px-4 py-2">
            <dt class="text-[var(--jl-text-subtle)]">{{ t('hr.employees.fields.name') }}</dt>
            <dd class="font-medium">{{ props.item.data.employee_name || '—' }}</dd>
          </div>
          <div class="flex justify-between px-4 py-2">
            <dt class="text-[var(--jl-text-subtle)]">{{ t('hr.claims.claimDate') }}</dt>
            <dd class="tabular-nums">{{ new Date(props.item.data.claim_date).toLocaleDateString() }}</dd>
          </div>
          <div v-if="props.item.data.payment_request_id" class="flex justify-between px-4 py-2">
            <dt class="text-[var(--jl-text-subtle)]">{{ t('hr.payroll.actions.openFinanceRequest') }}</dt>
            <dd>
              <NuxtLink :to="`/expenses?focus=${props.item.data.payment_request_id}`" class="text-[var(--jl-accent)] underline">
                {{ t('table.inspect') }}
              </NuxtLink>
            </dd>
          </div>
          <div v-if="props.item.data.description" class="px-4 py-2.5">
            <dt class="text-[var(--jl-text-subtle)] mb-1">{{ t('expenses.fields.description') }}</dt>
            <dd>{{ props.item.data.description }}</dd>
          </div>
        </dl>

        <div
          v-if="props.item.data.status === 'PENDING' && appStore.canApproveHr"
          class="rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-3.5 space-y-2.5"
        >
          <label class="flex items-center gap-2 text-xs font-medium">
            <input v-model="createPaymentRequestOnApprove" type="checkbox" />
            <span>{{ t('hr.claims.createFinanceRequest') }}</span>
          </label>
          <select
            v-if="createPaymentRequestOnApprove"
            v-model="selectedBudgetLineId"
            class="flex h-8 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-2.5 text-xs"
          >
            <option value="">{{ t('budget.views.lines') }} (—)</option>
            <option v-for="l in props.budgetLines" :key="l.id" :value="l.id">
              {{ l.category_code }} — {{ l.name }}
            </option>
          </select>
        </div>
      </template>

      <!-- Cash Advance Detail -->
      <template v-if="props.item?.kind === 'advance'">
        <div class="grid grid-cols-3 gap-2.5">
          <div class="rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-2.5">
            <div class="text-[10px] uppercase text-[var(--jl-text-subtle)]">{{ t('expenses.columns.amount') }}</div>
            <div class="mt-0.5 text-sm font-semibold font-mono tabular-nums">
              {{ formatMoney(props.item.data.amount, props.item.data.currency_code, appStore.currencies) }}
            </div>
          </div>
          <div class="rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-2.5">
            <div class="text-[10px] uppercase text-[var(--jl-text-subtle)]">{{ t('hr.advances.settledAmount') }}</div>
            <div class="mt-0.5 text-sm font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
              {{ formatMoney(props.item.data.settled_amount, props.item.data.currency_code, appStore.currencies) }}
            </div>
          </div>
          <div class="rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-2.5">
            <div class="text-[10px] uppercase text-[var(--jl-text-subtle)]">{{ t('payments.columns.remaining') }}</div>
            <div class="mt-0.5 text-sm font-semibold font-mono tabular-nums text-[var(--jl-accent)]">
              {{ formatMoney(props.item.data.remaining_amount, props.item.data.currency_code, appStore.currencies) }}
            </div>
          </div>
        </div>

        <dl class="divide-y divide-[var(--jl-border)] rounded-md border border-[var(--jl-border)] text-xs">
          <div class="flex justify-between px-4 py-2">
            <dt class="text-[var(--jl-text-subtle)]">{{ t('hr.employees.fields.name') }}</dt>
            <dd class="font-medium">{{ props.item.data.employee_name || '—' }}</dd>
          </div>
          <div class="flex justify-between px-4 py-2">
            <dt class="text-[var(--jl-text-subtle)]">{{ t('hr.advances.requestedDate') }}</dt>
            <dd class="tabular-nums">{{ new Date(props.item.data.requested_date).toLocaleDateString() }}</dd>
          </div>
          <div v-if="props.item.data.settlement_method" class="flex justify-between px-4 py-2">
            <dt class="text-[var(--jl-text-subtle)]">{{ t('hr.advances.settlementMethod') }}</dt>
            <dd>{{ props.item.data.settlement_method }}</dd>
          </div>
          <div v-if="props.item.data.reason" class="px-4 py-2.5">
            <dt class="text-[var(--jl-text-subtle)] mb-1">{{ t('hr.advances.reason') }}</dt>
            <dd>{{ props.item.data.reason }}</dd>
          </div>
        </dl>

        <div
          v-if="(props.item.data.status === 'APPROVED' || props.item.data.status === 'PARTIALLY_SETTLED') && appStore.canApproveHr"
          class="rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-3.5 space-y-3"
        >
          <h3 class="text-xs font-semibold">{{ t('hr.advances.settleTitle') }}</h3>
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div class="space-y-1">
              <label class="block text-[11px] font-medium text-[var(--jl-text-muted)]">
                {{ t('hr.advances.settledAmount') }}
              </label>
              <UiInput v-model="settleAmount" class="font-mono tabular-nums" />
            </div>
            <div class="space-y-1">
              <label class="block text-[11px] font-medium text-[var(--jl-text-muted)]">
                {{ t('hr.advances.settlementMethod') }}
              </label>
              <select
                v-model="settleMethod"
                class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-xs"
              >
                <option value="RECEIPT">RECEIPT</option>
                <option value="PAYROLL_DEDUCTION">PAYROLL_DEDUCTION</option>
                <option value="CASH_RETURN">CASH_RETURN</option>
              </select>
            </div>
          </div>
          <UiInput v-model="settleNote" :placeholder="t('hr.advances.settlementNote')" />
          <div class="flex justify-end">
            <UiButton size="sm" variant="default" :disabled="actionBusy" @click="handleSettleAdvance">
              <Wallet class="h-3.5 w-3.5" />
              {{ t('hr.advances.actions.settle') }}
            </UiButton>
          </div>
        </div>
      </template>

      <!-- Leave Request Detail -->
      <template v-if="props.item?.kind === 'leave'">
        <dl class="divide-y divide-[var(--jl-border)] rounded-md border border-[var(--jl-border)] text-xs">
          <div class="flex justify-between px-4 py-2">
            <dt class="text-[var(--jl-text-subtle)]">{{ t('hr.employees.fields.name') }}</dt>
            <dd class="font-medium">{{ props.item.data.employee_name || '—' }}</dd>
          </div>
          <div class="flex justify-between px-4 py-2">
            <dt class="text-[var(--jl-text-subtle)]">{{ t('hr.leave.fields.leaveType') }}</dt>
            <dd><UiBadge variant="gold">{{ props.item.data.leave_type }}</UiBadge></dd>
          </div>
          <div class="flex justify-between px-4 py-2">
            <dt class="text-[var(--jl-text-subtle)]">{{ t('hr.leave.fields.dateRange') }}</dt>
            <dd class="font-mono tabular-nums">
              {{ props.item.data.start_date.slice(0, 10) }} → {{ props.item.data.end_date.slice(0, 10) }}
            </dd>
          </div>
          <div class="flex justify-between px-4 py-2">
            <dt class="text-[var(--jl-text-subtle)]">{{ t('hr.leave.fields.daysCount') }}</dt>
            <dd class="font-mono font-semibold tabular-nums">{{ props.item.data.days_count }}</dd>
          </div>
          <div v-if="props.item.data.reason" class="px-4 py-2.5">
            <dt class="text-[var(--jl-text-subtle)] mb-1">{{ t('hr.advances.reason') }}</dt>
            <dd>{{ props.item.data.reason }}</dd>
          </div>
          <div v-if="props.item.data.review_note" class="px-4 py-2.5">
            <dt class="text-[var(--jl-text-subtle)] mb-1">{{ t('hr.leave.fields.reviewNote') }}</dt>
            <dd>{{ props.item.data.review_note }}</dd>
          </div>
        </dl>
      </template>

      <!-- Reject Form -->
      <div
        v-if="rejectOpen"
        class="rounded-md border border-red-200 bg-red-50/70 p-3 space-y-2 dark:border-red-900 dark:bg-red-950/30"
      >
        <label class="block text-xs font-semibold text-red-800 dark:text-red-300">
          {{ t('expenses.actions.rejectReasonLabel') }}
        </label>
        <textarea
          v-model="rejectReason"
          rows="2"
          :placeholder="t('expenses.actions.rejectReasonPlaceholder')"
          class="w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 py-1.5 text-xs"
        />
        <div class="flex justify-end gap-2">
          <UiButton size="sm" variant="outline" @click="rejectOpen = false">
            {{ t('common.cancel') }}
          </UiButton>
          <UiButton
            size="sm"
            variant="destructive"
            :disabled="actionBusy || !rejectReason.trim()"
            @click="props.item?.kind === 'claim' ? handleRejectClaim() : handleRejectLeave()"
          >
            {{ t('expenses.actions.confirmReject') }}
          </UiButton>
        </div>
      </div>
    </template>

    <template v-if="props.item?.kind === 'claim'" #document>
      <div class="space-y-4">
        <h3 class="text-xs font-semibold uppercase tracking-wider text-[var(--jl-text-subtle)]">
          {{ t('receipts.sectionTitle') }}
        </h3>
        <FinanceReceiptUploadDropzone
          entity-type="EXPENSE_CLAIM"
          :entity-id="props.item.data.id"
          doc-type="RECEIPT"
          @preview="previewDoc = $event"
        />
        <div
          v-if="previewDoc"
          class="space-y-2 rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-3"
        >
          <div class="flex items-center justify-between text-xs">
            <span class="font-medium truncate">{{ previewDoc.attachment.file_name }}</span>
            <a :href="previewDoc.downloadUrl" target="_blank" rel="noopener noreferrer" class="text-[var(--jl-accent)] underline">
              {{ t('receipts.openExternal') }}
            </a>
          </div>
          <img
            v-if="previewDoc.attachment.mime_type.startsWith('image/')"
            :src="previewDoc.downloadUrl"
            :alt="previewDoc.attachment.file_name"
            class="max-h-96 w-full rounded border border-[var(--jl-border)] object-contain bg-white"
          />
          <iframe
            v-else
            :src="previewDoc.downloadUrl"
            title="Claim Receipt Preview"
            class="h-96 w-full rounded border border-[var(--jl-border)] bg-white"
          />
        </div>
      </div>
    </template>

    <template #footer>
      <div
        v-if="props.item && props.item.data.status === 'PENDING' && appStore.canApproveHr"
        class="flex flex-wrap items-center gap-2"
      >
        <UiButton
          size="sm"
          variant="default"
          :disabled="actionBusy"
          @click="
            props.item.kind === 'claim'
              ? handleApproveClaim()
              : props.item.kind === 'advance'
                ? handleApproveAdvance()
                : handleApproveLeave()
          "
        >
          <Check class="h-3.5 w-3.5" />
          {{ t('expenses.actions.approve') }}
        </UiButton>
        <UiButton
          v-if="props.item.kind !== 'advance'"
          size="sm"
          variant="destructive"
          :disabled="actionBusy"
          @click="rejectOpen = !rejectOpen"
        >
          <XCircle class="h-3.5 w-3.5" />
          {{ t('expenses.actions.reject') }}
        </UiButton>
      </div>
    </template>
  </UiSlideOverDrawer>
</template>
