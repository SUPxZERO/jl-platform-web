<script setup lang="ts">
import { computed, ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import {
  Archive,
  Check,
  CheckCircle2,
  Copy,
  DatabaseBackup,
  Download,
  HardDrive,
  Loader2,
  Play,
  RefreshCw,
  ShieldCheck,
} from 'lucide-vue-next'
import {
  extractApiError,
  useApiClient,
  type BackupRun,
  type PaginatedBackupRuns,
  type PaginationMeta,
  type RestoreDrillVerification,
} from '~/composables/useApiClient'
import { useAppStore } from '~/stores/app'
import UiBadge from '~/components/ui/Badge.vue'

type BackupKindTab = 'all' | 'FULL_DB_AES256' | 'COMPANY_ARCHIVE'
type BadgeVariant = 'default' | 'accent' | 'gold' | 'success' | 'warning'

const { t } = useI18n()
const api = useApiClient()
const appStore = useAppStore()
const config = useRuntimeConfig()

const activeTab = ref<BackupKindTab>('all')
const page = ref(1)
const pageSize = 10

const archiveBusy = ref(false)
const archiveError = ref<string | null>(null)
const latestCreatedArchive = ref<{ run: BackupRun; downloadUrl: string } | null>(null)
const downloadingId = ref<string | null>(null)

const triggerBackupBusy = ref(false)
const verifyRestoreBusyId = ref<string | null>(null)
const backupActionError = ref<string | null>(null)
const backupActionMessage = ref<string | null>(null)
const lastVerification = ref<RestoreDrillVerification | null>(null)
const copiedChecksumId = ref<string | null>(null)

const backupsQuery = useQuery<PaginatedBackupRuns>({
  queryKey: [
    'security-backups',
    () => appStore.activeCompanyId,
    activeTab,
    page,
  ],
  queryFn: async () => {
    const { data, error } = await api.GET('/api/v1/security/backups', {
      params: {
        query: {
          tab: activeTab.value,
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
    return data
  },
})

const latestFullBackupQuery = useQuery<BackupRun | null>({
  queryKey: ['security-latest-full-backup', () => appStore.activeCompanyId],
  queryFn: async () => {
    const { data, error } = await api.GET('/api/v1/security/backups', {
      params: {
        query: {
          tab: 'FULL_DB_AES256',
          page: 1,
          pageSize: 1,
          sortBy: 'created_at',
          sortDir: 'desc',
        },
      },
    })
    if (error || !data) {
      throw new Error(extractApiError(error, t('table.error')).message)
    }
    return data.data[0] ?? null
  },
})

const latestArchiveQuery = useQuery<BackupRun | null>({
  queryKey: ['security-latest-archive', () => appStore.activeCompanyId],
  queryFn: async () => {
    const { data, error } = await api.GET('/api/v1/security/backups', {
      params: {
        query: {
          tab: 'COMPANY_ARCHIVE',
          page: 1,
          pageSize: 1,
          sortBy: 'created_at',
          sortDir: 'desc',
        },
      },
    })
    if (error || !data) {
      throw new Error(extractApiError(error, t('table.error')).message)
    }
    return data.data[0] ?? null
  },
})

const backupRows = computed<BackupRun[]>(() => backupsQuery.data.value?.data ?? [])
const backupMeta = computed<PaginationMeta>(
  () =>
    backupsQuery.data.value?.meta ?? {
      page: page.value,
      pageSize,
      total: 0,
      totalPages: 1,
      tabCounts: {},
      aggregates: {},
    },
)

const latestFullBackup = computed<BackupRun | null>(
  () => latestFullBackupQuery.data.value ?? null,
)
const latestArchiveRun = computed<BackupRun | null>(
  () => latestCreatedArchive.value?.run ?? latestArchiveQuery.data.value ?? null,
)

function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—'
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return value
  return parsed.toLocaleString()
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function shortChecksum(hash: string | null | undefined): string {
  if (!hash) return '—'
  if (hash.length <= 16) return hash
  return `${hash.substring(0, 12)}…${hash.substring(hash.length - 6)}`
}

function getStatusVariant(status: BackupRun['status']): BadgeVariant {
  if (status === 'VERIFIED') return 'success'
  if (status === 'COMPLETED') return 'gold'
  if (status === 'FAILED') return 'accent'
  return 'default'
}

function getMirrorVariant(mirrorState: string): BadgeVariant {
  const normalized = mirrorState.toUpperCase()
  if (
    normalized.includes('SYNC') ||
    normalized.includes('UPLOAD') ||
    normalized.includes('SENT') ||
    normalized.includes('OK') ||
    normalized.includes('VERIFIED')
  ) {
    return 'success'
  }
  if (normalized.includes('FAIL') || normalized.includes('ERR')) {
    return 'accent'
  }
  if (normalized.includes('SKIP') || normalized.includes('DISABL') || normalized.includes('LOCAL')) {
    return 'warning'
  }
  return 'default'
}

function formatMirrorLabel(key: string): string {
  const normalized = key.toLowerCase()
  if (normalized === 'r2') return 'Cloudflare R2'
  if (normalized === 'google_drive') return 'Google Drive'
  if (normalized === 'telegram') return 'Telegram Mirror'
  return key
}

function switchTab(nextTab: BackupKindTab): void {
  activeTab.value = nextTab
  page.value = 1
}

async function copyChecksum(run: BackupRun): Promise<void> {
  if (!run.sha256_checksum || typeof navigator === 'undefined' || !navigator.clipboard) return
  await navigator.clipboard.writeText(run.sha256_checksum)
  copiedChecksumId.value = run.id
  setTimeout(() => {
    copiedChecksumId.value = null
  }, 2000)
}

async function handleExportArchive(): Promise<void> {
  archiveError.value = null
  archiveBusy.value = true
  try {
    const { data, error } = await api.POST('/api/v1/security/archive-export')
    if (error || !data) {
      archiveError.value = extractApiError(error, t('workspaces.securityBackups.archive.exportError')).message
      return
    }
    latestCreatedArchive.value = {
      run: data.data,
      downloadUrl: data.download_url,
    }
    await Promise.all([backupsQuery.refetch(), latestArchiveQuery.refetch()])
  } finally {
    archiveBusy.value = false
  }
}

async function handleDownloadArchive(archiveId: string, customPath?: string): Promise<void> {
  archiveError.value = null
  downloadingId.value = archiveId
  try {
    const path = customPath || `/api/v1/security/archive-export/${archiveId}/download`
    const fullUrl = path.startsWith('http') ? path : `${config.public.apiBaseUrl}${path}`
    const response = await fetch(fullUrl, { credentials: 'include' })
    if (!response.ok) {
      archiveError.value = t('workspaces.securityBackups.archive.downloadError')
      return
    }
    const blob = await response.blob()
    const objectUrl = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = objectUrl
    link.download = `jl-company-archive-${archiveId.substring(0, 8)}.zip`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(objectUrl)
  } catch {
    archiveError.value = t('workspaces.securityBackups.archive.downloadError')
  } finally {
    downloadingId.value = null
  }
}

async function handleTriggerBackup(): Promise<void> {
  backupActionError.value = null
  backupActionMessage.value = null
  triggerBackupBusy.value = true
  try {
    const { data, error } = await api.POST('/api/v1/security/backups/trigger')
    if (error || !data) {
      backupActionError.value = extractApiError(error, t('workspaces.securityBackups.backups.triggerError')).message
      return
    }
    backupActionMessage.value = t('workspaces.securityBackups.backups.triggerSuccess')
    await Promise.all([backupsQuery.refetch(), latestFullBackupQuery.refetch()])
  } finally {
    triggerBackupBusy.value = false
  }
}

async function handleVerifyRestore(backupId: string): Promise<void> {
  backupActionError.value = null
  backupActionMessage.value = null
  verifyRestoreBusyId.value = backupId
  try {
    const { data, error } = await api.POST('/api/v1/security/backups/{id}/verify-restore', {
      params: { path: { id: backupId } },
    })
    if (error || !data) {
      backupActionError.value = extractApiError(error, t('workspaces.securityBackups.backups.verifyError')).message
      return
    }
    lastVerification.value = data.verification
    backupActionMessage.value = t('workspaces.securityBackups.backups.verifySuccess')
    await Promise.all([backupsQuery.refetch(), latestFullBackupQuery.refetch()])
  } finally {
    verifyRestoreBusyId.value = null
  }
}
</script>

<template>
  <div class="space-y-6">
    <div class="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <!-- 1-Click Full Company Archive Export Card -->
      <section class="jl-card flex flex-col justify-between gap-4 rounded-lg p-5">
        <div class="space-y-3">
          <div class="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--jl-border)] pb-3">
            <div>
              <div class="flex items-center gap-2">
                <Archive class="h-4 w-4 text-[var(--jl-accent)]" />
                <h2 class="text-sm font-semibold text-[var(--jl-text)]">
                  {{ t('workspaces.securityBackups.archive.title') }}
                </h2>
                <UiBadge variant="gold">
                  {{ t('workspaces.securityBackups.archive.zipBadge') }}
                </UiBadge>
              </div>
              <p class="mt-1 text-xs text-[var(--jl-text-subtle)]">
                {{ t('workspaces.securityBackups.archive.subtitle') }}
              </p>
            </div>
          </div>

          <div class="grid grid-cols-3 gap-2 text-xs">
            <div class="rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] px-3 py-2">
              <div class="font-mono font-semibold text-[var(--jl-text)]">.xlsx</div>
              <div class="text-[11px] text-[var(--jl-text-subtle)]">
                {{ t('workspaces.securityBackups.archive.partExcel') }}
              </div>
            </div>
            <div class="rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] px-3 py-2">
              <div class="font-mono font-semibold text-[var(--jl-text)]">.json</div>
              <div class="text-[11px] text-[var(--jl-text-subtle)]">
                {{ t('workspaces.securityBackups.archive.partJson') }}
              </div>
            </div>
            <div class="rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] px-3 py-2">
              <div class="font-mono font-semibold text-[var(--jl-text)]">R2 / ZIP</div>
              <div class="text-[11px] text-[var(--jl-text-subtle)]">
                {{ t('workspaces.securityBackups.archive.partAttachments') }}
              </div>
            </div>
          </div>

          <div
            v-if="archiveError"
            class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
          >
            {{ archiveError }}
          </div>

          <div
            v-if="latestArchiveRun"
            class="rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-3 text-xs space-y-2"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="font-medium text-[var(--jl-text)]">
                {{ t('workspaces.securityBackups.archive.latestLabel') }}
              </span>
              <UiBadge :variant="getStatusVariant(latestArchiveRun.status)">
                {{ latestArchiveRun.status }}
              </UiBadge>
            </div>
            <div class="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div>
                <div class="text-[11px] text-[var(--jl-text-subtle)]">
                  {{ t('workspaces.securityBackups.backups.timestampLabel') }}
                </div>
                <div class="font-mono text-[var(--jl-text)] tabular-nums">
                  {{ formatDateTime(latestArchiveRun.completed_at ?? latestArchiveRun.created_at) }}
                </div>
              </div>
              <div>
                <div class="text-[11px] text-[var(--jl-text-subtle)]">
                  {{ t('workspaces.securityBackups.backups.sizeLabel') }}
                </div>
                <div class="font-mono text-[var(--jl-text)] tabular-nums">
                  {{ formatBytes(latestArchiveRun.size_bytes) }}
                </div>
              </div>
              <div>
                <div class="text-[11px] text-[var(--jl-text-subtle)]">SHA-256</div>
                <div class="font-mono text-[var(--jl-text)] tabular-nums" :title="latestArchiveRun.sha256_checksum ?? ''">
                  {{ shortChecksum(latestArchiveRun.sha256_checksum) }}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--jl-border)] pt-3">
          <UiButton
            size="sm"
            :disabled="archiveBusy"
            @click="handleExportArchive"
          >
            <Loader2 v-if="archiveBusy" class="h-3.5 w-3.5 animate-spin" />
            <Archive v-else class="h-3.5 w-3.5" />
            {{
              archiveBusy
                ? t('workspaces.securityBackups.archive.generating')
                : t('workspaces.securityBackups.archive.generateButton')
            }}
          </UiButton>

          <UiButton
            v-if="latestArchiveRun"
            variant="outline"
            size="sm"
            :disabled="downloadingId === latestArchiveRun.id"
            @click="handleDownloadArchive(latestArchiveRun.id, latestCreatedArchive?.downloadUrl)"
          >
            <Loader2 v-if="downloadingId === latestArchiveRun.id" class="h-3.5 w-3.5 animate-spin" />
            <Download v-else class="h-3.5 w-3.5" />
            {{ t('workspaces.securityBackups.archive.downloadButton') }}
          </UiButton>
        </div>
      </section>

      <!-- Nightly AES-256 Backup Status Panel -->
      <section class="jl-card flex flex-col justify-between gap-4 rounded-lg p-5">
        <div class="space-y-3">
          <div class="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--jl-border)] pb-3">
            <div>
              <div class="flex items-center gap-2">
                <DatabaseBackup class="h-4 w-4 text-[var(--jl-gold)]" />
                <h2 class="text-sm font-semibold text-[var(--jl-text)]">
                  {{ t('workspaces.securityBackups.backups.title') }}
                </h2>
                <UiBadge v-if="latestFullBackup" :variant="getStatusVariant(latestFullBackup.status)">
                  {{ latestFullBackup.status }}
                </UiBadge>
              </div>
              <p class="mt-1 text-xs text-[var(--jl-text-subtle)]">
                {{ t('workspaces.securityBackups.backups.subtitle') }}
              </p>
            </div>

            <UiButton
              variant="outline"
              size="sm"
              :disabled="backupsQuery.isFetching.value"
              @click="backupsQuery.refetch(); latestFullBackupQuery.refetch()"
            >
              <RefreshCw class="h-3.5 w-3.5" :class="{ 'animate-spin': backupsQuery.isFetching.value }" />
              {{ t('workspaces.securityBackups.backups.refresh') }}
            </UiButton>
          </div>

          <div
            v-if="backupActionError"
            class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
          >
            {{ backupActionError }}
          </div>
          <div
            v-if="backupActionMessage"
            class="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
          >
            {{ backupActionMessage }}
          </div>

          <div
            v-if="latestFullBackup"
            class="space-y-3 rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-3 text-xs"
          >
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <div class="text-[11px] text-[var(--jl-text-subtle)]">
                  {{ t('workspaces.securityBackups.backups.lastBackupAt') }}
                </div>
                <div class="mt-0.5 font-mono font-medium text-[var(--jl-text)] tabular-nums">
                  {{ formatDateTime(latestFullBackup.completed_at ?? latestFullBackup.created_at) }}
                </div>
              </div>

              <div>
                <div class="text-[11px] text-[var(--jl-text-subtle)]">
                  {{ t('workspaces.securityBackups.backups.sizeLabel') }}
                </div>
                <div class="mt-0.5 font-mono font-semibold text-[var(--jl-text)] tabular-nums">
                  {{ formatBytes(latestFullBackup.size_bytes) }}
                </div>
              </div>

              <div>
                <div class="text-[11px] text-[var(--jl-text-subtle)]">SHA-256</div>
                <div class="mt-0.5 flex items-center gap-1.5">
                  <span
                    class="font-mono text-[var(--jl-text)] tabular-nums"
                    :title="latestFullBackup.sha256_checksum ?? ''"
                  >
                    {{ shortChecksum(latestFullBackup.sha256_checksum) }}
                  </span>
                  <button
                    v-if="latestFullBackup.sha256_checksum"
                    type="button"
                    class="inline-flex h-5 w-5 items-center justify-center rounded border border-[var(--jl-border)] text-[var(--jl-text-muted)] hover:bg-[var(--jl-card)] cursor-pointer"
                    :aria-label="t('workspaces.securityBackups.backups.copyChecksum')"
                    @click="copyChecksum(latestFullBackup)"
                  >
                    <Check v-if="copiedChecksumId === latestFullBackup.id" class="h-3 w-3 text-emerald-600" />
                    <Copy v-else class="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>

            <div class="border-t border-[var(--jl-border)] pt-2.5">
              <div class="mb-1.5 text-[11px] font-medium text-[var(--jl-text-subtle)]">
                {{ t('workspaces.securityBackups.backups.mirrorsLabel') }}
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <template v-if="Object.keys(latestFullBackup.mirror_status).length > 0">
                  <div
                    v-for="[mirrorKey, mirrorState] in Object.entries(latestFullBackup.mirror_status)"
                    :key="mirrorKey"
                    class="inline-flex items-center gap-1.5 rounded border border-[var(--jl-border)] bg-[var(--jl-card)] px-2 py-1"
                  >
                    <HardDrive class="h-3 w-3 text-[var(--jl-text-subtle)]" />
                    <span class="font-medium text-[var(--jl-text)]">
                      {{ formatMirrorLabel(mirrorKey) }}
                    </span>
                    <UiBadge :variant="getMirrorVariant(mirrorState)">
                      {{ mirrorState }}
                    </UiBadge>
                  </div>
                </template>
                <span v-else class="text-[11px] text-[var(--jl-text-subtle)]">—</span>
              </div>
            </div>

            <div
              v-if="latestFullBackup.restored_verified_at"
              class="flex items-center justify-between border-t border-[var(--jl-border)] pt-2 text-[11px]"
            >
              <span class="flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 class="h-3.5 w-3.5" />
                {{ t('workspaces.securityBackups.backups.lastVerifiedAt') }}
              </span>
              <span class="font-mono text-[var(--jl-text)] tabular-nums">
                {{ formatDateTime(latestFullBackup.restored_verified_at) }}
              </span>
            </div>
          </div>

          <div
            v-else
            class="rounded-md border border-dashed border-[var(--jl-border)] bg-[var(--jl-surface)] p-4 text-xs text-[var(--jl-text-subtle)]"
          >
            {{ t('workspaces.securityBackups.backups.emptyState') }}
          </div>

          <!-- Restore Verification Drill Output -->
          <div
            v-if="lastVerification"
            class="rounded-md border border-emerald-200 bg-emerald-50/60 p-3 text-xs space-y-2 dark:border-emerald-900 dark:bg-emerald-950/30"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="flex items-center gap-1.5 font-semibold text-emerald-800 dark:text-emerald-300">
                <ShieldCheck class="h-4 w-4" />
                {{ t('workspaces.securityBackups.backups.drillReportTitle') }}
              </span>
              <span class="font-mono text-[11px] text-emerald-700 tabular-nums dark:text-emerald-300">
                {{ lastVerification.schema_name }} · {{ lastVerification.elapsed_ms }} ms
              </span>
            </div>

            <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div class="rounded border border-emerald-200/80 bg-[var(--jl-card)] px-2.5 py-1.5 dark:border-emerald-900">
                <div class="text-[10px] text-[var(--jl-text-subtle)]">SHA-256</div>
                <div class="font-mono font-semibold text-emerald-700 dark:text-emerald-300">
                  {{ lastVerification.verified_checksum ? 'MATCH' : 'MISMATCH' }}
                </div>
              </div>
              <div class="rounded border border-emerald-200/80 bg-[var(--jl-card)] px-2.5 py-1.5 dark:border-emerald-900">
                <div class="text-[10px] text-[var(--jl-text-subtle)]">
                  {{ t('workspaces.securityBackups.backups.decryptedSize') }}
                </div>
                <div class="font-mono font-semibold text-[var(--jl-text)] tabular-nums">
                  {{ formatBytes(lastVerification.decrypted_bytes) }}
                </div>
              </div>
              <div class="rounded border border-emerald-200/80 bg-[var(--jl-card)] px-2.5 py-1.5 dark:border-emerald-900">
                <div class="text-[10px] text-[var(--jl-text-subtle)]">
                  {{ t('workspaces.securityBackups.backups.restoredTables') }}
                </div>
                <div class="font-mono font-semibold text-[var(--jl-text)] tabular-nums">
                  {{ lastVerification.restored_tables }}
                </div>
              </div>
              <div class="rounded border border-emerald-200/80 bg-[var(--jl-card)] px-2.5 py-1.5 dark:border-emerald-900">
                <div class="text-[10px] text-[var(--jl-text-subtle)]">
                  {{ t('workspaces.securityBackups.backups.verifiedAt') }}
                </div>
                <div class="font-mono text-[11px] text-[var(--jl-text)] tabular-nums">
                  {{ formatDateTime(lastVerification.verified_at) }}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--jl-border)] pt-3">
          <UiButton
            size="sm"
            variant="outline"
            :disabled="triggerBackupBusy"
            @click="handleTriggerBackup"
          >
            <Loader2 v-if="triggerBackupBusy" class="h-3.5 w-3.5 animate-spin" />
            <Play v-else class="h-3.5 w-3.5" />
            {{
              triggerBackupBusy
                ? t('workspaces.securityBackups.backups.triggering')
                : t('workspaces.securityBackups.backups.triggerButton')
            }}
          </UiButton>

          <UiButton
            size="sm"
            :disabled="!latestFullBackup || verifyRestoreBusyId === latestFullBackup.id"
            @click="latestFullBackup && handleVerifyRestore(latestFullBackup.id)"
          >
            <Loader2
              v-if="latestFullBackup && verifyRestoreBusyId === latestFullBackup.id"
              class="h-3.5 w-3.5 animate-spin"
            />
            <ShieldCheck v-else class="h-3.5 w-3.5" />
            {{ t('workspaces.securityBackups.backups.verifyRestoreButton') }}
          </UiButton>
        </div>
      </section>
    </div>

    <!-- Server-Paginated Backup & Archive History -->
    <section class="jl-card overflow-hidden rounded-lg">
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--jl-border)] px-4 py-3">
        <div>
          <h3 class="text-sm font-semibold text-[var(--jl-text)]">
            {{ t('workspaces.securityBackups.backups.historyTitle') }}
          </h3>
          <p class="text-xs text-[var(--jl-text-subtle)]">
            {{ t('workspaces.securityBackups.backups.historySubtitle') }}
          </p>
        </div>

        <div class="inline-flex rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-0.5 text-xs">
          <button
            v-for="tabOption in (['all', 'FULL_DB_AES256', 'COMPANY_ARCHIVE'] as const)"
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
            {{
              tabOption === 'all'
                ? t('table.tabs.all')
                : tabOption === 'FULL_DB_AES256'
                  ? t('workspaces.securityBackups.backups.tabAes256')
                  : t('workspaces.securityBackups.backups.tabArchive')
            }}
          </button>
        </div>
      </div>

      <div class="overflow-x-auto">
        <table class="w-full border-collapse text-left text-xs">
          <thead class="border-b border-[var(--jl-border)] bg-[var(--jl-surface-elevated)] text-[11px] font-semibold uppercase tracking-wide text-[var(--jl-text-subtle)]">
            <tr>
              <th class="px-4 py-2.5">{{ t('workspaces.securityBackups.backups.columns.kind') }}</th>
              <th class="px-4 py-2.5">{{ t('workspaces.securityBackups.backups.columns.status') }}</th>
              <th class="px-4 py-2.5">{{ t('workspaces.securityBackups.backups.columns.timestamp') }}</th>
              <th class="px-4 py-2.5">{{ t('workspaces.securityBackups.backups.columns.size') }}</th>
              <th class="px-4 py-2.5">{{ t('workspaces.securityBackups.backups.columns.checksum') }}</th>
              <th class="px-4 py-2.5 text-right">{{ t('table.actions') }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[var(--jl-border)]">
            <tr v-if="backupsQuery.isLoading.value">
              <td colspan="6" class="px-4 py-6 text-center text-[var(--jl-text-subtle)]">
                {{ t('table.loading') }}
              </td>
            </tr>
            <tr v-else-if="backupRows.length === 0">
              <td colspan="6" class="px-4 py-6 text-center text-[var(--jl-text-subtle)]">
                {{ t('table.empty') }}
              </td>
            </tr>
            <tr
              v-for="run in backupRows"
              :key="run.id"
              class="hover:bg-[var(--jl-surface)]/70"
            >
              <td class="px-4 py-2.5 font-mono font-medium text-[var(--jl-text)]">
                {{ run.kind }}
              </td>
              <td class="px-4 py-2.5">
                <UiBadge :variant="getStatusVariant(run.status)">
                  {{ run.status }}
                </UiBadge>
              </td>
              <td class="px-4 py-2.5 font-mono text-[var(--jl-text-muted)] tabular-nums">
                {{ formatDateTime(run.completed_at ?? run.created_at) }}
              </td>
              <td class="px-4 py-2.5 font-mono text-[var(--jl-text)] tabular-nums">
                {{ formatBytes(run.size_bytes) }}
              </td>
              <td
                class="px-4 py-2.5 font-mono text-[var(--jl-text-subtle)] tabular-nums"
                :title="run.sha256_checksum ?? ''"
              >
                {{ shortChecksum(run.sha256_checksum) }}
              </td>
              <td class="px-4 py-2.5 text-right">
                <UiButton
                  v-if="run.kind === 'COMPANY_ARCHIVE'"
                  variant="outline"
                  size="sm"
                  :disabled="downloadingId === run.id"
                  @click="handleDownloadArchive(run.id)"
                >
                  <Download class="h-3.5 w-3.5" />
                  {{ t('workspaces.securityBackups.archive.downloadShort') }}
                </UiButton>
                <UiButton
                  v-else
                  variant="outline"
                  size="sm"
                  :disabled="verifyRestoreBusyId === run.id"
                  @click="handleVerifyRestore(run.id)"
                >
                  <Loader2 v-if="verifyRestoreBusyId === run.id" class="h-3.5 w-3.5 animate-spin" />
                  <ShieldCheck v-else class="h-3.5 w-3.5" />
                  {{ t('workspaces.securityBackups.backups.verifyShort') }}
                </UiButton>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--jl-border)] px-4 py-2.5 text-xs text-[var(--jl-text-muted)]">
        <span class="tabular-nums">
          {{ t('table.page') }} {{ backupMeta.page }} {{ t('table.of') }} {{ Math.max(1, backupMeta.totalPages) }}
          ({{ backupMeta.total }})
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
            :disabled="page >= backupMeta.totalPages"
            @click="page = Math.min(backupMeta.totalPages, page + 1)"
          >
            {{ t('table.next') }}
          </UiButton>
        </div>
      </div>
    </section>
  </div>
</template>
