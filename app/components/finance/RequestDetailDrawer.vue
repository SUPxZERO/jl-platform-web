<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  AlertTriangle,
  Check,
  FileText,
  Lock,
  ShieldAlert,
  XCircle,
} from 'lucide-vue-next'
import { useAppStore } from '~/stores/app'
import {
  extractApiError,
  useApiClient,
  type ApprovalStep,
  type DocumentAttachment,
  type PaymentRequest,
} from '~/composables/useApiClient'
import { formatMoney } from '~/composables/useCurrencyFormat'

interface Props {
  open: boolean
  requestId: string | null
  initialRequest?: PaymentRequest | null
}

const props = withDefaults(defineProps<Props>(), {
  initialRequest: null,
})

const emit = defineEmits<{
  'update:open': [value: boolean]
  updated: []
  'convert-commitment': [req: PaymentRequest]
}>()

const { t } = useI18n()
const appStore = useAppStore()
const api = useApiClient()

const detail = ref<PaymentRequest | null>(props.initialRequest)
const loading = ref(false)
const actionLoading = ref(false)
const actionError = ref<string | null>(null)
const actionSuccess = ref<string | null>(null)

const rejectModalOpen = ref(false)
const rejectReason = ref('')

const overrideModalOpen = ref(false)
const overrideReason = ref('')
const hardBlockMessage = ref<string | null>(null)

const justificationInput = ref('')

const previewDoc = ref<{ attachment: DocumentAttachment; downloadUrl: string } | null>(null)

async function loadDetail(): Promise<void> {
  if (!props.requestId) return
  loading.value = true
  actionError.value = null
  try {
    const { data, error } = await api.GET('/api/v1/requests/{id}', {
      params: { path: { id: props.requestId } },
    })
    if (error || !data) {
      throw new Error(extractApiError(error, t('table.error')).message)
    }
    detail.value = data.data
    justificationInput.value = data.data.over_budget_justification ?? ''
  } catch (err) {
    actionError.value = err instanceof Error ? err.message : t('table.error')
  } finally {
    loading.value = false
  }
}

watch(
  () => [props.open, props.requestId],
  ([open, id]) => {
    if (open && id) {
      actionError.value = null
      actionSuccess.value = null
      previewDoc.value = null
      detail.value = props.initialRequest
      void loadDetail()
    }
  },
  { immediate: true },
)

const approvalSteps = computed<ApprovalStep[]>(() => {
  const steps = detail.value?.approval_steps
  if (!Array.isArray(steps)) return []
  return steps as ApprovalStep[]
})

function statusVariant(
  status: string,
): 'success' | 'warning' | 'destructive' | 'gold' | 'default' {
  if (status === 'APPROVED' || status === 'PAID') return 'success'
  if (status === 'PENDING_APPROVAL' || status === 'PENDING') return 'warning'
  if (status === 'REJECTED' || status === 'CANCELLED') return 'destructive'
  if (status === 'COMMITTED') return 'gold'
  return 'default'
}

async function handleSubmitRequest(): Promise<void> {
  if (!detail.value) return
  actionLoading.value = true
  actionError.value = null
  actionSuccess.value = null
  try {
    const { data, error } = await api.POST('/api/v1/requests/{id}/submit', {
      params: { path: { id: detail.value.id } },
      body: {
        over_budget_justification: justificationInput.value.trim() || null,
      },
    })
    if (error || !data) {
      const parsed = extractApiError(error, t('table.error'))
      if (parsed.code === 'BUDGET_HARD_BLOCK') {
        hardBlockMessage.value = parsed.message
        overrideModalOpen.value = true
      }
      actionError.value = parsed.message
      return
    }
    detail.value = data.data
    actionSuccess.value = t('expenses.messages.submitted')
    emit('updated')
  } finally {
    actionLoading.value = false
  }
}

