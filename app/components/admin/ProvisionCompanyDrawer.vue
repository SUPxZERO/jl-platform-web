<script setup lang="ts">
import { ref } from 'vue'
import { Building2, CheckCircle2, Plus, Trash2 } from 'lucide-vue-next'
import { useAppStore } from '~/stores/app'
import {
  extractApiError,
  useApiClient,
  type ProvisionCompanyResponse,
} from '~/composables/useApiClient'

interface Props {
  open: boolean
}

const props = defineProps<Props>()
const emit = defineEmits<{
  'update:open': [value: boolean]
  provisioned: [payload: ProvisionCompanyResponse['data']]
}>()

const { t } = useI18n()
const appStore = useAppStore()
const api = useApiClient()

const busy = ref(false)
const errorMsg = ref<string | null>(null)
const provisionedResult = ref<ProvisionCompanyResponse['data'] | null>(null)

const form = ref({
  name: '',
  legal_name: '',
  accent_color: '#1E293B',
  fiscal_year_start_month: '1',
  khr_rate_to_base: '4065.000000',
  owner_name: '',
  owner_email: '',
  owner_password: '',
  departments: [
    { code: 'FIN', name: 'Finance' },
    { code: 'OPS', name: 'Operations' },
  ],
})

function addDepartmentRow(): void {
  form.value.departments.push({ code: '', name: '' })
}

function removeDepartmentRow(idx: number): void {
  if (form.value.departments.length <= 1) return
  form.value.departments.splice(idx, 1)
}

