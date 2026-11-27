<script setup lang="ts">
import { ref, watch } from 'vue'
import { Edit3, FileText, Lock, Save, UploadCloud, Eye } from 'lucide-vue-next'
import { useAppStore } from '~/stores/app'
import {
  extractApiError,
  useApiClient,
  type Employee,
  type UpdateEmployeeRequest,
} from '~/composables/useApiClient'
import { formatMoney } from '~/composables/useCurrencyFormat'

interface Props {
  open: boolean
  employeeId: string | null
  initialEmployee?: Employee | null
}

const props = withDefaults(defineProps<Props>(), {
  initialEmployee: null,
})

const emit = defineEmits<{
  'update:open': [value: boolean]
  updated: []
}>()

const { t } = useI18n()
const appStore = useAppStore()
const api = useApiClient()

const detail = ref<Employee | null>(props.initialEmployee)
const loading = ref(false)
const saving = ref(false)
const editing = ref(false)
const actionError = ref<string | null>(null)
const actionSuccess = ref<string | null>(null)

const docUploading = ref<'CONTRACT' | 'NATIONAL_ID' | null>(null)
const previewDoc = ref<{ docType: 'CONTRACT' | 'NATIONAL_ID'; url: string; key: string } | null>(null)
const contractInputRef = ref<HTMLInputElement | null>(null)
const nationalIdInputRef = ref<HTMLInputElement | null>(null)

const editForm = ref<{
  department_id: string
  name: string
  job_title: string
  email: string
  phone: string
  hire_date: string
  base_salary: string
  currency_code: string
  bank_name: string
  bank_account_no: string
  status: NonNullable<UpdateEmployeeRequest['status']>
}>({
  department_id: '',
  name: '',
  job_title: '',
  email: '',
  phone: '',
  hire_date: '',
  base_salary: '',
  currency_code: 'USD',
  bank_name: '',
  bank_account_no: '',
  status: 'ACTIVE',
})

function syncEditForm(emp: Employee): void {
  editForm.value = {
    department_id: emp.department_id,
    name: emp.name,
    job_title: emp.job_title,
    email: emp.email ?? '',
    phone: emp.phone ?? '',
    hire_date: emp.hire_date ? emp.hire_date.slice(0, 10) : '',
    base_salary: emp.base_salary ?? '',
    currency_code: emp.currency_code,
    bank_name: emp.bank_name ?? '',
    bank_account_no: emp.bank_account_no ?? '',
    status: emp.status,
  }
}

async function loadDetail(): Promise<void> {
  if (!props.employeeId) return
  loading.value = true
  actionError.value = null
  try {
    const { data, error } = await api.GET('/api/v1/hr/employees/{id}', {
      params: { path: { id: props.employeeId } },
    })
    if (error || !data) {
      throw new Error(extractApiError(error, t('table.error')).message)
    }
    detail.value = data.data
    syncEditForm(data.data)
  } catch (err) {
    actionError.value = err instanceof Error ? err.message : t('table.error')
  } finally {
    loading.value = false
  }
}

watch(
  () => [props.open, props.employeeId],
  ([open, id]) => {
    if (open && id) {
      editing.value = false
      actionError.value = null
      actionSuccess.value = null
      previewDoc.value = null
      detail.value = props.initialEmployee
      if (props.initialEmployee) {
        syncEditForm(props.initialEmployee)
      }
      void loadDetail()
    }
  },
  { immediate: true },
)

function statusVariant(
  status: string,
): 'success' | 'warning' | 'destructive' | 'gold' | 'default' {
  if (status === 'ACTIVE') return 'success'
  if (status === 'ON_LEAVE') return 'gold'
  if (status === 'SUSPENDED') return 'warning'
  if (status === 'TERMINATED') return 'destructive'
  return 'default'
}

