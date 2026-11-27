<script setup lang="ts">
import { computed, ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { KeyRound, Laptop, Loader2, RefreshCw, ShieldAlert, ShieldCheck, UserX } from 'lucide-vue-next'
import {
  extractApiError,
  useApiClient,
  type AuthSessionResponse,
  type PaginatedSecuritySessions,
  type PaginationMeta,
  type SecuritySession,
} from '~/composables/useApiClient'
import { useAppStore } from '~/stores/app'
import UiBadge from '~/components/ui/Badge.vue'

type SessionTab = 'ALL' | 'ACTIVE' | 'REVOKED' | 'EXPIRED'
type BadgeVariant = 'default' | 'accent' | 'gold' | 'success' | 'warning'

const emit = defineEmits<{
  'active-count': [count: number]
}>()

const { t } = useI18n()
const api = useApiClient()
const appStore = useAppStore()

const activeTab = ref<SessionTab>('ACTIVE')
const searchText = ref('')
const page = ref(1)
const pageSize = 10
const revokingId = ref<string | null>(null)
const sessionError = ref<string | null>(null)
const sessionMessage = ref<string | null>(null)

const authSessionQuery = useQuery<AuthSessionResponse | null>({
  queryKey: ['security-auth-session', () => appStore.user?.id ?? ''],
  queryFn: async () => {
    const { data } = await api.GET('/api/v1/auth/session')
    return data ?? null
  },
})

const sessionsQuery = useQuery<PaginatedSecuritySessions>({
  queryKey: [
    'security-sessions',
    () => appStore.activeCompanyId,
    activeTab,
    searchText,
    page,
  ],
  queryFn: async () => {
    const { data, error } = await api.GET('/api/v1/security/sessions', {
      params: {
        query: {
          tab: activeTab.value === 'ALL' ? undefined : activeTab.value,
          q: searchText.value.trim() || undefined,
          page: page.value,
          pageSize,
          sortBy: 'created_at',
          sortDir: 'desc',
        },
      },
    })
    if (error || !data) {
      throw new Error(extractApiError(error, t('table.error')).message)
    }
    const activeCount = data.meta.tabCounts?.ACTIVE
    if (typeof activeCount === 'number') {
      emit('active-count', activeCount)
    } else if (activeTab.value === 'ACTIVE') {
      emit('active-count', data.meta.total)
    }
    return data
  },
})

const sessions = computed<SecuritySession[]>(() => sessionsQuery.data.value?.data ?? [])
const sessionsMeta = computed<PaginationMeta>(
  () =>
    sessionsQuery.data.value?.meta ?? {
      page: page.value,
      pageSize,
      total: 0,
      totalPages: 1,
      tabCounts: {},
      aggregates: {},
    },
)

const currentSessionTwoFactorVerified = computed<boolean>(
  () => authSessionQuery.data.value?.session.two_factor_verified ?? false,
)

const totpEnabled = computed<boolean>(
  () => authSessionQuery.data.value?.user.totp_enabled ?? appStore.user?.twoFactorEnabled ?? false,
)

function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—'
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return value
  return parsed.toLocaleString()
}

function getSessionStatusVariant(status: SecuritySession['status']): BadgeVariant {
  if (status === 'ACTIVE') return 'success'
  if (status === 'REVOKED') return 'accent'
  return 'default'
}

function switchTab(nextTab: SessionTab): void {
  activeTab.value = nextTab
  page.value = 1
}

function handleSearchChange(val: string): void {
  searchText.value = val
  page.value = 1
}

async function handleRevokeSession(sessionId: string): Promise<void> {
  sessionError.value = null
  sessionMessage.value = null
  revokingId.value = sessionId
  try {
    const { error } = await api.POST('/api/v1/security/sessions/{id}/revoke', {
      params: { path: { id: sessionId } },
    })
    if (error) {
      sessionError.value = extractApiError(error, t('workspaces.securityBackups.sessions.revokeError')).message
      return
    }
    sessionMessage.value = t('workspaces.securityBackups.sessions.revokeSuccess')
    await sessionsQuery.refetch()
  } finally {
    revokingId.value = null
  }
}
</script>