async function handleProvision(): Promise<void> {
  errorMsg.value = null
  if (
    !form.value.name.trim() ||
    !form.value.legal_name.trim() ||
    !form.value.owner_email.trim() ||
    !form.value.owner_name.trim() ||
    form.value.owner_password.length < 8
  ) {
    errorMsg.value = t('adminStudio.companyWizard.errors.required')
    return
  }

  busy.value = true
  try {
    const { data, error } = await api.POST('/api/v1/admin/companies', {
      body: {
        name: form.value.name.trim(),
        legal_name: form.value.legal_name.trim(),
        accent_color: form.value.accent_color.trim(),
        fiscal_year_start_month: Math.min(12, Math.max(1, Number.parseInt(form.value.fiscal_year_start_month, 10) || 1)),
        khr_rate_to_base: form.value.khr_rate_to_base.trim() || '4065.000000',
        departments: form.value.departments
          .filter((d) => d.code.trim() && d.name.trim())
          .map((d) => ({ code: d.code.trim().toUpperCase(), name: d.name.trim() })),
        owner_name: form.value.owner_name.trim(),
        owner_email: form.value.owner_email.trim(),
        owner_password: form.value.owner_password,
      },
    })
    if (error || !data) {
      errorMsg.value = extractApiError(error, t('table.error')).message
      return
    }
    provisionedResult.value = data.data
    appStore.companies.push({
      id: data.data.company.id,
      name: data.data.company.name,
      legalName: data.data.company.legal_name,
      accentColor: data.data.company.accent_color,
      baseCurrency: 'USD',
      logoUrl: data.data.company.logo_url,
    })
    emit('provisioned', data.data)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <UiSlideOverDrawer
    :open="props.open"
    :title="t('adminStudio.companyWizard.title')"
    :subtitle="t('adminStudio.companyWizard.subtitle')"
    @update:open="emit('update:open', $event)"
  >
    <template #metadata>
      <div
        v-if="errorMsg"
        class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
      >
        {{ errorMsg }}
      </div>

      <div
        v-if="provisionedResult"
        class="space-y-3 rounded-md border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
      >
        <div class="flex items-center gap-2 font-semibold">
          <CheckCircle2 class="h-4 w-4" />
          <span>{{ t('adminStudio.companyWizard.success') }}</span>
        </div>
        <dl class="space-y-1 font-mono text-[11px]">
          <div>ID: {{ provisionedResult.company.id }}</div>
          <div>{{ provisionedResult.company.name }} ({{ provisionedResult.departments.length }} depts)</div>
        </dl>
      </div>

      <form class="space-y-4" @submit.prevent="handleProvision">
        <div class="space-y-3 rounded-md border border-[var(--jl-border)] p-4">
          <div class="flex items-center gap-1.5 text-xs font-semibold text-[var(--jl-text)]">
            <Building2 class="h-3.5 w-3.5 text-[var(--jl-accent)]" />
            <span>{{ t('adminStudio.companyWizard.stepEntity') }}</span>
          </div>
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div class="space-y-1">
              <label class="block text-xs text-[var(--jl-text-muted)]">{{ t('workspaces.adminStudio.companyNameLabel') }}</label>
              <UiInput v-model="form.name" placeholder="JL Logistics Co." />
            </div>
            <div class="space-y-1">
              <label class="block text-xs text-[var(--jl-text-muted)]">{{ t('workspaces.adminStudio.legalNameLabel') }}</label>
              <UiInput v-model="form.legal_name" placeholder="JL LOGISTICS CAMBODIA CO., LTD." />
            </div>
            <div class="space-y-1">
              <label class="block text-xs text-[var(--jl-text-muted)]">{{ t('workspaces.adminStudio.accentColorLabel') }}</label>
              <UiInput v-model="form.accent_color" class="font-mono uppercase" />
            </div>
            <div class="space-y-1">
              <label class="block text-xs text-[var(--jl-text-muted)]">KHR Rate</label>
              <UiInput v-model="form.khr_rate_to_base" class="font-mono tabular-nums" />
            </div>
          </div>
        </div>

        <div class="space-y-2 rounded-md border border-[var(--jl-border)] p-4">
          <div class="flex items-center justify-between">
            <span class="text-xs font-semibold text-[var(--jl-text)]">{{ t('adminStudio.companyWizard.stepDepartments') }}</span>
            <UiButton type="button" size="sm" variant="outline" @click="addDepartmentRow">
              <Plus class="h-3 w-3" />
            </UiButton>
          </div>
          <div v-for="(dept, idx) in form.departments" :key="idx" class="flex items-center gap-2">
            <UiInput v-model="dept.code" placeholder="CODE" class="w-24 font-mono uppercase" />
            <UiInput v-model="dept.name" placeholder="Department Name" class="flex-1" />
            <button
              v-if="form.departments.length > 1"
              type="button"
              class="text-[var(--jl-text-subtle)] hover:text-red-600 cursor-pointer"
              @click="removeDepartmentRow(idx)"
            >
              <Trash2 class="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div class="space-y-3 rounded-md border border-[var(--jl-border)] p-4">
          <div class="text-xs font-semibold text-[var(--jl-text)]">{{ t('adminStudio.companyWizard.stepOwner') }}</div>
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div class="space-y-1">
              <label class="block text-xs text-[var(--jl-text-muted)]">{{ t('hr.employees.fields.name') }}</label>
              <UiInput v-model="form.owner_name" placeholder="Company 2 Director" />
            </div>
            <div class="space-y-1">
              <label class="block text-xs text-[var(--jl-text-muted)]">{{ t('auth.emailLabel') }}</label>
              <UiInput v-model="form.owner_email" type="email" placeholder="director@jllogistics.com" />
            </div>
            <div class="space-y-1 sm:col-span-2">
              <label class="block text-xs text-[var(--jl-text-muted)]">{{ t('auth.passwordLabel') }}</label>
              <UiInput v-model="form.owner_password" type="password" placeholder="Min 8 chars" />
            </div>
          </div>
        </div>

        <div class="flex justify-end gap-2">
          <UiButton type="button" size="sm" variant="outline" @click="emit('update:open', false)">
            {{ t('common.cancel') }}
          </UiButton>
          <UiButton type="submit" size="sm" :disabled="busy">
            {{ busy ? t('common.saving') : t('adminStudio.companyWizard.provisionButton') }}
          </UiButton>
        </div>
      </form>
    </template>
  </UiSlideOverDrawer>
</template>