async function handleSaveEdit(): Promise<void> {
  if (!detail.value) return
  saving.value = true
  actionError.value = null
  actionSuccess.value = null
  try {
    const body: UpdateEmployeeRequest = {
      department_id: editForm.value.department_id,
      name: editForm.value.name.trim(),
      job_title: editForm.value.job_title.trim(),
      email: editForm.value.email.trim() || null,
      phone: editForm.value.phone.trim() || null,
      hire_date: editForm.value.hire_date || null,
      status: editForm.value.status,
    }
    if (!detail.value.salary_redacted && editForm.value.base_salary.trim()) {
      body.base_salary = editForm.value.base_salary.trim()
      body.currency_code = editForm.value.currency_code
      body.bank_name = editForm.value.bank_name.trim() || null
      body.bank_account_no = editForm.value.bank_account_no.trim() || null
    }
    const { data, error } = await api.PATCH('/api/v1/hr/employees/{id}', {
      params: { path: { id: detail.value.id } },
      body,
    })
    if (error || !data) {
      actionError.value = extractApiError(error, t('table.error')).message
      return
    }
    detail.value = data.data
    syncEditForm(data.data)
    editing.value = false
    actionSuccess.value = t('hr.employees.messages.updated')
    emit('updated')
  } finally {
    saving.value = false
  }
}

async function uploadEmployeeDoc(
  docType: 'CONTRACT' | 'NATIONAL_ID',
  event: Event,
): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file || !detail.value) return

  docUploading.value = docType
  actionError.value = null
  actionSuccess.value = null
  try {
    const mimeType = file.type || 'application/octet-stream'
    const { data, error } = await api.POST('/api/v1/hr/employees/{id}/documents/presign', {
      params: { path: { id: detail.value.id } },
      body: {
        doc_type: docType,
        file_name: file.name,
        mime_type: mimeType,
        size_bytes: file.size,
        mark_uploaded: true,
      },
    })
    if (error || !data) {
      actionError.value = extractApiError(error, t('receipts.uploadFailed')).message
      return
    }
    if (data.data.storageProvider === 'R2') {
      const putRes = await fetch(data.data.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': mimeType },
        body: file,
      })
      if (!putRes.ok) {
        actionError.value = t('receipts.uploadFailed')
        return
      }
    }
    actionSuccess.value = `${file.name} (${data.data.storageProvider})`
    await loadDetail()
    emit('updated')
  } finally {
    docUploading.value = null
  }
}

async function previewEmployeeDoc(docType: 'CONTRACT' | 'NATIONAL_ID'): Promise<void> {
  if (!detail.value) return
  actionError.value = null
  const { data, error } = await api.GET(
    '/api/v1/hr/employees/{id}/documents/{docType}/download',
    {
      params: { path: { id: detail.value.id, docType } },
    },
  )
  if (error || !data) {
    actionError.value = extractApiError(error, t('receipts.previewFailed')).message
    return
  }
  previewDoc.value = {
    docType,
    url: data.data.downloadUrl,
    key: data.data.storage_key,
  }
}

function isImageUrl(keyOrUrl: string): boolean {
  return /\.(png|jpe?g|webp|gif)$/i.test(keyOrUrl.split('?')[0] ?? '')
}
</script>

