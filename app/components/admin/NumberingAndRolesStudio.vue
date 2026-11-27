<script setup lang="ts">
import { computed, ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { CheckCircle2, Hash, Save, Shield } from 'lucide-vue-next'
import { useAppStore } from '~/stores/app'
import {
  extractApiError,
  useApiClient,
  type NumberingSequence,
  type PaginatedNumberingSequences,
  type RolePolicy,
} from '~/composables/useApiClient'

const { t } = useI18n()
const appStore = useAppStore()
const api = useApiClient()

const busy = ref(false)
const errorMsg = ref<string | null>(null)
const successMsg = ref<string | null>(null)

const sequencesQuery = useQuery<PaginatedNumberingSequences>({
  queryKey: ['admin-numbering-sequences', () => appStore.activeCompanyId],
  queryFn: async () => {
    const { data, error } = await api.GET('/api/v1/admin/numbering-sequences', {
      params: { query: { pageSize: 50 } },
    })
    if (error || !data) throw new Error(extractApiError(error, t('table.error')).message)
    return data
  },
})

const rolesQuery = useQuery<RolePolicy[]>({
  queryKey: ['admin-role-policies', () => appStore.activeCompanyId],
  queryFn: async () => {
    const { data, error } = await api.GET('/api/v1/admin/roles')
    if (error || !data) throw new Error(extractApiError(error, t('table.error')).message)
    return data.data
  },
})

const sequences = computed<NumberingSequence[]>(() => sequencesQuery.data.value?.data ?? [])
const roles = computed<RolePolicy[]>(() => rolesQuery.data.value ?? [])

const seqDraft = ref({
  entity_type: 'PAYMENT_REQUEST',
  prefix: 'PAY',
  include_year: true,
  current_seq: '1',
  padding: '4',
})

function loadSequenceIntoEditor(seq: NumberingSequence): void {
  seqDraft.value = {
    entity_type: seq.entity_type,
    prefix: seq.prefix,
    include_year: seq.include_year,
    current_seq: String(seq.current_seq),
    padding: String(seq.padding),
  }
}

async function handleSaveSequence(): Promise<void> {
  errorMsg.value = null
  successMsg.value = null
  busy.value = true
  try {
    const { error } = await api.PUT('/api/v1/admin/numbering-sequences', {
      body: {
        entity_type: seqDraft.value.entity_type,
        prefix: seqDraft.value.prefix.trim().toUpperCase(),
        include_year: seqDraft.value.include_year,
        current_seq: Math.max(0, Number.parseInt(seqDraft.value.current_seq, 10) || 0),
        padding: Math.min(8, Math.max(2, Number.parseInt(seqDraft.value.padding, 10) || 4)),
      },
    })
    if (error) {
      errorMsg.value = extractApiError(error, t('table.error')).message
      return
    }
    successMsg.value = t('adminStudio.numbering.saved')
    await sequencesQuery.refetch()
  } finally {
    busy.value = false
  }
}

const roleEdits = ref<Record<string, {
  display_name: string
  default_approval_limit_base: string
  max_approval_limit_base: string
  can_approve_over_budget: boolean
  can_manage_studio: boolean
}>>({})

function getRoleEdit(rp: RolePolicy) {
  if (!roleEdits.value[rp.role]) {
    roleEdits.value[rp.role] = {
      display_name: rp.display_name,
      default_approval_limit_base: rp.default_approval_limit_base,
      max_approval_limit_base: rp.max_approval_limit_base ?? '',
      can_approve_over_budget: rp.can_approve_over_budget,
      can_manage_studio: rp.can_manage_studio,
    }
  }
  return roleEdits.value[rp.role]!
}

async function handleSaveRole(role: RolePolicy['role']): Promise<void> {
  const edit = roleEdits.value[role]
  if (!edit) return
  errorMsg.value = null
  successMsg.value = null
  busy.value = true
  try {
    const { error } = await api.PATCH('/api/v1/admin/roles/{role}', {
      params: { path: { role } },
      body: {
        display_name: edit.display_name.trim(),
        default_approval_limit_base: edit.default_approval_limit_base.trim(),
        max_approval_limit_base: edit.max_approval_limit_base.trim() || null,
        can_approve_over_budget: edit.can_approve_over_budget,
        can_manage_studio: edit.can_manage_studio,
      },
    })
    if (error) {
      errorMsg.value = extractApiError(error, t('table.error')).message
      return
    }
    successMsg.value = `${role} — ${t('adminStudio.roles.saved')}`
    await rolesQuery.refetch()
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="space-y-6">
    <div
      v-if="errorMsg"
      class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
    >
      {{ errorMsg }}
    </div>

    <div
      v-if="successMsg"
      class="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
    >
      <CheckCircle2 class="h-4 w-4 shrink-0" />
      <span>{{ successMsg }}</span>
    </div>

    <!-- Numbering Sequences -->
    <section class="jl-card rounded-lg p-5 space-y-4">
      <div class="flex items-center gap-2 border-b border-[var(--jl-border)] pb-3">
        <Hash class="h-4 w-4 text-[var(--jl-accent)]" />
        <div>
          <h2 class="text-sm font-semibold text-[var(--jl-text)]">
            {{ t('adminStudio.numbering.title') }}
          </h2>
          <p class="text-xs text-[var(--jl-text-subtle)]">
            {{ t('adminStudio.numbering.subtitle') }}
          </p>
        </div>
      </div>

      <form class="grid grid-cols-1 gap-3 sm:grid-cols-6 items-end" @submit.prevent="handleSaveSequence">
        <div class="space-y-1 sm:col-span-2">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('adminStudio.numbering.entityType') }}</label>
          <select v-model="seqDraft.entity_type" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm">
            <option value="PAYMENT_REQUEST">PAYMENT_REQUEST</option>
            <option value="COMMITMENT">COMMITMENT</option>
            <option value="PAYMENT_VOUCHER">PAYMENT_VOUCHER</option>
            <option value="PROJECT">PROJECT</option>
            <option value="IT_TICKET">IT_TICKET</option>
            <option value="PAYROLL_BATCH">PAYROLL_BATCH</option>
          </select>
        </div>
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('adminStudio.numbering.prefix') }}</label>
          <UiInput v-model="seqDraft.prefix" class="font-mono uppercase" />
        </div>
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">{{ t('adminStudio.numbering.padding') }}</label>
          <UiInput v-model="seqDraft.padding" type="number" class="font-mono tabular-nums" />
        </div>
        <div class="flex items-center h-9">
          <label class="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
            <input v-model="seqDraft.include_year" type="checkbox" class="h-4 w-4 accent-[var(--jl-accent)]" />
            <span>{{ t('adminStudio.numbering.includeYear') }}</span>
          </label>
        </div>
        <UiButton type="submit" size="sm" :disabled="busy">
          <Save class="h-3.5 w-3.5" />
          {{ t('adminStudio.numbering.save') }}
        </UiButton>
      </form>

      <div class="overflow-x-auto rounded-md border border-[var(--jl-border)]">
        <table class="w-full border-collapse text-left text-xs">
          <thead class="border-b border-[var(--jl-border)] bg-[var(--jl-surface)] text-[11px] font-semibold uppercase text-[var(--jl-text-muted)]">
            <tr>
              <th class="px-3 py-2">{{ t('adminStudio.numbering.entityType') }}</th>
              <th class="px-3 py-2">{{ t('adminStudio.numbering.prefix') }}</th>
              <th class="px-3 py-2">{{ t('adminStudio.numbering.preview') }}</th>
              <th class="px-3 py-2 text-right">{{ t('adminStudio.numbering.nextSeq') }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[var(--jl-border)]">
            <tr
              v-for="seq in sequences"
              :key="seq.id"
              class="hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer"
              @click="loadSequenceIntoEditor(seq)"
            >
              <td class="px-3 py-2 font-medium">{{ seq.entity_type }}</td>
              <td class="px-3 py-2 font-mono">{{ seq.prefix }}</td>
              <td class="px-3 py-2">
                <UiBadge variant="gold">{{ seq.preview }}</UiBadge>
              </td>
              <td class="px-3 py-2 text-right font-mono tabular-nums">{{ seq.current_seq + 1 }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- Role & Amount-Limit Matrix -->
    <section class="jl-card rounded-lg p-5 space-y-4">
      <div class="flex items-center gap-2 border-b border-[var(--jl-border)] pb-3">
        <Shield class="h-4 w-4 text-[var(--jl-gold)]" />
        <div>
          <h2 class="text-sm font-semibold text-[var(--jl-text)]">
            {{ t('adminStudio.roles.title') }}
          </h2>
          <p class="text-xs text-[var(--jl-text-subtle)]">
            {{ t('adminStudio.roles.subtitle') }}
          </p>
        </div>
      </div>

      <div class="overflow-x-auto rounded-md border border-[var(--jl-border)]">
        <table class="w-full border-collapse text-left text-xs">
          <thead class="border-b border-[var(--jl-border)] bg-[var(--jl-surface)] text-[11px] font-semibold uppercase text-[var(--jl-text-muted)]">
            <tr>
              <th class="px-3 py-2">{{ t('adminStudio.roles.role') }}</th>
              <th class="px-3 py-2">{{ t('adminStudio.roles.displayName') }}</th>
              <th class="px-3 py-2">{{ t('adminStudio.roles.defaultLimit') }}</th>
              <th class="px-3 py-2">{{ t('adminStudio.roles.maxLimit') }}</th>
              <th class="px-3 py-2">{{ t('adminStudio.roles.overBudget') }}</th>
              <th class="px-3 py-2">{{ t('adminStudio.roles.manageStudio') }}</th>
              <th class="px-3 py-2 text-right">{{ t('table.actions') }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[var(--jl-border)]">
            <tr v-for="rp in roles" :key="rp.id">
              <td class="px-3 py-2">
                <div class="font-mono font-semibold">{{ rp.role }}</div>
                <div class="text-[10px] text-[var(--jl-text-subtle)] tabular-nums">
                  {{ rp.member_count }} {{ t('adminStudio.roles.members') }}
                </div>
              </td>
              <td class="px-3 py-2">
                <UiInput v-model="getRoleEdit(rp).display_name" class="h-8 text-xs" />
              </td>
              <td class="px-3 py-2">
                <UiInput v-model="getRoleEdit(rp).default_approval_limit_base" class="h-8 w-28 font-mono text-xs tabular-nums" />
              </td>
              <td class="px-3 py-2">
                <UiInput v-model="getRoleEdit(rp).max_approval_limit_base" placeholder="∞" class="h-8 w-28 font-mono text-xs tabular-nums" />
              </td>
              <td class="px-3 py-2">
                <input v-model="getRoleEdit(rp).can_approve_over_budget" type="checkbox" class="h-4 w-4 accent-[var(--jl-accent)]" />
              </td>
              <td class="px-3 py-2">
                <input v-model="getRoleEdit(rp).can_manage_studio" type="checkbox" class="h-4 w-4 accent-[var(--jl-accent)]" />
              </td>
              <td class="px-3 py-2 text-right">
                <UiButton size="sm" variant="outline" :disabled="busy" @click="handleSaveRole(rp.role)">
                  <Save class="h-3 w-3" />
                </UiButton>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>
