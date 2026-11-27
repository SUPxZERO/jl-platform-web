<script setup lang="ts">
import { computed, h, ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { useRoute, useRouter } from 'vue-router'
import { type ColumnDef } from '@tanstack/vue-table'
import {
  Activity,
  Check,
  Copy,
  ExternalLink,
  FilterX,
  Lock,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Unlink,
} from 'lucide-vue-next'
import { useAppStore } from '~/stores/app'
import {
  extractApiError,
  useApiClient,
  type AuditLog,
  type AuditLogDiffResponse,
  type HealthResponse,
  type PaginatedAuditLogs,
  type PaginationMeta,
  type TelegramLinkStatusResponse,
  type TelegramLinkToken,
} from '~/composables/useApiClient'
import {
  computeJsonDiff,
  normalizeApiDiffEntries,
  type JsonDiffResult,
} from '~/composables/useAuditDiff'
import { useServerTableQuery } from '~/composables/useServerTableQuery'
import UiBadge from '~/components/ui/Badge.vue'

type BadgeVariant = 'default' | 'accent' | 'gold' | 'success' | 'warning'

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

const ENTITY_SUGGESTIONS = [
  'PaymentRequest',
  'Payment',
  'Commitment',
  'BudgetLine',
  'BudgetTransfer',
  'ChangeOrder',
  'PayrollBatch',
  'Employee',
  'Company',
  'BackupRun',
  'SecuritySession',
  'ApprovalRule',
  'CustomFieldDefinition',
  'RolePolicy',
] as const

const ACTION_SUGGESTIONS = [
  'CREATE',
  'UPDATE',
  'SUBMIT',
  'APPROVE',
  'REJECT',
  'OVERRIDE',
  'PAY',
  'VOID',
  'ARCHIVE_EXPORT',
  'BACKUP_TRIGGER',
  'BACKUP_RESTORE_VERIFY',
  'SESSION_REVOKE',
  'LOGIN',
] as const

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const appStore = useAppStore()
const api = useApiClient()

const activeSessionsCount = ref<number | null>(null)

function readQueryString(key: string): string {
  const val = route.query[key]
  if (typeof val === 'string') return val
  if (Array.isArray(val) && typeof val[0] === 'string') return val[0]
  return ''
}

const actorFilter = computed(() => readQueryString('actor_user_id'))
const entityTypeFilter = computed(() => readQueryString('entity_type'))
const actionFilter = computed(() => readQueryString('action'))
const dateFromFilter = computed(() => readQueryString('date_from'))
const dateToFilter = computed(() => readQueryString('date_to'))

const isActorFilterInvalid = computed(() => {
  const trimmed = actorFilter.value.trim()
  return trimmed.length > 0 && !UUID_PATTERN.test(trimmed)
})

const hasAuditExtraFilters = computed(
  () =>
    actorFilter.value.trim().length > 0 ||
    entityTypeFilter.value.trim().length > 0 ||
    actionFilter.value.trim().length > 0 ||
    dateFromFilter.value.trim().length > 0 ||
    dateToFilter.value.trim().length > 0,
)

async function setAuditFilter(
  key: 'actor_user_id' | 'entity_type' | 'action' | 'date_from' | 'date_to',
  value: string,
): Promise<void> {
  const nextQuery: Record<string, string | string[] | null | undefined> = {
    ...route.query,
    page: '1',
  }
  const trimmed = value.trim()
  if (trimmed) {
    nextQuery[key] = trimmed
  } else {
    delete nextQuery[key]
  }
  await router.replace({ query: nextQuery })
}

async function clearAllAuditFilters(): Promise<void> {
  const nextQuery = { ...route.query }
  delete nextQuery.actor_user_id
  delete nextQuery.entity_type
  delete nextQuery.action
  delete nextQuery.date_from
  delete nextQuery.date_to
  await router.replace({ query: nextQuery })
  await tableQuery.resetFilters()
}

const tableQuery = useServerTableQuery({
  tab: 'all',
  dept: 'all',
  q: '',
  page: 1,
  pageSize: 20,
  sortBy: 'created_at',
  sortDir: 'desc',
})

const {
  data: healthData,
  isLoading: isHealthLoading,
  isFetching: isHealthFetching,
  isError: isHealthError,
  refetch: refetchHealth,
} = useQuery<HealthResponse>({
  queryKey: ['system-health'],
  queryFn: async () => {
    const { data: payload, error } = await api.GET('/api/v1/health')
    if (error || !payload) {
      throw new Error('Failed to fetch health status')
    }
    return payload
  },
})

const { data, isLoading, isError, refetch } = useQuery<PaginatedAuditLogs>({
  queryKey: [
    'audit-logs',
    tableQuery.apiQueryParams,
    actorFilter,
    entityTypeFilter,
    actionFilter,
    dateFromFilter,
    dateToFilter,
    () => appStore.activeCompanyId,
    () => appStore.canManageSecurity,
  ],
  enabled: () => appStore.canManageSecurity,
  queryFn: async () => {
    const qState = tableQuery.state.value
    const actorUuid = actorFilter.value.trim()
    const validActorUuid = UUID_PATTERN.test(actorUuid) ? actorUuid : undefined

    const { data: payload, error } = await api.GET('/api/v1/audit-logs', {
      params: {
        query: {
          tab: qState.tab,
          dept: qState.dept,
          q: qState.q || undefined,
          page: qState.page,
          pageSize: qState.pageSize,
          sortBy: qState.sortBy,
          sortDir: qState.sortDir,
          actor_user_id: validActorUuid,
          entity_type: entityTypeFilter.value.trim() || undefined,
          action: actionFilter.value.trim() || undefined,
          date_from: dateFromFilter.value.trim() || undefined,
          date_to: dateToFilter.value.trim() || undefined,
        },
      },
    })
    if (error || !payload) {
      throw new Error(error?.error.message ?? 'Failed to fetch audit logs')
    }
    return payload
  },
})

const tableRows = computed<AuditLog[]>(() => data.value?.data ?? [])
const tableMeta = computed<PaginationMeta>(
  () =>
    data.value?.meta ?? {
      page: tableQuery.state.value.page,
      pageSize: tableQuery.state.value.pageSize,
      total: 0,
      totalPages: 1,
      tabCounts: {},
      aggregates: {},
    },
)

function formatDateTime(value: string): string {
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return value
  return parsed.toLocaleString()
}

function getActionBadgeVariant(action: string): BadgeVariant {
  const normalized = action.toUpperCase()
  if (
    normalized.includes('DELETE') ||
    normalized.includes('REVOKE') ||
    normalized.includes('VOID') ||
    normalized.includes('REJECT') ||
    normalized.includes('FAIL') ||
    normalized.includes('BLOCK')
  ) {
    return 'accent'
  }
  if (
    normalized.includes('CREATE') ||
    normalized.includes('LOGIN') ||
    normalized.includes('VERIFY') ||
    normalized.includes('APPROVE') ||
    normalized.includes('PAY')
  ) {
    return 'success'
  }
  if (normalized.includes('UPDATE') || normalized.includes('PATCH') || normalized.includes('OVERRIDE')) {
    return 'gold'
  }
  return 'default'
}

const healthBadgeVariant = computed<BadgeVariant>(() => {
  if (isHealthLoading.value) return 'default'
  if (isHealthError.value || healthData.value?.status !== 'ok') return 'accent'
  return 'success'
})

const healthStatusLabel = computed<string>(() => {
  if (isHealthLoading.value) return t('workspaces.securityBackups.healthChecking')
  if (isHealthError.value || healthData.value?.status !== 'ok') {
    return t('workspaces.securityBackups.healthOffline')
  }
  return t('workspaces.securityBackups.healthOk')
})

const columns = computed<ColumnDef<AuditLog, unknown>[]>(() => [
  {
    id: 'created_at',
    accessorKey: 'created_at',
    header: () => t('workspaces.securityBackups.columns.createdAt'),
    cell: ({ row }) =>
      h(
        'span',
        { class: 'font-mono text-xs text-[var(--jl-text-subtle)] tabular-nums' },
        formatDateTime(row.original.created_at),
      ),
  },
  {
    id: 'action',
    accessorKey: 'action',
    header: () => t('workspaces.securityBackups.columns.action'),
    cell: ({ row }) =>
      h(
        UiBadge,
        { variant: getActionBadgeVariant(row.original.action) },
        () => row.original.action,
      ),
  },
  {
    id: 'entity_type',
    accessorKey: 'entity_type',
    header: () => t('workspaces.securityBackups.columns.entityType'),
    cell: ({ row }) =>
      h(
        'span',
        { class: 'font-mono text-xs font-medium text-[var(--jl-text)]' },
        row.original.entity_type,
      ),
  },
  {
    id: 'entity_id',
    accessorKey: 'entity_id',
    header: () => t('workspaces.securityBackups.columns.entityId'),
    cell: ({ row }) =>
      h(
        'span',
        { class: 'font-mono text-xs text-[var(--jl-text-muted)] tabular-nums' },
        row.original.entity_id,
      ),
  },
  {
    id: 'actor_user_id',
    accessorKey: 'actor_user_id',
    header: () => t('workspaces.securityBackups.columns.actorUserId'),
    cell: ({ row }) =>
      h(
        'span',
        {
          class: 'font-mono text-xs text-[var(--jl-text-muted)] tabular-nums',
          title: row.original.actor_user_id ?? undefined,
        },
        row.original.actor_name ??
          row.original.actor_email ??
          row.original.actor_user_id ??
          '—',
      ),
  },
  {
    id: 'ip_address',
    accessorKey: 'ip_address',
    header: () => t('workspaces.securityBackups.columns.ipAddress'),
    cell: ({ row }) =>
      h(
        'span',
        { class: 'font-mono text-xs text-[var(--jl-text-subtle)] tabular-nums' },
        row.original.ip_address ?? '—',
      ),
  },
])

const drawerOpen = ref(false)
const selectedAudit = ref<AuditLog | null>(null)

const auditDiffQuery = useQuery<AuditLogDiffResponse>({
  queryKey: ['audit-log-diff', () => selectedAudit.value?.id ?? ''],
  enabled: () => Boolean(drawerOpen.value && selectedAudit.value?.id),
  queryFn: async () => {
    const auditId = selectedAudit.value?.id
    if (!auditId) {
      throw new Error('Missing audit log id')
    }
    const { data: payload, error } = await api.GET('/api/v1/audit-logs/{id}/diff', {
      params: { path: { id: auditId } },
    })
    if (error || !payload) {
      throw new Error(extractApiError(error, t('table.error')).message)
    }
    return payload
  },
})

const resolvedDiffResult = computed<JsonDiffResult>(() => {
  const apiDiff = auditDiffQuery.data.value?.data
  if (apiDiff) {
    return normalizeApiDiffEntries(apiDiff.diffs)
  }
  return computeJsonDiff(
    selectedAudit.value?.before_json ?? null,
    selectedAudit.value?.after_json ?? null,
  )
})

const diffErrorMessage = computed<string | null>(() => {
  if (!auditDiffQuery.isError.value) return null
  return auditDiffQuery.error.value instanceof Error
    ? auditDiffQuery.error.value.message
    : t('table.error')
})

function handleRowClick(row: AuditLog): void {
  selectedAudit.value = row
  drawerOpen.value = true
}

const telegramTokenInfo = ref<TelegramLinkToken | null>(null)
const telegramBusy = ref(false)
const telegramError = ref<string | null>(null)
const telegramCopied = ref(false)

const telegramStatusQuery = useQuery<TelegramLinkStatusResponse['data']>({
  queryKey: ['telegram-link-status', () => appStore.user?.id ?? ''],
  enabled: () => appStore.canManageSecurity,
  queryFn: async () => {
    const { data, error } = await api.GET('/api/v1/telegram/status')
    if (error || !data) {
      throw new Error(extractApiError(error, t('table.error')).message)
    }
    return data.data
  },
})

const telegramStatus = computed(() => telegramStatusQuery.data.value)

async function handleGenerateTelegramToken(): Promise<void> {
  telegramError.value = null
  telegramBusy.value = true
  try {
    const { data, error } = await api.POST('/api/v1/telegram/link-token')
    if (error || !data) {
      telegramError.value = extractApiError(error, t('table.error')).message
      return
    }
    telegramTokenInfo.value = data.data
    await telegramStatusQuery.refetch()
  } finally {
    telegramBusy.value = false
  }
}

async function handleUnlinkTelegram(): Promise<void> {
  telegramError.value = null
  telegramBusy.value = true
  try {
    const { error } = await api.POST('/api/v1/telegram/unlink')
    if (error) {
      telegramError.value = extractApiError(error, t('table.error')).message
      return
    }
    telegramTokenInfo.value = null
    await telegramStatusQuery.refetch()
  } finally {
    telegramBusy.value = false
  }
}

async function copyTelegramCommand(command: string): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.clipboard) {
    await navigator.clipboard.writeText(command)
    telegramCopied.value = true
    setTimeout(() => {
      telegramCopied.value = false
    }, 2000)
  }
}
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <div class="flex flex-wrap items-center gap-2.5">
          <h1 class="text-xl font-semibold tracking-tight text-[var(--jl-text)]">
            {{ t('workspaces.securityBackups.title') }}
          </h1>
          <UiBadge variant="gold">
            {{ t('workspaces.securityBackups.roleGateBadge') }}
          </UiBadge>
        </div>
        <p class="mt-1 text-sm text-[var(--jl-text-muted)]">
          {{ t('workspaces.securityBackups.subtitle') }}
        </p>
      </div>
    </div>

    <!-- Role Gate Notice for Non-Manager / Non-Admin Roles -->
    <div
      v-if="!appStore.canManageSecurity"
      class="jl-card flex flex-col items-start gap-3 rounded-lg p-6"
    >
      <div class="flex items-center gap-2 text-sm font-semibold text-[var(--jl-text)]">
        <ShieldAlert class="h-5 w-5 text-[var(--jl-accent)]" />
        {{ t('workspaces.securityBackups.accessDeniedTitle') }}
      </div>
      <p class="text-xs text-[var(--jl-text-muted)]">
        {{ t('workspaces.securityBackups.accessDeniedBody') }}
      </p>
      <NuxtLink
        to="/"
        class="inline-flex h-8 items-center rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] px-3 text-xs font-medium text-[var(--jl-text)] hover:bg-slate-100 dark:hover:bg-slate-800"
      >
        {{ t('workspaces.securityBackups.backToOverview') }}
      </NuxtLink>
    </div>

    <template v-else>
      <!-- Top 4-Card KPI Strip -->
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div class="jl-card flex flex-col justify-between gap-3 rounded-lg p-4">
          <div class="flex items-center justify-between gap-2">
            <span class="flex items-center gap-1.5 text-xs font-medium text-[var(--jl-text-subtle)]">
              <Activity class="h-3.5 w-3.5 text-[var(--jl-accent)]" />
              {{ t('workspaces.securityBackups.healthCardTitle') }}
            </span>
            <UiButton
              variant="ghost"
              size="icon"
              class="h-7 w-7"
              :disabled="isHealthFetching"
              :aria-label="t('table.retry')"
              @click="refetchHealth()"
            >
              <RefreshCw class="h-3.5 w-3.5" :class="{ 'animate-spin': isHealthFetching }" />
            </UiButton>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <UiBadge :variant="healthBadgeVariant">
              {{ healthStatusLabel }}
            </UiBadge>
            <span
              v-if="healthData"
              class="font-mono text-xs text-[var(--jl-text-muted)] tabular-nums"
            >
              {{ healthData.service }} · v{{ healthData.version }}
            </span>
          </div>

          <div class="border-t border-[var(--jl-border)] pt-2.5 font-mono text-xs text-[var(--jl-text-subtle)] tabular-nums">
            {{ healthData ? formatDateTime(healthData.timestamp) : '—' }}
          </div>
        </div>

        <div class="jl-card flex flex-col justify-between gap-3 rounded-lg p-4">
          <div class="flex items-center justify-between gap-2">
            <span class="flex items-center gap-1.5 text-xs font-medium text-[var(--jl-text-subtle)]">
              <ShieldCheck class="h-3.5 w-3.5 text-[var(--jl-gold)]" />
              {{ t('workspaces.securityBackups.rlsCardTitle') }}
            </span>
          </div>

          <div class="font-mono text-sm font-semibold tracking-tight text-[var(--jl-text)]">
            {{ t('workspaces.securityBackups.rlsCardValue') }}
          </div>

          <div class="flex items-center justify-between gap-2 border-t border-[var(--jl-border)] pt-2.5">
            <span class="text-xs text-[var(--jl-text-subtle)]">
              {{ t('workspaces.securityBackups.twoFactorCardTitle') }}
            </span>
            <UiBadge :variant="appStore.user?.twoFactorEnabled ? 'success' : 'warning'">
              {{
                appStore.user?.twoFactorEnabled
                  ? t('header.twoFactorActive')
                  : t('header.twoFactorPending')
              }}
            </UiBadge>
          </div>
        </div>

        <div class="jl-card flex flex-col justify-between gap-3 rounded-lg p-4">
          <div class="flex items-center justify-between gap-2">
            <span class="flex items-center gap-1.5 text-xs font-medium text-[var(--jl-text-subtle)]">
              <Lock class="h-3.5 w-3.5 text-[var(--jl-text-muted)]" />
              {{ t('workspaces.securityBackups.sessionsKpiTitle') }}
            </span>
          </div>

          <div class="text-2xl font-semibold tracking-tight text-[var(--jl-text)] tabular-nums">
            {{ activeSessionsCount !== null ? activeSessionsCount : '—' }}
          </div>

          <div class="border-t border-[var(--jl-border)] pt-2.5 font-mono text-xs text-[var(--jl-text-subtle)] tabular-nums">
            GET /api/v1/security/sessions
          </div>
        </div>

        <div class="jl-card flex flex-col justify-between gap-3 rounded-lg p-4">
          <div class="flex items-center justify-between gap-2">
            <span class="flex items-center gap-1.5 text-xs font-medium text-[var(--jl-text-subtle)]">
              <Lock class="h-3.5 w-3.5 text-[var(--jl-text-muted)]" />
              {{ t('workspaces.securityBackups.auditTotalTitle') }}
            </span>
          </div>

          <div class="text-2xl font-semibold tracking-tight text-[var(--jl-text)] tabular-nums">
            {{ tableMeta.total }}
          </div>

          <div class="border-t border-[var(--jl-border)] pt-2.5 font-mono text-xs text-[var(--jl-text-subtle)] tabular-nums">
            GET /api/v1/audit-logs
          </div>
        </div>
      </div>

      <!-- Full Company Archive Export + Nightly AES-256 Backup & Restore Drill -->
      <SecurityBackupAndArchivePanel />

      <!-- Active Sessions & 2FA Management -->
      <SecuritySessionsAndTwoFactorPanel @active-count="activeSessionsCount = $event" />

      <!-- Telegram Account Linking Card -->
      <div class="jl-card rounded-lg p-5 space-y-4">
        <div class="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--jl-border)] pb-3">
          <div>
            <div class="flex items-center gap-2">
              <Send class="h-4 w-4 text-[var(--jl-accent)]" />
              <h2 class="text-sm font-semibold text-[var(--jl-text)]">
                {{ t('telegram.title') }}
              </h2>
              <UiBadge :variant="telegramStatus?.linked ? 'success' : 'warning'">
                {{ telegramStatus?.linked ? t('telegram.statusLinked') : t('telegram.statusUnlinked') }}
              </UiBadge>
            </div>
            <p class="mt-1 text-xs text-[var(--jl-text-subtle)]">
              {{ t('telegram.subtitle') }}
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <UiButton
              variant="outline"
              size="sm"
              :disabled="telegramStatusQuery.isFetching.value"
              @click="telegramStatusQuery.refetch()"
            >
              <RefreshCw class="h-3.5 w-3.5" :class="{ 'animate-spin': telegramStatusQuery.isFetching.value }" />
              {{ t('telegram.actions.refresh') }}
            </UiButton>
            <UiButton
              v-if="telegramStatus?.linked"
              variant="destructive"
              size="sm"
              :disabled="telegramBusy"
              @click="handleUnlinkTelegram"
            >
              <Unlink class="h-3.5 w-3.5" />
              {{ t('telegram.actions.unlink') }}
            </UiButton>
            <UiButton
              v-else
              size="sm"
              :disabled="telegramBusy"
              @click="handleGenerateTelegramToken"
            >
              {{ t('telegram.actions.generateToken') }}
            </UiButton>
          </div>
        </div>

        <div
          v-if="telegramError"
          class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
        >
          {{ telegramError }}
        </div>

        <div v-if="telegramStatus?.linked" class="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
          <div class="rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-3">
            <div class="text-[11px] text-[var(--jl-text-subtle)]">{{ t('telegram.fields.username') }}</div>
            <div class="mt-1 font-mono font-semibold text-[var(--jl-text)]">
              {{ telegramStatus.telegram_username ? `@${telegramStatus.telegram_username}` : '—' }}
            </div>
          </div>
          <div class="rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-3">
            <div class="text-[11px] text-[var(--jl-text-subtle)]">{{ t('telegram.fields.chatId') }}</div>
            <div class="mt-1 font-mono tabular-nums text-[var(--jl-text)]">
              {{ telegramStatus.telegram_chat_id ?? '—' }}
            </div>
          </div>
          <div class="rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-3">
            <div class="text-[11px] text-[var(--jl-text-subtle)]">{{ t('telegram.fields.verifiedAt') }}</div>
            <div class="mt-1 font-mono tabular-nums text-[var(--jl-text)]">
              {{ telegramStatus.verified_at ? formatDateTime(telegramStatus.verified_at) : '—' }}
            </div>
          </div>
        </div>

        <div
          v-else-if="telegramTokenInfo"
          class="rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-4 space-y-3 text-xs"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="font-semibold text-[var(--jl-text)]">{{ t('telegram.tokenReady') }}</span>
            <span class="font-mono text-[11px] text-[var(--jl-text-subtle)] tabular-nums">
              {{ t('telegram.fields.expiresAt') }}: {{ formatDateTime(telegramTokenInfo.expires_at) }}
            </span>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <code class="rounded border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 py-1.5 font-mono text-xs text-[var(--jl-text)]">
              {{ telegramTokenInfo.command }}
            </code>
            <UiButton
              size="sm"
              variant="outline"
              @click="copyTelegramCommand(telegramTokenInfo.command)"
            >
              <Check v-if="telegramCopied" class="h-3.5 w-3.5 text-emerald-600" />
              <Copy v-else class="h-3.5 w-3.5" />
              {{ telegramCopied ? t('schedule.icsModal.copied') : t('telegram.actions.copyCommand') }}
            </UiButton>
            <a
              v-if="telegramTokenInfo.deep_link"
              :href="telegramTokenInfo.deep_link"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-xs font-medium text-[var(--jl-accent)] hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <ExternalLink class="h-3.5 w-3.5" />
              {{ t('telegram.actions.openBot') }}
            </a>
          </div>
        </div>
      </div>

      <!-- Immutable Audit Log & URL-Synced Server Filters -->
      <div class="space-y-3">
        <div class="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 class="text-sm font-semibold text-[var(--jl-text)]">
              {{ t('workspaces.securityBackups.auditTableTitle') }}
            </h2>
            <p class="text-xs text-[var(--jl-text-subtle)]">
              {{ t('workspaces.securityBackups.auditTableSubtitle') }}
            </p>
          </div>
          <UiButton
            v-if="hasAuditExtraFilters"
            variant="outline"
            size="sm"
            @click="clearAllAuditFilters()"
          >
            <FilterX class="h-3.5 w-3.5" />
            {{ t('workspaces.securityBackups.filters.clearAll') }}
          </UiButton>
        </div>

        <!-- Server-Driven Audit Filters (URL-synced) -->
        <div class="jl-card grid grid-cols-1 gap-3 rounded-lg p-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label class="mb-1 block text-[11px] font-medium text-[var(--jl-text-subtle)]">
              {{ t('workspaces.securityBackups.filters.actorUserId') }}
            </label>
            <input
              :value="actorFilter"
              type="text"
              :placeholder="t('workspaces.securityBackups.filters.actorPlaceholder')"
              class="h-8 w-full rounded-md border bg-[var(--jl-surface)] px-2.5 font-mono text-xs text-[var(--jl-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--jl-ring)]"
              :class="
                isActorFilterInvalid
                  ? 'border-amber-500'
                  : 'border-[var(--jl-border)]'
              "
              @change="setAuditFilter('actor_user_id', ($event.target as HTMLInputElement).value)"
            />
            <p v-if="isActorFilterInvalid" class="mt-0.5 text-[10px] text-amber-700 dark:text-amber-300">
              {{ t('workspaces.securityBackups.filters.actorUuidHint') }}
            </p>
          </div>

          <div>
            <label class="mb-1 block text-[11px] font-medium text-[var(--jl-text-subtle)]">
              {{ t('workspaces.securityBackups.filters.entityType') }}
            </label>
            <input
              :value="entityTypeFilter"
              list="audit-entity-types"
              type="text"
              :placeholder="t('workspaces.securityBackups.filters.entityPlaceholder')"
              class="h-8 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] px-2.5 font-mono text-xs text-[var(--jl-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--jl-ring)]"
              @change="setAuditFilter('entity_type', ($event.target as HTMLInputElement).value)"
            />
            <datalist id="audit-entity-types">
              <option v-for="item in ENTITY_SUGGESTIONS" :key="item" :value="item" />
            </datalist>
          </div>

          <div>
            <label class="mb-1 block text-[11px] font-medium text-[var(--jl-text-subtle)]">
              {{ t('workspaces.securityBackups.filters.action') }}
            </label>
            <input
              :value="actionFilter"
              list="audit-actions"
              type="text"
              :placeholder="t('workspaces.securityBackups.filters.actionPlaceholder')"
              class="h-8 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] px-2.5 font-mono text-xs text-[var(--jl-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--jl-ring)]"
              @change="setAuditFilter('action', ($event.target as HTMLInputElement).value)"
            />
            <datalist id="audit-actions">
              <option v-for="item in ACTION_SUGGESTIONS" :key="item" :value="item" />
            </datalist>
          </div>

          <div>
            <label class="mb-1 block text-[11px] font-medium text-[var(--jl-text-subtle)]">
              {{ t('workspaces.securityBackups.filters.dateFrom') }}
            </label>
            <input
              :value="dateFromFilter"
              type="date"
              class="h-8 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] px-2.5 font-mono text-xs text-[var(--jl-text)] tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--jl-ring)]"
              @change="setAuditFilter('date_from', ($event.target as HTMLInputElement).value)"
            />
          </div>

          <div>
            <label class="mb-1 block text-[11px] font-medium text-[var(--jl-text-subtle)]">
              {{ t('workspaces.securityBackups.filters.dateTo') }}
            </label>
            <input
              :value="dateToFilter"
              type="date"
              class="h-8 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] px-2.5 font-mono text-xs text-[var(--jl-text)] tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--jl-ring)]"
              @change="setAuditFilter('date_to', ($event.target as HTMLInputElement).value)"
            />
          </div>
        </div>

        <UiServerDataTable
          :columns="columns"
          :data="tableRows"
          :meta="tableMeta"
          :table-query="tableQuery"
          :is-loading="isLoading"
          :is-error="isError"
          page-key="security-audit-logs"
          @row-click="handleRowClick"
          @retry="refetch()"
        />
      </div>

      <!-- Slide-Over Drawer with Before / After JSON Diff Viewer -->
      <UiSlideOverDrawer
        :open="drawerOpen"
        :wide="true"
        :title="
          selectedAudit
            ? `${selectedAudit.action} · ${selectedAudit.entity_type}`
            : t('drawer.title')
        "
        :subtitle="selectedAudit?.id"
        @update:open="drawerOpen = $event"
      >
        <template #metadata>
          <template v-if="selectedAudit">
            <dl
              class="divide-y divide-[var(--jl-border)] rounded-md border border-[var(--jl-border)]"
            >
              <div class="flex items-center justify-between gap-4 px-4 py-2.5 text-xs">
                <dt class="shrink-0 text-[var(--jl-text-subtle)]">
                  {{ t('workspaces.securityBackups.drawer.auditId') }}
                </dt>
                <dd class="truncate font-mono text-[var(--jl-text)] tabular-nums">
                  {{ selectedAudit.id }}
                </dd>
              </div>

              <div class="flex items-center justify-between gap-4 px-4 py-2.5 text-xs">
                <dt class="shrink-0 text-[var(--jl-text-subtle)]">
                  {{ t('workspaces.securityBackups.drawer.companyId') }}
                </dt>
                <dd class="truncate font-mono text-[var(--jl-text)] tabular-nums">
                  {{ selectedAudit.company_id }}
                </dd>
              </div>

              <div class="flex items-center justify-between gap-4 px-4 py-2.5 text-xs">
                <dt class="shrink-0 text-[var(--jl-text-subtle)]">
                  {{ t('workspaces.securityBackups.drawer.actorUserId') }}
                </dt>
                <dd class="flex items-center gap-2 truncate font-mono text-[var(--jl-text)] tabular-nums">
                  <span>
                    {{
                      selectedAudit.actor_name
                        ? `${selectedAudit.actor_name} (${selectedAudit.actor_email ?? selectedAudit.actor_user_id ?? ''})`
                        : (selectedAudit.actor_user_id ?? '—')
                    }}
                  </span>
                  <UiButton
                    v-if="selectedAudit.actor_user_id"
                    variant="outline"
                    size="sm"
                    class="h-6 px-2 text-[10px]"
                    @click="setAuditFilter('actor_user_id', selectedAudit.actor_user_id)"
                  >
                    {{ t('workspaces.securityBackups.filters.filterByActor') }}
                  </UiButton>
                </dd>
              </div>

              <div class="flex items-center justify-between gap-4 px-4 py-2.5 text-xs">
                <dt class="shrink-0 text-[var(--jl-text-subtle)]">
                  {{ t('workspaces.securityBackups.drawer.entityType') }}
                </dt>
                <dd class="truncate font-mono font-medium text-[var(--jl-text)]">
                  {{ selectedAudit.entity_type }}
                </dd>
              </div>

              <div class="flex items-center justify-between gap-4 px-4 py-2.5 text-xs">
                <dt class="shrink-0 text-[var(--jl-text-subtle)]">
                  {{ t('workspaces.securityBackups.drawer.entityId') }}
                </dt>
                <dd class="truncate font-mono text-[var(--jl-text)] tabular-nums">
                  {{ selectedAudit.entity_id }}
                </dd>
              </div>

              <div class="flex items-center justify-between gap-4 px-4 py-2.5 text-xs">
                <dt class="shrink-0 text-[var(--jl-text-subtle)]">
                  {{ t('workspaces.securityBackups.drawer.action') }}
                </dt>
                <dd>
                  <UiBadge :variant="getActionBadgeVariant(selectedAudit.action)">
                    {{ selectedAudit.action }}
                  </UiBadge>
                </dd>
              </div>

              <div class="flex items-center justify-between gap-4 px-4 py-2.5 text-xs">
                <dt class="shrink-0 text-[var(--jl-text-subtle)]">
                  {{ t('workspaces.securityBackups.drawer.ipAddress') }}
                </dt>
                <dd class="truncate font-mono text-[var(--jl-text)] tabular-nums">
                  {{ selectedAudit.ip_address ?? '—' }}
                </dd>
              </div>

              <div class="flex items-center justify-between gap-4 px-4 py-2.5 text-xs">
                <dt class="shrink-0 text-[var(--jl-text-subtle)]">
                  {{ t('workspaces.securityBackups.drawer.createdAt') }}
                </dt>
                <dd class="truncate font-mono text-[var(--jl-text)] tabular-nums">
                  {{ formatDateTime(selectedAudit.created_at) }}
                </dd>
              </div>
            </dl>

            <SecurityAuditDiffViewer
              :diff-result="resolvedDiffResult"
              :before-json="selectedAudit.before_json"
              :after-json="selectedAudit.after_json"
              :loading="auditDiffQuery.isLoading.value"
              :error="diffErrorMessage"
            />
          </template>
        </template>
      </UiSlideOverDrawer>
    </template>
  </div>
</template>