<template>
  <UiSlideOverDrawer
    :open="props.open"
    :title="detail?.name ?? t('drawer.title')"
    :subtitle="detail ? `${detail.employee_code} · ${detail.job_title}` : undefined"
    :side-by-side="true"
    @update:open="emit('update:open', $event)"
  >
    <template #header-actions>
      <UiBadge v-if="detail" :variant="statusVariant(detail.status)">
        {{ detail.status }}
      </UiBadge>
      <UiButton
        v-if="detail && appStore.canManageHr"
        size="sm"
        variant="outline"
        @click="editing = !editing"
      >
        <Edit3 class="h-3.5 w-3.5" />
        {{ editing ? t('common.cancel') : t('hr.employees.actions.edit') }}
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
        <!-- Edit Mode -->
        <form v-if="editing" class="space-y-3" @submit.prevent="handleSaveEdit">
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div class="space-y-1">
              <label class="block text-xs font-medium text-[var(--jl-text-muted)]">
                {{ t('hr.employees.fields.name') }}
              </label>
              <UiInput v-model="editForm.name" />
            </div>
            <div class="space-y-1">
              <label class="block text-xs font-medium text-[var(--jl-text-muted)]">
                {{ t('hr.employees.fields.jobTitle') }}
              </label>
              <UiInput v-model="editForm.job_title" />
            </div>
            <div class="space-y-1">
              <label class="block text-xs font-medium text-[var(--jl-text-muted)]">
                {{ t('nav.departments') }}
              </label>
              <select
                v-model="editForm.department_id"
                class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm"
              >
                <option v-for="d in appStore.departments" :key="d.id" :value="d.id">
                  {{ d.name }} ({{ d.code }})
                </option>
              </select>
            </div>
            <div class="space-y-1">
              <label class="block text-xs font-medium text-[var(--jl-text-muted)]">
                {{ t('table.columns.status') }}
              </label>
              <select
                v-model="editForm.status"
                class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm"
              >
                <option value="ACTIVE">ACTIVE</option>
                <option value="ON_LEAVE">ON_LEAVE</option>
                <option value="SUSPENDED">SUSPENDED</option>
                <option value="TERMINATED">TERMINATED</option>
              </select>
            </div>
            <div class="space-y-1">
              <label class="block text-xs font-medium text-[var(--jl-text-muted)]">
                {{ t('hr.employees.fields.email') }}
              </label>
              <UiInput v-model="editForm.email" type="email" />
            </div>
            <div class="space-y-1">
              <label class="block text-xs font-medium text-[var(--jl-text-muted)]">
                {{ t('hr.employees.fields.phone') }}
              </label>
              <UiInput v-model="editForm.phone" />
            </div>
            <div class="space-y-1">
              <label class="block text-xs font-medium text-[var(--jl-text-muted)]">
                {{ t('hr.employees.fields.hireDate') }}
              </label>
              <input
                v-model="editForm.hire_date"
                type="date"
                class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm"
              />
            </div>

            <template v-if="!detail.salary_redacted">
              <div class="space-y-1">
                <label class="block text-xs font-medium text-[var(--jl-text-muted)]">
                  {{ t('hr.employees.fields.baseSalary') }}
                </label>
                <UiInput v-model="editForm.base_salary" class="font-mono tabular-nums" />
              </div>
              <div class="space-y-1">
                <label class="block text-xs font-medium text-[var(--jl-text-muted)]">
                  {{ t('header.currency') }}
                </label>
                <select
                  v-model="editForm.currency_code"
                  class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm"
                >
                  <option v-for="c in appStore.activeCurrencies" :key="c.code" :value="c.code">
                    {{ c.code }} ({{ c.symbol }})
                  </option>
                </select>
              </div>
              <div class="space-y-1">
                <label class="block text-xs font-medium text-[var(--jl-text-muted)]">
                  {{ t('payees.fields.bankName') }}
                </label>
                <UiInput v-model="editForm.bank_name" />
              </div>
              <div class="space-y-1">
                <label class="block text-xs font-medium text-[var(--jl-text-muted)]">
                  {{ t('payees.fields.bankAccount') }}
                </label>
                <UiInput v-model="editForm.bank_account_no" class="font-mono tabular-nums" />
              </div>
            </template>
          </div>

          <div class="flex justify-end gap-2 pt-2">
            <UiButton type="button" size="sm" variant="outline" @click="editing = false">
              {{ t('common.cancel') }}
            </UiButton>
            <UiButton type="submit" size="sm" variant="default" :disabled="saving">
              <Save class="h-3.5 w-3.5" />
              {{ saving ? t('common.saving') : t('hr.employees.actions.save') }}
            </UiButton>
          </div>
        </form>

        <!-- View Mode -->
        <template v-else>
          <dl class="divide-y divide-[var(--jl-border)] rounded-md border border-[var(--jl-border)]">
            <div class="flex items-center justify-between px-4 py-2 text-xs">
              <dt class="text-[var(--jl-text-subtle)]">{{ t('hr.employees.fields.code') }}</dt>
              <dd class="font-mono font-semibold tabular-nums">{{ detail.employee_code }}</dd>
            </div>
            <div class="flex items-center justify-between px-4 py-2 text-xs">
              <dt class="text-[var(--jl-text-subtle)]">{{ t('nav.departments') }}</dt>
              <dd>{{ detail.department_name || '—' }}</dd>
            </div>
            <div class="flex items-center justify-between px-4 py-2 text-xs">
              <dt class="text-[var(--jl-text-subtle)]">{{ t('hr.employees.fields.jobTitle') }}</dt>
              <dd>{{ detail.job_title }}</dd>
            </div>
            <div class="flex items-center justify-between px-4 py-2 text-xs">
              <dt class="text-[var(--jl-text-subtle)]">{{ t('hr.employees.fields.email') }}</dt>
              <dd class="font-mono">{{ detail.email || '—' }}</dd>
            </div>
            <div class="flex items-center justify-between px-4 py-2 text-xs">
              <dt class="text-[var(--jl-text-subtle)]">{{ t('hr.employees.fields.phone') }}</dt>
              <dd class="font-mono tabular-nums">{{ detail.phone || '—' }}</dd>
            </div>
            <div class="flex items-center justify-between px-4 py-2 text-xs">
              <dt class="text-[var(--jl-text-subtle)]">{{ t('hr.employees.fields.hireDate') }}</dt>
              <dd class="tabular-nums">
                {{ detail.hire_date ? new Date(detail.hire_date).toLocaleDateString() : '—' }}
              </dd>
            </div>
          </dl>

          <!-- Compensation & Bank RBAC Card -->
          <div class="rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-4 space-y-2">
            <div class="flex items-center justify-between">
              <h3 class="text-xs font-semibold uppercase tracking-wider text-[var(--jl-text-subtle)]">
                {{ t('hr.employees.compensationTitle') }}
              </h3>
              <UiBadge v-if="detail.salary_redacted || detail.base_salary === null" variant="warning">
                <Lock class="h-3 w-3" />
                {{ t('hr.employees.redactedBadge') }}
              </UiBadge>
            </div>

            <p
              v-if="detail.salary_redacted || detail.base_salary === null"
              class="text-xs text-[var(--jl-text-muted)]"
            >
              {{ t('hr.employees.salaryRedactedNotice') }}
            </p>

            <dl v-else class="grid grid-cols-2 gap-3 pt-1 text-xs">
              <div>
                <dt class="text-[var(--jl-text-subtle)]">{{ t('hr.employees.fields.baseSalary') }}</dt>
                <dd class="mt-0.5 text-base font-semibold font-mono tabular-nums text-[var(--jl-accent)]">
                  {{ formatMoney(detail.base_salary, detail.currency_code, appStore.currencies) }}
                </dd>
              </div>
              <div>
                <dt class="text-[var(--jl-text-subtle)]">{{ t('payees.fields.bankName') }}</dt>
                <dd class="mt-0.5 font-medium text-[var(--jl-text)]">
                  {{ detail.bank_name || '—' }}
                </dd>
                <dd class="font-mono text-[11px] text-[var(--jl-text-subtle)] tabular-nums">
                  {{ detail.bank_account_no || '—' }}
                </dd>
              </div>
            </dl>
          </div>
        </template>
      </template>
    </template>

    <template #document>
      <div v-if="detail" class="space-y-4">
        <h3 class="text-xs font-semibold uppercase tracking-wider text-[var(--jl-text-subtle)]">
          {{ t('hr.employees.documentsTitle') }}
        </h3>

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <!-- Contract Card -->
          <div class="rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-3 space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-xs font-semibold text-[var(--jl-text)]">
                {{ t('hr.employees.docContract') }}
              </span>
              <UiBadge :variant="detail.contract_doc_key ? 'success' : 'default'">
                {{ detail.contract_doc_key ? t('hr.employees.docUploaded') : t('hr.employees.docMissing') }}
              </UiBadge>
            </div>
            <div class="flex flex-wrap gap-2">
              <input
                ref="contractInputRef"
                type="file"
                accept=".pdf,image/*"
                class="hidden"
                @change="uploadEmployeeDoc('CONTRACT', $event)"
              />
              <UiButton
                v-if="appStore.canManageHr"
                size="sm"
                variant="outline"
                :disabled="docUploading === 'CONTRACT'"
                @click="contractInputRef?.click()"
              >
                <UploadCloud class="h-3.5 w-3.5" />
                {{ docUploading === 'CONTRACT' ? t('receipts.uploading') : t('hr.employees.uploadDoc') }}
              </UiButton>
              <UiButton
                v-if="detail.contract_doc_key"
                size="sm"
                variant="default"
                @click="previewEmployeeDoc('CONTRACT')"
              >
                <Eye class="h-3.5 w-3.5" />
                {{ t('receipts.preview') }}
              </UiButton>
            </div>
          </div>

          <!-- National ID / Passport Card -->
          <div class="rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-3 space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-xs font-semibold text-[var(--jl-text)]">
                {{ t('hr.employees.docNationalId') }}
              </span>
              <UiBadge :variant="detail.id_doc_key ? 'success' : 'default'">
                {{ detail.id_doc_key ? t('hr.employees.docUploaded') : t('hr.employees.docMissing') }}
              </UiBadge>
            </div>
            <div class="flex flex-wrap gap-2">
              <input
                ref="nationalIdInputRef"
                type="file"
                accept=".pdf,image/*"
                class="hidden"
                @change="uploadEmployeeDoc('NATIONAL_ID', $event)"
              />
              <UiButton
                v-if="appStore.canManageHr"
                size="sm"
                variant="outline"
                :disabled="docUploading === 'NATIONAL_ID'"
                @click="nationalIdInputRef?.click()"
              >
                <UploadCloud class="h-3.5 w-3.5" />
                {{ docUploading === 'NATIONAL_ID' ? t('receipts.uploading') : t('hr.employees.uploadDoc') }}
              </UiButton>
              <UiButton
                v-if="detail.id_doc_key"
                size="sm"
                variant="default"
                @click="previewEmployeeDoc('NATIONAL_ID')"
              >
                <Eye class="h-3.5 w-3.5" />
                {{ t('receipts.preview') }}
              </UiButton>
            </div>
          </div>
        </div>

        <div
          v-if="previewDoc"
          class="space-y-2 rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-3"
        >
          <div class="flex items-center justify-between text-xs">
            <span class="font-medium">{{ previewDoc.docType }}</span>
            <a
              :href="previewDoc.url"
              target="_blank"
              rel="noopener noreferrer"
              class="text-[var(--jl-accent)] underline"
            >
              {{ t('receipts.openExternal') }}
            </a>
          </div>
          <img
            v-if="isImageUrl(previewDoc.key)"
            :src="previewDoc.url"
            :alt="previewDoc.docType"
            class="max-h-96 w-full rounded border border-[var(--jl-border)] object-contain bg-white"
          />
          <iframe
            v-else
            :src="previewDoc.url"
            title="Employee Document Preview"
            class="h-96 w-full rounded border border-[var(--jl-border)] bg-white"
          />
        </div>
        <div
          v-else
          class="flex min-h-[220px] flex-col items-center justify-center gap-2 rounded-md border border-dashed border-[var(--jl-border)] bg-[var(--jl-surface)] p-6 text-center text-xs text-[var(--jl-text-subtle)]"
        >
          <FileText class="h-6 w-6 opacity-50" />
          <span>{{ t('hr.employees.docPreviewHint') }}</span>
        </div>
      </div>
    </template>
  </UiSlideOverDrawer>
</template>
