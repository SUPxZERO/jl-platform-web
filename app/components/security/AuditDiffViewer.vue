<script setup lang="ts">
import { computed, ref } from 'vue'
import { Code2, GitCompareArrows, Loader2 } from 'lucide-vue-next'
import type { JsonDiffEntry, JsonDiffResult } from '~/composables/useAuditDiff'
import UiBadge from '~/components/ui/Badge.vue'

interface Props {
  diffResult: JsonDiffResult
  beforeJson?: unknown
  afterJson?: unknown
  loading?: boolean
  error?: string | null
}

const props = withDefaults(defineProps<Props>(), {
  beforeJson: undefined,
  afterJson: undefined,
  loading: false,
  error: null,
})

const { t } = useI18n()
const viewMode = ref<'diff' | 'raw'>('diff')
const showUnchanged = ref(false)

const visibleEntries = computed<JsonDiffEntry[]>(() => {
  if (showUnchanged.value) return props.diffResult.entries
  const changedOnly: JsonDiffEntry[] = []
  for (const entry of props.diffResult.entries) {
    if (entry.kind !== 'unchanged') {
      changedOnly.push(entry)
    }
  }
  return changedOnly
})

function formatRawJson(value: unknown): string {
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

function getKindBadgeClass(kind: JsonDiffEntry['kind']): string {
  if (kind === 'added') {
    return 'border-slate-300 bg-slate-100 text-slate-900'
  }
  if (kind === 'removed') {
    return 'border-[var(--jl-accent-border)] bg-[var(--jl-accent-soft)] text-[var(--jl-accent)]'
  }
  if (kind === 'changed') {
    return 'border-slate-300 bg-slate-50 text-slate-700'
  }
  return 'border-[var(--jl-border)] bg-[var(--jl-surface)] text-[var(--jl-text-subtle)]'
}

function getRowTintClass(kind: JsonDiffEntry['kind']): string {
  if (kind === 'added') return 'bg-slate-100/70'
  if (kind === 'removed') return 'bg-[var(--jl-accent-soft)]/50'
  if (kind === 'changed') return 'bg-slate-50'
  return ''
}
</script>

<template>
  <div class="space-y-3">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap items-center gap-2">
        <span
          class="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-900 tabular-nums"
        >
          +{{ props.diffResult.summary.added }} {{ t('workspaces.securityBackups.diff.added') }}
        </span>
        <span
          class="inline-flex items-center gap-1 rounded-md border border-[var(--jl-accent-border)] bg-[var(--jl-accent-soft)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--jl-accent)] tabular-nums"
        >
          -{{ props.diffResult.summary.removed }} {{ t('workspaces.securityBackups.diff.removed') }}
        </span>
        <span
          class="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-50 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-700 tabular-nums"
        >
          ~{{ props.diffResult.summary.changed }} {{ t('workspaces.securityBackups.diff.changed') }}
        </span>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <label
          v-if="viewMode === 'diff' && props.diffResult.summary.unchanged > 0"
          class="inline-flex items-center gap-1.5 text-xs text-[var(--jl-text-muted)] cursor-pointer"
        >
          <input
            v-model="showUnchanged"
            type="checkbox"
            class="h-3.5 w-3.5 rounded border-[var(--jl-border)] accent-[var(--jl-accent)]"
          />
          <span class="tabular-nums">
            {{ t('workspaces.securityBackups.diff.showUnchanged', { count: props.diffResult.summary.unchanged }) }}
          </span>
        </label>

        <div class="inline-flex items-center gap-0.5 rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-0.5">
          <UiButton
            size="sm"
            :variant="viewMode === 'diff' ? 'secondary' : 'ghost'"
            class="h-7 px-2.5 text-xs"
            @click="viewMode = 'diff'"
          >
            <GitCompareArrows class="h-3.5 w-3.5" />
            {{ t('workspaces.securityBackups.diff.fieldDiffMode') }}
          </UiButton>
          <UiButton
            size="sm"
            :variant="viewMode === 'raw' ? 'secondary' : 'ghost'"
            class="h-7 px-2.5 text-xs"
            @click="viewMode = 'raw'"
          >
            <Code2 class="h-3.5 w-3.5" />
            {{ t('workspaces.securityBackups.diff.rawJsonMode') }}
          </UiButton>
        </div>
      </div>
    </div>

    <div
      v-if="props.loading"
      class="flex items-center gap-2 rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] px-4 py-6 text-xs text-[var(--jl-text-muted)]"
    >
      <Loader2 class="h-4 w-4 animate-spin text-[var(--jl-accent)]" />
      {{ t('workspaces.securityBackups.diff.loading') }}
    </div>

    <UiAlert
      v-else-if="props.error"
      variant="destructive"
      :description="props.error"
    />

    <div v-else-if="viewMode === 'diff'" class="overflow-hidden rounded-md border border-[var(--jl-border)]">
      <div v-if="visibleEntries.length === 0" class="p-4 text-xs italic text-[var(--jl-text-subtle)]">
        {{ t('workspaces.securityBackups.diff.noChanges') }}
      </div>
      <div v-else class="max-h-96 overflow-auto">
        <table class="w-full border-collapse text-left text-xs">
          <thead class="sticky top-0 z-10 border-b border-[var(--jl-border)] bg-[var(--jl-surface-elevated)] text-[11px] font-semibold uppercase tracking-wide text-[var(--jl-text-subtle)]">
            <tr>
              <th class="px-3 py-2">{{ t('workspaces.securityBackups.diff.fieldColumn') }}</th>
              <th class="px-3 py-2 w-24">{{ t('workspaces.securityBackups.diff.changeColumn') }}</th>
              <th class="px-3 py-2">{{ t('workspaces.securityBackups.diff.beforeColumn') }}</th>
              <th class="px-3 py-2">{{ t('workspaces.securityBackups.diff.afterColumn') }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[var(--jl-border)]">
            <tr
              v-for="entry in visibleEntries"
              :key="entry.path"
              :class="getRowTintClass(entry.kind)"
            >
              <td class="px-3 py-2 align-top">
                <div class="flex flex-wrap items-center gap-1.5">
                  <code class="font-mono text-xs font-medium text-[var(--jl-text)]">
                    {{ entry.path }}
                  </code>
                  <UiBadge v-if="entry.isHighlightedField" variant="accent">
                    {{ t('workspaces.securityBackups.diff.keyFieldBadge') }}
                  </UiBadge>
                </div>
              </td>
              <td class="px-3 py-2 align-top">
                <span
                  class="inline-flex items-center rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase"
                  :class="getKindBadgeClass(entry.kind)"
                >
                  {{ entry.kind }}
                </span>
              </td>
              <td class="px-3 py-2 align-top font-mono text-xs tabular-nums break-all">
                <span
                  v-if="entry.beforeValue !== null"
                  :class="
                    entry.kind === 'removed' || entry.kind === 'changed'
                      ? 'text-[var(--jl-accent)]'
                      : 'text-[var(--jl-text-muted)]'
                  "
                >
                  {{ entry.beforeValue }}
                </span>
                <span v-else class="text-[var(--jl-text-subtle)]">—</span>
              </td>
              <td class="px-3 py-2 align-top font-mono text-xs tabular-nums break-all">
                <span
                  v-if="entry.afterValue !== null"
                  :class="
                    entry.kind === 'added'
                      ? 'text-slate-900 font-medium'
                      : entry.kind === 'changed'
                        ? 'text-slate-700 font-medium'
                        : 'text-[var(--jl-text-muted)]'
                  "
                >
                  {{ entry.afterValue }}
                </span>
                <span v-else class="text-[var(--jl-text-subtle)]">—</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div v-else class="grid grid-cols-1 gap-4 md:grid-cols-2">
      <div class="overflow-hidden rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)]">
        <div class="border-b border-[var(--jl-border)] bg-[var(--jl-surface-elevated)] px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--jl-text-muted)]">
          {{ t('workspaces.securityBackups.drawer.beforeJson') }}
        </div>
        <pre
          v-if="beforeJson !== null && beforeJson !== undefined"
          class="max-h-80 overflow-auto p-3 font-mono text-xs leading-relaxed text-[var(--jl-text)] tabular-nums"
        >{{ formatRawJson(beforeJson) }}</pre>
        <div v-else class="p-3 text-xs italic text-[var(--jl-text-subtle)]">
          {{ t('workspaces.securityBackups.drawer.noPayload') }}
        </div>
      </div>

      <div class="overflow-hidden rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)]">
        <div class="border-b border-[var(--jl-border)] bg-[var(--jl-surface-elevated)] px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--jl-text-muted)]">
          {{ t('workspaces.securityBackups.drawer.afterJson') }}
        </div>
        <pre
          v-if="afterJson !== null && afterJson !== undefined"
          class="max-h-80 overflow-auto p-3 font-mono text-xs leading-relaxed text-[var(--jl-text)] tabular-nums"
        >{{ formatRawJson(afterJson) }}</pre>
        <div v-else class="p-3 text-xs italic text-[var(--jl-text-subtle)]">
          {{ t('workspaces.securityBackups.drawer.noPayload') }}
        </div>
      </div>
    </div>
  </div>
</template>
