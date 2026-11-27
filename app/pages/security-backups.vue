<script setup lang="ts">
import { computed, h, ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { type ColumnDef } from '@tanstack/vue-table'
import { Activity, Check, Copy, ExternalLink, Lock, RefreshCw, Send, ShieldCheck, Unlink } from 'lucide-vue-next'
import type { components } from '~/api/schema'
import { useAppStore } from '~/stores/app'
import {
  extractApiError,
  useApiClient,
  type TelegramLinkStatusResponse,
  type TelegramLinkToken,
} from '~/composables/useApiClient'
import { useServerTableQuery } from '~/composables/useServerTableQuery'
import UiBadge from '~/components/ui/Badge.vue'

type AuditLog = components['schemas']['AuditLog']
type HealthResponse = components['schemas']['HealthResponse']
type PaginationMeta = components['schemas']['PaginationMeta']
type PaginatedAuditLogs = components['schemas']['PaginatedAuditLogs']

type BadgeVariant = 'default' | 'accent' | 'gold' | 'success' | 'warning'

const { t } = useI18n()
const appStore = useAppStore()
const api = useApiClient()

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
  queryKey: ['audit-logs', tableQuery.apiQueryParams, () => appStore.activeCompanyId],
  queryFn: async () => {
    const qState = tableQuery.state.value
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
    normalized.includes('FAIL') ||
    normalized.includes('BLOCK')
  ) {
    return 'accent'
  }
  if (
    normalized.includes('CREATE') ||
    normalized.includes('LOGIN') ||
    normalized.includes('VERIFY') ||
    normalized.includes('APPROVE')
  ) {
    return 'success'
  }
  if (normalized.includes('UPDATE') || normalized.includes('PATCH')) {
    return 'gold'
  }
  return 'default'
}

function hasJsonPayload(value: unknown): boolean {
  return value !== null && value !== undefined
}

function formatJsonPayload(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'string') {
    try {
      return JSON.stringify(JSON.parse(value), null, 2)
    } catch {
      return value
    }
  }
  return JSON.stringify(value, null, 2)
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
        { class: 'font-mono text-xs text-[var(--jl-text-muted)] tabular-nums' },
        row.original.actor_user_id ?? '—',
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
            {{ t('workspaces.securityBackups.scaffoldBadge') }}
          </UiBadge>
        </div>
        <p class="mt-1 text-sm text-[var(--jl-text-muted)]">
          {{ t('workspaces.securityBackups.subtitle') }}
        </p>
      </div>
    </div>

    <div class="grid grid-cols-1 gap-4 lg:grid-cols-3">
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

    <div class="space-y-3">
      <div>
        <h2 class="text-sm font-semibold text-[var(--jl-text)]">
          {{ t('workspaces.securityBackups.auditTableTitle') }}
        </h2>
        <p class="text-xs text-[var(--jl-text-subtle)]">
          {{ t('workspaces.securityBackups.auditTableSubtitle') }}
        </p>
      </div>

      <UiServerDataTable
        :columns="columns"
        :data="tableRows"
        :meta="tableMeta"
        :table-query="tableQuery"
        :is-loading="isLoading"
        :is-error="isError"
        @row-click="handleRowClick"
        @retry="refetch()"
      />
    </div>

    <UiSlideOverDrawer
      :open="drawerOpen"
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
              <dd class="truncate font-mono text-[var(--jl-text)] tabular-nums">
                {{ selectedAudit.actor_user_id ?? '—' }}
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
                {{ selectedAudit.created_at }}
              </dd>
            </div>
          </dl>

          <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div
              class="overflow-hidden rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)]"
            >
              <div
                class="border-b border-[var(--jl-border)] bg-[var(--jl-surface-elevated)] px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--jl-text-muted)]"
              >
                {{ t('workspaces.securityBackups.drawer.beforeJson') }}
              </div>
              <pre
                v-if="hasJsonPayload(selectedAudit.before_json)"
                class="max-h-80 overflow-auto p-3 font-mono text-xs leading-relaxed text-[var(--jl-text)] tabular-nums"
              >{{ formatJsonPayload(selectedAudit.before_json) }}</pre>
              <div
                v-else
                class="p-3 text-xs italic text-[var(--jl-text-subtle)]"
              >
                {{ t('workspaces.securityBackups.drawer.noPayload') }}
              </div>
            </div>

            <div
              class="overflow-hidden rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)]"
            >
              <div
                class="border-b border-[var(--jl-border)] bg-[var(--jl-surface-elevated)] px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--jl-text-muted)]"
              >
                {{ t('workspaces.securityBackups.drawer.afterJson') }}
              </div>
              <pre
                v-if="hasJsonPayload(selectedAudit.after_json)"
                class="max-h-80 overflow-auto p-3 font-mono text-xs leading-relaxed text-[var(--jl-text)] tabular-nums"
              >{{ formatJsonPayload(selectedAudit.after_json) }}</pre>
              <div
                v-else
                class="p-3 text-xs italic text-[var(--jl-text-subtle)]"
              >
                {{ t('workspaces.securityBackups.drawer.noPayload') }}
              </div>
            </div>
          </div>
        </template>
      </template>
    </UiSlideOverDrawer>
  </div>
</template>
