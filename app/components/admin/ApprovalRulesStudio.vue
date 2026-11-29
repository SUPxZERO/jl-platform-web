<script setup lang="ts">
import { computed, ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { ArrowRight, Plus, ShieldCheck, Trash2 } from 'lucide-vue-next'
import { useAppStore } from '~/stores/app'
import {
  extractApiError,
  useApiClient,
  type ApprovalRule,
  type CreateApprovalRuleRequest,
  type PaginatedApprovalRules,
  type PaginatedRequestTypes,
} from '~/composables/useApiClient'

type ApprovalRole = CreateApprovalRuleRequest['steps_json'][number]['required_role']

const ROLES: ApprovalRole[] = [
  'DEPARTMENT_LEAD',
  'FINANCE_OFFICER',
  'COMPANY_OWNER',
  'DEVELOPER_ADMIN',
  'MEMBER',
]

const ALL_DEPARTMENTS_SENTINEL = '__ALL__'

const { t } = useI18n()
const appStore = useAppStore()
const api = useApiClient()

const showCreate = ref(false)
const busy = ref(false)
const errorMsg = ref<string | null>(null)

const rulesQuery = useQuery<PaginatedApprovalRules>({
  queryKey: ['admin-approval-rules', () => appStore.activeCompanyId],
  queryFn: async () => {
    const { data, error } = await api.GET('/api/v1/admin/approval-rules', {
      params: { query: { pageSize: 100, sortBy: 'priority', sortDir: 'asc' } },
    })
    if (error || !data) {
      throw new Error(extractApiError(error, t('table.error')).message)
    }
    return data
  },
})

const requestTypesQuery = useQuery<PaginatedRequestTypes>({
  queryKey: ['admin-request-types', () => appStore.activeCompanyId],
  queryFn: async () => {
    const { data, error } = await api.GET('/api/v1/request-types', {
      params: { query: { pageSize: 50 } },
    })
    if (error || !data) {
      return {
        data: [],
        meta: { page: 1, pageSize: 50, total: 0, totalPages: 1, tabCounts: {}, aggregates: {} },
      }
    }
    return data
  },
})

const rules = computed<ApprovalRule[]>(() => rulesQuery.data.value?.data ?? [])
const requestTypes = computed(() => requestTypesQuery.data.value?.data ?? [])

const departmentOptions = computed(() => [
  { value: ALL_DEPARTMENTS_SENTINEL, label: t('departments.all') },
  ...appStore.departments.map((d) => ({ value: d.id, label: `${d.name} (${d.code})` })),
])

const roleOptions = ROLES.map((r) => ({ value: r, label: r }))

const departmentModel = computed({
  get: () => newRule.value.department_id || ALL_DEPARTMENTS_SENTINEL,
  set: (val: string) => {
    newRule.value.department_id = val === ALL_DEPARTMENTS_SENTINEL ? '' : val
  },
})

const newRule = ref({
  name: '',
  department_id: '',
  request_type_id: '',
  min_amount_base: '0.00',
  max_amount_base: '',
  priority: '10',
  steps: ['DEPARTMENT_LEAD', 'COMPANY_OWNER'] as ApprovalRole[],
})

function addStep(): void {
  newRule.value.steps.push('COMPANY_OWNER')
}

function removeStep(idx: number): void {
  if (newRule.value.steps.length <= 1) return
  newRule.value.steps.splice(idx, 1)
}

function departmentNameFor(id: string | null): string {
  if (!id) return t('departments.all')
  return appStore.departments.find((d) => d.id === id)?.name ?? id
}

function requestTypeNameFor(id: string | null): string | null {
  if (!id) return null
  return requestTypes.value.find((rt) => rt.id === id)?.name ?? id
}

async function handleCreateRule(): Promise<void> {
  errorMsg.value = null
  if (!newRule.value.name.trim() || newRule.value.steps.length === 0) {
    errorMsg.value = t('adminStudio.approvalRules.errors.required')
    return
  }
  busy.value = true
  try {
    const { error } = await api.POST('/api/v1/admin/approval-rules', {
      body: {
        name: newRule.value.name.trim(),
        department_id: newRule.value.department_id || null,
        request_type_id: newRule.value.request_type_id || null,
        min_amount_base: newRule.value.min_amount_base.trim() || '0.00',
        max_amount_base: newRule.value.max_amount_base.trim() || null,
        priority: Math.max(1, Number.parseInt(newRule.value.priority, 10) || 10),
        is_active: true,
        steps_json: newRule.value.steps.map((role, idx) => ({
          step_order: idx + 1,
          required_role: role,
        })),
      },
    })
    if (error) {
      errorMsg.value = extractApiError(error, t('table.error')).message
      return
    }
    newRule.value.name = ''
    showCreate.value = false
    await rulesQuery.refetch()
  } finally {
    busy.value = false
  }
}

async function toggleRuleActive(rule: ApprovalRule): Promise<void> {
  busy.value = true
  try {
    await api.PATCH('/api/v1/admin/approval-rules/{id}', {
      params: { path: { id: rule.id } },
      body: { is_active: !rule.is_active },
    })
    await rulesQuery.refetch()
  } finally {
    busy.value = false
  }
}

async function deleteRule(id: string): Promise<void> {
  busy.value = true
  try {
    await api.DELETE('/api/v1/admin/approval-rules/{id}', {
      params: { path: { id } },
    })
    await rulesQuery.refetch()
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section class="jl-card rounded-lg p-5 space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--jl-border)] pb-3">
      <div>
        <h2 class="text-sm font-semibold text-[var(--jl-text)]">
          {{ t('adminStudio.approvalRules.title') }}
        </h2>
        <p class="text-xs text-[var(--jl-text-subtle)]">
          {{ t('adminStudio.approvalRules.subtitle') }}
        </p>
      </div>
      <UiButton size="sm" variant="default" @click="showCreate = !showCreate">
        <Plus class="h-3.5 w-3.5" />
        {{ t('adminStudio.approvalRules.addRule') }}
      </UiButton>
    </div>

    <UiAlert
      v-if="errorMsg"
      variant="destructive"
      :description="errorMsg"
    />

    <!-- Step-by-Step Rule Builder Form -->
    <form
      v-if="showCreate"
      class="rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-4 space-y-4"
      @submit.prevent="handleCreateRule"
    >
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div class="space-y-1 sm:col-span-2">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">
            {{ t('adminStudio.approvalRules.ruleName') }}
          </label>
          <UiInput v-model="newRule.name" placeholder="Finance & Capex > $1,000 Escalation" />
        </div>
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">
            {{ t('adminStudio.approvalRules.priority') }}
          </label>
          <UiInput v-model="newRule.priority" type="number" class="font-mono tabular-nums" />
        </div>
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">
            {{ t('nav.departments') }}
          </label>
          <UiSelect
            v-model="departmentModel"
            :options="departmentOptions"
          />
        </div>
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">
            {{ t('adminStudio.approvalRules.minAmount') }}
          </label>
          <UiInput v-model="newRule.min_amount_base" class="font-mono tabular-nums" />
        </div>
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">
            {{ t('adminStudio.approvalRules.maxAmount') }}
          </label>
          <UiInput v-model="newRule.max_amount_base" placeholder="∞" class="font-mono tabular-nums" />
        </div>
      </div>

      <div class="space-y-2">
        <div class="flex items-center justify-between">
          <span class="text-xs font-semibold text-[var(--jl-text)]">
            {{ t('adminStudio.approvalRules.stepsTitle') }}
          </span>
          <UiButton type="button" size="sm" variant="outline" @click="addStep">
            <Plus class="h-3 w-3" />
            {{ t('adminStudio.approvalRules.addStep') }}
          </UiButton>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <div
            v-for="(stepRole, idx) in newRule.steps"
            :key="idx"
            class="inline-flex items-center gap-1.5 rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-2 py-1 text-xs"
          >
            <span class="font-mono font-semibold text-[var(--jl-accent)]">#{{ idx + 1 }}</span>
            <UiSelect
              v-model="newRule.steps[idx]"
              :options="roleOptions"
              size="sm"
              class="w-40"
            />
            <UiButton
              v-if="newRule.steps.length > 1"
              type="button"
              variant="ghost"
              size="icon"
              class="h-6 w-6 text-[var(--jl-text-subtle)] hover:text-[var(--jl-accent)]"
              @click="removeStep(idx)"
            >
              <Trash2 class="h-3 w-3" />
            </UiButton>
          </div>
        </div>
      </div>

      <div class="flex justify-end gap-2">
        <UiButton type="button" size="sm" variant="outline" @click="showCreate = false">
          {{ t('common.cancel') }}
        </UiButton>
        <UiButton type="submit" size="sm" :disabled="busy">
          {{ t('adminStudio.approvalRules.saveRule') }}
        </UiButton>
      </div>
    </form>

    <!-- Step-by-Step Approval Rule Cards -->
    <div v-if="rules.length === 0" class="py-6 text-center text-xs text-[var(--jl-text-subtle)]">
      {{ t('adminStudio.approvalRules.empty') }}
    </div>

    <div v-else class="space-y-3">
      <div
        v-for="rule in rules"
        :key="rule.id"
        class="rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] p-4 space-y-2.5"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <ShieldCheck class="h-4 w-4 text-[var(--jl-accent)]" />
            <span class="text-sm font-semibold text-[var(--jl-text)]">{{ rule.name }}</span>
            <UiBadge variant="default">P{{ rule.priority }} · v{{ rule.version }}</UiBadge>
            <UiBadge :variant="rule.is_active ? 'default' : 'muted'">
              {{ rule.is_active ? t('table.columns.active') : t('table.columns.inactive') }}
            </UiBadge>
          </div>

          <div class="flex items-center gap-1.5">
            <UiButton size="sm" variant="outline" :disabled="busy" @click="toggleRuleActive(rule)">
              {{ rule.is_active ? t('table.columns.inactive') : t('table.columns.active') }}
            </UiButton>
            <UiButton size="sm" variant="ghost" :disabled="busy" @click="deleteRule(rule.id)">
              <Trash2 class="h-3.5 w-3.5 text-[var(--jl-accent)]" />
            </UiButton>
          </div>
        </div>

        <div class="text-xs text-[var(--jl-text-muted)] font-mono tabular-nums">
          IF Dept = {{ departmentNameFor(rule.department_id) }}
          <span v-if="requestTypeNameFor(rule.request_type_id)">
            AND Type = {{ requestTypeNameFor(rule.request_type_id) }}
          </span>
          AND Amount >= {{ rule.min_amount_base }}
          <span v-if="rule.max_amount_base"> AND Amount <= {{ rule.max_amount_base }}</span>
        </div>

        <div class="flex flex-wrap items-center gap-2 pt-1">
          <template v-for="(step, idx) in rule.steps_json" :key="step.step_order">
            <span class="inline-flex items-center gap-1.5 rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] px-2.5 py-1 text-xs font-medium text-[var(--jl-text)]">
              <span class="font-mono text-[11px] font-bold text-[var(--jl-accent)]">
                Step {{ step.step_order }}
              </span>
              <span>{{ step.required_role }}</span>
            </span>
            <ArrowRight
              v-if="idx < rule.steps_json.length - 1"
              class="h-3.5 w-3.5 text-[var(--jl-text-subtle)]"
            />
          </template>
        </div>
      </div>
    </div>
  </section>
</template>