async function handleApprove(): Promise<void> {
  if (!detail.value) return
  actionLoading.value = true
  actionError.value = null
  actionSuccess.value = null
  try {
    const { data, error } = await api.POST('/api/v1/requests/{id}/approve', {
      params: { path: { id: detail.value.id } },
      body: { note: null },
    })
    if (error || !data) {
      actionError.value = extractApiError(error, t('table.error')).message
      return
    }
    detail.value = data.data
    actionSuccess.value = t('expenses.messages.approved')
    emit('updated')
  } finally {
    actionLoading.value = false
  }
}

async function handleConfirmReject(): Promise<void> {
  if (!detail.value || !rejectReason.value.trim()) return
  actionLoading.value = true
  actionError.value = null
  try {
    const { data, error } = await api.POST('/api/v1/requests/{id}/reject', {
      params: { path: { id: detail.value.id } },
      body: { note: rejectReason.value.trim() },
    })
    if (error || !data) {
      actionError.value = extractApiError(error, t('table.error')).message
      return
    }
    detail.value = data.data
    rejectReason.value = ''
    rejectModalOpen.value = false
    actionSuccess.value = t('expenses.messages.rejected')
    emit('updated')
  } finally {
    actionLoading.value = false
  }
}

async function handleEmergencyOverride(): Promise<void> {
  if (!detail.value || !overrideReason.value.trim()) return
  actionLoading.value = true
  actionError.value = null
  try {
    const { data, error } = await api.POST(
      '/api/v1/requests/{id}/emergency-override',
      {
        params: { path: { id: detail.value.id } },
        body: { reason: overrideReason.value.trim() },
      },
    )
    if (error || !data) {
      actionError.value = extractApiError(error, t('table.error')).message
      return
    }
    detail.value = data.data
    overrideReason.value = ''
    overrideModalOpen.value = false
    hardBlockMessage.value = null
    actionSuccess.value = t('expenses.messages.overrideGranted')
    emit('updated')
  } finally {
    actionLoading.value = false
  }
}

async function handleCancelRequest(): Promise<void> {
  if (!detail.value) return
  actionLoading.value = true
  actionError.value = null
  try {
    const { data, error } = await api.POST('/api/v1/requests/{id}/cancel', {
      params: { path: { id: detail.value.id } },
      body: { reason: null },
    })
    if (error || !data) {
      actionError.value = extractApiError(error, t('table.error')).message
      return
    }
    detail.value = data.data
    actionSuccess.value = t('expenses.messages.cancelled')
    emit('updated')
  } finally {
    actionLoading.value = false
  }
}

function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return (
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT' ||
    target.isContentEditable
  )
}

function handleDrawerKeydown(event: KeyboardEvent): void {
  if (!props.open || !detail.value || detail.value.status !== 'PENDING_APPROVAL') return
  if (rejectModalOpen.value || overrideModalOpen.value || isEditable(event.target)) return
  if (event.metaKey || event.ctrlKey || event.altKey) return

  if (event.key === 'a' || event.key === 'A') {
    event.preventDefault()
    void handleApprove()
  } else if (event.key === 'r' || event.key === 'R') {
    event.preventDefault()
    rejectModalOpen.value = true
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleDrawerKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleDrawerKeydown)
})
</script>