<template>
  <section class="jl-card overflow-hidden rounded-lg">
    <div class="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--jl-border)] p-5">
      <div class="space-y-1">
        <div class="flex items-center gap-2">
          <KeyRound class="h-4 w-4 text-[var(--jl-accent)]" />
          <h2 class="text-sm font-semibold text-[var(--jl-text)]">
            {{ t('workspaces.securityBackups.sessions.title') }}
          </h2>
          <UiBadge :variant="totpEnabled ? 'success' : 'warning'">
            {{
              totpEnabled
                ? t('workspaces.securityBackups.sessions.totpEnabled')
                : t('workspaces.securityBackups.sessions.totpDisabled')
            }}
          </UiBadge>
          <UiBadge :variant="currentSessionTwoFactorVerified ? 'success' : 'default'">
            {{
              currentSessionTwoFactorVerified
                ? t('workspaces.securityBackups.sessions.session2faVerified')
                : t('workspaces.securityBackups.sessions.session2faUnverified')
            }}
          </UiBadge>
        </div>
        <p class="text-xs text-[var(--jl-text-subtle)]">
          {{ t('workspaces.securityBackups.sessions.subtitle') }}
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <input
          :value="searchText"
          type="search"
          :placeholder="t('workspaces.securityBackups.sessions.searchPlaceholder')"
          class="h-8 w-52 rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] px-2.5 text-xs text-[var(--jl-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--jl-ring)]"
          @input="handleSearchChange(($event.target as HTMLInputElement).value)"
        />
        <div class="inline-flex rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-0.5 text-xs">
          <button
            v-for="tabOption in (['ACTIVE', 'REVOKED', 'EXPIRED', 'ALL'] as const)"
            :key="tabOption"
            type="button"
            class="rounded px-2.5 py-1 font-medium transition-colors cursor-pointer"
            :class="
              activeTab === tabOption
                ? 'bg-[var(--jl-card)] text-[var(--jl-text)] border border-[var(--jl-border)]'
                : 'text-[var(--jl-text-muted)] hover:text-[var(--jl-text)]'
            "
            @click="switchTab(tabOption)"
          >
            {{ t(`workspaces.securityBackups.sessions.tabs.${tabOption.toLowerCase()}`) }}
          </button>
        </div>
        <UiButton
          variant="outline"
          size="sm"
          :disabled="sessionsQuery.isFetching.value"
          @click="sessionsQuery.refetch(); authSessionQuery.refetch()"
        >
          <RefreshCw class="h-3.5 w-3.5" :class="{ 'animate-spin': sessionsQuery.isFetching.value }" />
        </UiButton>
      </div>
    </div>

    <!-- 2FA Policy Strip -->
    <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--jl-border)] bg-[var(--jl-surface)] px-5 py-2.5 text-xs">
      <div class="flex items-center gap-2 text-[var(--jl-text-muted)]">
        <ShieldCheck v-if="totpEnabled" class="h-4 w-4 text-emerald-600" />
        <ShieldAlert v-else class="h-4 w-4 text-amber-600" />
        <span>
          {{ t('workspaces.securityBackups.sessions.totpPolicyHint') }}
        </span>
      </div>
      <span class="font-mono text-[11px] text-[var(--jl-text-subtle)]">
        {{ appStore.user?.email ?? '—' }} · {{ appStore.user?.role ?? '—' }}
      </span>
    </div>

    <div
      v-if="sessionError"
      class="mx-5 mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
    >
      {{ sessionError }}
    </div>
    <div
      v-if="sessionMessage"
      class="mx-5 mt-3 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
    >
      {{ sessionMessage }}
    </div>

    <div class="overflow-x-auto">
      <table class="w-full border-collapse text-left text-xs">
        <thead class="border-b border-[var(--jl-border)] bg-[var(--jl-surface-elevated)] text-[11px] font-semibold uppercase tracking-wide text-[var(--jl-text-subtle)]">
          <tr>
            <th class="px-4 py-2.5">{{ t('workspaces.securityBackups.sessions.columns.user') }}</th>
            <th class="px-4 py-2.5">{{ t('workspaces.securityBackups.sessions.columns.twoFactor') }}</th>
            <th class="px-4 py-2.5">{{ t('workspaces.securityBackups.sessions.columns.ipAddress') }}</th>
            <th class="px-4 py-2.5">{{ t('workspaces.securityBackups.sessions.columns.device') }}</th>
            <th class="px-4 py-2.5">{{ t('workspaces.securityBackups.sessions.columns.expiresAt') }}</th>
            <th class="px-4 py-2.5">{{ t('workspaces.securityBackups.sessions.columns.status') }}</th>
            <th class="px-4 py-2.5 text-right">{{ t('table.actions') }}</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-[var(--jl-border)]">
          <tr v-if="sessionsQuery.isLoading.value">
            <td colspan="7" class="px-4 py-6 text-center text-[var(--jl-text-subtle)]">
              {{ t('table.loading') }}
            </td>
          </tr>
          <tr v-else-if="sessions.length === 0">
            <td colspan="7" class="px-4 py-6 text-center text-[var(--jl-text-subtle)]">
              {{ t('table.empty') }}
            </td>
          </tr>
          <tr
            v-for="session in sessions"
            :key="session.id"
            class="hover:bg-[var(--jl-surface)]/70"
          >
            <td class="px-4 py-2.5">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="font-medium text-[var(--jl-text)]">{{ session.user_name }}</span>
                <UiBadge v-if="session.is_current" variant="gold">
                  {{ t('workspaces.securityBackups.sessions.currentBadge') }}
                </UiBadge>
              </div>
              <div class="font-mono text-[11px] text-[var(--jl-text-subtle)]">
                {{ session.user_email }}
              </div>
            </td>
            <td class="px-4 py-2.5">
              <UiBadge :variant="session.two_factor_verified ? 'success' : 'warning'">
                {{
                  session.two_factor_verified
                    ? t('workspaces.securityBackups.sessions.totpVerifiedShort')
                    : t('workspaces.securityBackups.sessions.totpPendingShort')
                }}
              </UiBadge>
            </td>
            <td class="px-4 py-2.5 font-mono text-[var(--jl-text-muted)] tabular-nums">
              {{ session.ip_address ?? '—' }}
            </td>
            <td class="max-w-[220px] truncate px-4 py-2.5 text-[var(--jl-text-muted)]" :title="session.user_agent ?? ''">
              <span class="inline-flex items-center gap-1">
                <Laptop class="h-3.5 w-3.5 shrink-0 text-[var(--jl-text-subtle)]" />
                <span class="truncate">{{ session.user_agent ?? '—' }}</span>
              </span>
            </td>
            <td class="px-4 py-2.5 font-mono text-[var(--jl-text-subtle)] tabular-nums">
              {{ formatDateTime(session.expires_at) }}
            </td>
            <td class="px-4 py-2.5">
              <UiBadge :variant="getSessionStatusVariant(session.status)">
                {{ session.status }}
              </UiBadge>
            </td>
            <td class="px-4 py-2.5 text-right">
              <UiButton
                v-if="session.status === 'ACTIVE'"
                variant="destructive"
                size="sm"
                :disabled="revokingId === session.id"
                @click="handleRevokeSession(session.id)"
              >
                <Loader2 v-if="revokingId === session.id" class="h-3.5 w-3.5 animate-spin" />
                <UserX v-else class="h-3.5 w-3.5" />
                {{ t('workspaces.securityBackups.sessions.revokeButton') }}
              </UiButton>
              <span v-else class="font-mono text-[11px] text-[var(--jl-text-subtle)]">
                {{ session.revoked_at ? formatDateTime(session.revoked_at) : '—' }}
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--jl-border)] px-4 py-2.5 text-xs text-[var(--jl-text-muted)]">
      <span class="tabular-nums">
        {{ t('table.page') }} {{ sessionsMeta.page }} {{ t('table.of') }} {{ Math.max(1, sessionsMeta.totalPages) }}
        ({{ sessionsMeta.total }})
      </span>
      <div class="flex items-center gap-1.5">
        <UiButton
          variant="outline"
          size="sm"
          :disabled="page <= 1"
          @click="page = Math.max(1, page - 1)"
        >
          {{ t('table.previous') }}
        </UiButton>
        <UiButton
          variant="outline"
          size="sm"
          :disabled="page >= sessionsMeta.totalPages"
          @click="page = Math.min(sessionsMeta.totalPages, page + 1)"
        >
          {{ t('table.next') }}
        </UiButton>
      </div>
    </div>
  </section>
</template>