<template>
  <UiSlideOverDrawer
    :open="props.open"
    :title="detail?.title ?? t('drawer.title')"
    :subtitle="detail?.request_no"
    :side-by-side="true"
    @update:open="emit('update:open', $event)"
  >
    <template #header-actions>
      <UiBadge v-if="detail" :variant="statusVariant(detail.status)">
        {{ detail.status }}
      </UiBadge>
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
        <!-- Locked Historical FX Snapshot -->
        <div class="rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-3.5 space-y-2">
          <div class="flex items-center justify-between text-xs">
            <span class="inline-flex items-center gap-1.5 font-semibold text-[var(--jl-text)]">
              <Lock class="h-3.5 w-3.5 text-[var(--jl-gold)]" />
              {{ t('expenses.drawer.lockedSnapshot') }}
            </span>
            <span class="font-mono text-[11px] text-[var(--jl-text-subtle)] tabular-nums">
              1 {{ detail.currency_code }} = {{ detail.exchange_rate_to_base }} {{ detail.base_currency_code }}
            </span>
          </div>

          <div class="grid grid-cols-2 gap-3 pt-1">
            <div>
              <div class="text-[11px] text-[var(--jl-text-subtle)]">
                {{ t('expenses.drawer.originalTotal') }}
              </div>
              <div class="text-base font-semibold tabular-nums text-[var(--jl-text)]">
                {{ formatMoney(detail.total_amount, detail.currency_code, appStore.currencies) }}
              </div>
            </div>
            <div>
              <div class="text-[11px] text-[var(--jl-text-subtle)]">
                {{ t('expenses.drawer.lockedBaseTotal') }}
              </div>
              <div class="text-base font-semibold tabular-nums text-[var(--jl-accent)]">
                {{ formatMoney(detail.base_amount, detail.base_currency_code, appStore.currencies) }}
              </div>
            </div>
          </div>
        </div>

        <!-- Manual Tax Breakdown -->
        <dl class="divide-y divide-[var(--jl-border)] rounded-md border border-[var(--jl-border)]">
          <div class="flex items-center justify-between px-4 py-2 text-xs">
            <dt class="text-[var(--jl-text-subtle)]">{{ t('expenses.fields.subtotal') }}</dt>
            <dd class="font-mono tabular-nums text-[var(--jl-text)]">
              {{ formatMoney(detail.subtotal_amount, detail.currency_code, appStore.currencies) }}
            </dd>
          </div>
          <div class="flex items-center justify-between px-4 py-2 text-xs">
            <dt class="text-[var(--jl-text-subtle)]">{{ t('expenses.fields.taxAmount') }}</dt>
            <dd class="font-mono tabular-nums text-[var(--jl-text)]">
              {{ formatMoney(detail.tax_amount, detail.currency_code, appStore.currencies) }}
            </dd>
          </div>
          <div class="flex items-center justify-between px-4 py-2 text-xs">
            <dt class="text-[var(--jl-text-subtle)]">{{ t('expenses.fields.taxInvoiceNo') }}</dt>
            <dd class="font-mono tabular-nums text-[var(--jl-text)]">
              {{ detail.tax_invoice_no || '—' }}
            </dd>
          </div>
          <div class="flex items-center justify-between px-4 py-2 text-xs">
            <dt class="text-[var(--jl-text-subtle)]">{{ t('expenses.fields.neededByDate') }}</dt>
            <dd class="tabular-nums text-[var(--jl-text)]">
              {{ detail.needed_by_date ? new Date(detail.needed_by_date).toLocaleDateString() : '—' }}
            </dd>
          </div>
          <div v-if="detail.description" class="px-4 py-2.5 text-xs">
            <dt class="text-[var(--jl-text-subtle)] mb-1">{{ t('expenses.fields.description') }}</dt>
            <dd class="text-[var(--jl-text)] whitespace-pre-wrap">{{ detail.description }}</dd>
          </div>
        </dl>

        <DynamicCustomFields
          :model-value="(detail.custom_fields as Record<string, unknown>) ?? {}"
          entity-type="PAYMENT_REQUEST"
          :readonly="true"
        />

        <!-- Over-Budget / Emergency Override Notice -->
        <div
          v-if="detail.over_budget_justification"
          class="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200"
        >
          <div class="flex items-center gap-1.5 font-semibold">
            <AlertTriangle class="h-3.5 w-3.5" />
            {{ t('expenses.drawer.overBudgetNote') }}
          </div>
          <p class="mt-1">{{ detail.over_budget_justification }}</p>
        </div>

        <div
          v-if="detail.emergency_override_reason"
          class="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-900 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200"
        >
          <div class="flex items-center gap-1.5 font-semibold">
            <ShieldAlert class="h-3.5 w-3.5" />
            {{ t('expenses.drawer.overrideLogged') }}
          </div>
          <p class="mt-1">{{ detail.emergency_override_reason }}</p>
        </div>

        <!-- Draft Soft Warning Input -->
        <div v-if="detail.status === 'DRAFT'" class="space-y-1.5">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">
            {{ t('expenses.fields.overBudgetJustification') }}
          </label>
          <textarea
            v-model="justificationInput"
            rows="2"
            :placeholder="t('expenses.fields.overBudgetPlaceholder')"
            class="w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 py-2 text-xs text-[var(--jl-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--jl-ring)]"
          />
        </div>

        <!-- Approval Timeline -->
        <div class="space-y-2">
          <h3 class="text-xs font-semibold uppercase tracking-wider text-[var(--jl-text-subtle)]">
            {{ t('expenses.drawer.approvalTimeline') }}
          </h3>
          <div
            v-if="approvalSteps.length === 0"
            class="rounded-md border border-[var(--jl-border)] px-3 py-2 text-xs text-[var(--jl-text-subtle)]"
          >
            {{ t('expenses.drawer.noApprovalSteps') }}
          </div>
          <div v-else class="space-y-2">
            <div
              v-for="step in approvalSteps"
              :key="step.id"
              class="flex items-center justify-between gap-2 rounded-md border border-[var(--jl-border)] px-3 py-2 text-xs"
            >
              <div>
                <div class="font-medium text-[var(--jl-text)]">
                  #{{ step.step_order }} · {{ step.required_role }}
                </div>
                <div v-if="step.decision_note" class="text-[11px] text-[var(--jl-text-subtle)]">
                  {{ step.decision_note }}
                </div>
              </div>
              <UiBadge :variant="statusVariant(step.status)">
                {{ step.status }}
              </UiBadge>
            </div>
          </div>
        </div>

        <!-- Reject Reason Dialog -->
        <div
          v-if="rejectModalOpen"
          class="rounded-md border border-red-200 bg-red-50/70 p-3 space-y-2 dark:border-red-900 dark:bg-red-950/30"
        >
          <label class="block text-xs font-semibold text-red-800 dark:text-red-300">
            {{ t('expenses.actions.rejectReasonLabel') }}
          </label>
          <textarea
            v-model="rejectReason"
            rows="2"
            :placeholder="t('expenses.actions.rejectReasonPlaceholder')"
            class="w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 py-1.5 text-xs text-[var(--jl-text)]"
          />
          <div class="flex justify-end gap-2">
            <UiButton size="sm" variant="outline" @click="rejectModalOpen = false">
              {{ t('common.cancel') }}
            </UiButton>
            <UiButton
              size="sm"
              variant="destructive"
              :disabled="actionLoading || !rejectReason.trim()"
              @click="handleConfirmReject"
            >
              {{ t('expenses.actions.confirmReject') }}
            </UiButton>
          </div>
        </div>

        <!-- Hard Block Emergency Override Modal -->
        <div
          v-if="overrideModalOpen"
          class="rounded-md border border-amber-300 bg-amber-50 p-3 space-y-2 dark:border-amber-800 dark:bg-amber-950/40"
        >
          <div class="flex items-center gap-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200">
            <ShieldAlert class="h-4 w-4" />
            {{ t('expenses.actions.overrideTitle') }}
          </div>
          <p v-if="hardBlockMessage" class="text-xs text-amber-800 dark:text-amber-300">
            {{ hardBlockMessage }}
          </p>
          <textarea
            v-model="overrideReason"
            rows="2"
            :placeholder="t('expenses.actions.overrideReasonPlaceholder')"
            class="w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 py-1.5 text-xs text-[var(--jl-text)]"
          />
          <div class="flex flex-wrap items-center justify-between gap-2">
            <NuxtLink to="/budget" class="text-xs underline text-[var(--jl-accent)]">
              {{ t('expenses.actions.goToBudgetTransfer') }}
            </NuxtLink>
            <div class="flex gap-2">
              <UiButton size="sm" variant="outline" @click="overrideModalOpen = false">
                {{ t('common.cancel') }}
              </UiButton>
              <UiButton
                v-if="appStore.canOverrideBudget"
                size="sm"
                variant="default"
                :disabled="actionLoading || !overrideReason.trim()"
                @click="handleEmergencyOverride"
              >
                {{ t('expenses.actions.grantOverride') }}
              </UiButton>
            </div>
          </div>
        </div>
      </template>
    </template>

    <template #document>
      <div v-if="detail" class="space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="text-xs font-semibold uppercase tracking-wider text-[var(--jl-text-subtle)]">
            {{ t('receipts.sectionTitle') }}
          </h3>
        </div>

        <FinanceReceiptUploadDropzone
          entity-type="PAYMENT_REQUEST"
          :entity-id="detail.id"
          doc-type="RECEIPT"
          @preview="previewDoc = $event"
        />

        <div
          v-if="previewDoc"
          class="space-y-2 rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-3"
        >
          <div class="flex items-center justify-between text-xs">
            <span class="font-medium truncate">{{ previewDoc.attachment.file_name }}</span>
            <a
              :href="previewDoc.downloadUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="text-[var(--jl-accent)] underline"
            >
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
            title="Receipt PDF Preview"
            class="h-96 w-full rounded border border-[var(--jl-border)] bg-white"
          />
        </div>
        <div
          v-else
          class="flex min-h-[220px] flex-col items-center justify-center gap-2 rounded-md border border-dashed border-[var(--jl-border)] bg-[var(--jl-surface)] p-6 text-center text-xs text-[var(--jl-text-subtle)]"
        >
          <FileText class="h-6 w-6 opacity-50" />
          <span>{{ t('receipts.selectToPreview') }}</span>
        </div>
      </div>
    </template>

    <template #footer>
      <div v-if="detail" class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-2">
          <UiButton
            v-if="detail.status === 'DRAFT'"
            size="sm"
            variant="default"
            :disabled="actionLoading"
            @click="handleSubmitRequest"
          >
            {{ t('expenses.actions.submit') }}
          </UiButton>

          <template v-if="detail.status === 'PENDING_APPROVAL'">
            <UiButton
              size="sm"
              variant="default"
              :disabled="actionLoading"
              @click="handleApprove"
            >
              <Check class="h-3.5 w-3.5" />
              {{ t('expenses.actions.approve') }} (A)
            </UiButton>
            <UiButton
              size="sm"
              variant="destructive"
              :disabled="actionLoading"
              @click="rejectModalOpen = !rejectModalOpen"
            >
              <XCircle class="h-3.5 w-3.5" />
              {{ t('expenses.actions.reject') }} (R)
            </UiButton>
            <UiButton
              v-if="appStore.canOverrideBudget && !detail.emergency_override_at"
              size="sm"
              variant="outline"
              :disabled="actionLoading"
              @click="overrideModalOpen = !overrideModalOpen"
            >
              <ShieldAlert class="h-3.5 w-3.5" />
              {{ t('expenses.actions.override') }}
            </UiButton>
          </template>

          <UiButton
            v-if="detail.status === 'APPROVED'"
            size="sm"
            variant="default"
            @click="emit('convert-commitment', detail)"
          >
            {{ t('expenses.actions.convertCommitment') }}
          </UiButton>
        </div>

        <UiButton
          v-if="detail.status === 'DRAFT' || detail.status === 'PENDING_APPROVAL'"
          size="sm"
          variant="outline"
          :disabled="actionLoading"
          @click="handleCancelRequest"
        >
          {{ t('expenses.actions.cancelRequest') }}
        </UiButton>
      </div>
    </template>
  </UiSlideOverDrawer>
</template>
