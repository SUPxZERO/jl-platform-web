<script setup lang="ts">
import { computed, h, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useQuery } from '@tanstack/vue-query'
import { type ColumnDef } from '@tanstack/vue-table'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FileSpreadsheet,
  UploadCloud,
} from 'lucide-vue-next'
import { useAppStore } from '~/stores/app'
import { useServerTableQuery } from '~/composables/useServerTableQuery'
import {
  extractApiError,
  useApiClient,
  type Budget,
  type ImportJob,
  type ImportPreviewRequest,
  type ImportPreviewResponse,
  type PaginatedBudgets,
  type PaginatedImportJobs,
  type PaginationMeta,
} from '~/composables/useApiClient'
import {
  IMPORT_TARGET_FIELDS,
  arrayBufferToBase64,
  buildAutoColumnMapping,
  detectImportFormat,
  extractHeadersFromCsv,
  extractHeadersFromJson,
  type ImportEntityType,
  type ImportSourceFormat,
} from '~/composables/useImportParser'
import { formatMoney } from '~/composables/useCurrencyFormat'
import type { ServerTableTab } from '~/components/ui/ServerDataTable.vue'
import UiBadge from '~/components/ui/Badge.vue'

const { t } = useI18n()
const route = useRoute()
const appStore = useAppStore()
const api = useApiClient()

const step = ref<1 | 2 | 3 | 4>(1)
const entityType = ref<ImportEntityType>('PAYEE')
const selectedBudgetId = ref('')
const filename = ref('')
const sourceFormat = ref<ImportSourceFormat>('CSV')
const csvText = ref('')
const contentBase64 = ref('')
const jsonRows = ref<Array<Record<string, unknown>>>([])
const sourceHeaders = ref<string[]>([])
const columnMapping = ref<Record<string, string>>({})

const dragActive = ref(false)
const loadingPreview = ref(false)
const loadingCommit = ref(false)
const wizardError = ref<string | null>(null)
const previewResult = ref<ImportPreviewResponse | null>(null)
const committedIds = ref<string[]>([])

watch(
  () => route.query.entity,
  (val) => {
    if (val === 'PAYEE' || val === 'BUDGET_LINE' || val === 'PAYMENT_REQUEST') {
      entityType.value = val
    }
  },
  { immediate: true },
)

const budgetsQuery = useQuery<PaginatedBudgets>({
  queryKey: ['import-budgets', () => appStore.activeCompanyId],
  queryFn: async () => {
    const { data, error } = await api.GET('/api/v1/budgets', {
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

const budgets = computed<Budget[]>(() => budgetsQuery.data.value?.data ?? [])

const tableQuery = useServerTableQuery({
  tab: 'all',
  dept: 'all',
  q: '',
  page: 1,
  pageSize: 10,
  sortBy: 'created_at',
  sortDir: 'desc',
})

const importJobsQuery = useQuery<PaginatedImportJobs>({
  queryKey: ['import-jobs', tableQuery.apiQueryParams, () => appStore.activeCompanyId],
  queryFn: async () => {
    const qState = tableQuery.state.value
    const { data, error } = await api.GET('/api/v1/imports', {
      params: {
        query: {
          tab: qState.tab,
          q: qState.q || undefined,
          page: qState.page,
          pageSize: qState.pageSize,
          sortBy: qState.sortBy,
          sortDir: qState.sortDir,
        },
      },
    })
    if (error || !data) {
      throw new Error(extractApiError(error, t('table.error')).message)
    }
    return data
  },
})

const importJobs = computed<ImportJob[]>(() => importJobsQuery.data.value?.data ?? [])
const importJobsMeta = computed<PaginationMeta>(
  () =>
    importJobsQuery.data.value?.meta ?? {
      page: tableQuery.state.value.page,
      pageSize: tableQuery.state.value.pageSize,
      total: 0,
      totalPages: 1,
      tabCounts: {},
      aggregates: {},
    },
)

const jobTabs = computed<ServerTableTab[]>(() => [
  { id: 'all', label: t('table.tabs.all'), countKey: 'all' },
  { id: 'PREVIEWED', label: t('imports.status.previewed'), countKey: 'PREVIEWED' },
  { id: 'COMMITTED', label: t('imports.status.committed'), countKey: 'COMMITTED' },
  { id: 'FAILED', label: t('imports.status.failed'), countKey: 'FAILED' },
])

function statusVariant(status: ImportJob['status']): 'success' | 'warning' | 'destructive' {
  if (status === 'COMMITTED') return 'success'
  if (status === 'FAILED') return 'destructive'
  return 'warning'
}

const jobColumns = computed<ColumnDef<ImportJob, unknown>[]>(() => [
  {
    id: 'filename',
    accessorKey: 'filename',
    header: () => t('imports.history.filename'),
    cell: ({ row }) =>
      h('span', { class: 'font-mono text-xs font-medium text-[var(--jl-text)]' }, row.original.filename),
  },
  {
    id: 'entity_type',
    accessorKey: 'entity_type',
    header: () => t('imports.history.entityType'),
    cell: ({ row }) => h(UiBadge, { variant: 'default' }, () => row.original.entity_type),
  },
  {
    id: 'source_format',
    accessorKey: 'source_format',
    header: () => t('imports.history.format'),
    cell: ({ row }) => h('span', { class: 'font-mono text-xs' }, row.original.source_format),
  },
  {
    id: 'status',
    accessorKey: 'status',
    header: () => t('table.columns.status'),
    cell: ({ row }) =>
      h(UiBadge, { variant: statusVariant(row.original.status) }, () => row.original.status),
  },
  {
    id: 'summary_json',
    accessorKey: 'summary_json',
    enableSorting: false,
    header: () => t('imports.history.rowsSummary'),
    cell: ({ row }) =>
      h(
        'span',
        { class: 'font-mono text-xs tabular-nums text-[var(--jl-text-muted)]' },
        `${row.original.summary_json.valid_rows}/${row.original.summary_json.total_rows} (${row.original.summary_json.error_rows} err)`,
      ),
  },
  {
    id: 'created_at',
    accessorKey: 'created_at',
    header: () => t('drawer.createdAt'),
    cell: ({ row }) =>
      h(
        'span',
        { class: 'text-xs tabular-nums text-[var(--jl-text-subtle)]' },
        new Date(row.original.created_at).toLocaleString(),
      ),
  },
])

const targetFields = computed(() => IMPORT_TARGET_FIELDS[entityType.value])

function buildPreviewPayload(includeMapping: boolean): ImportPreviewRequest {
  const mappingEntries = Object.entries(columnMapping.value).filter(([, src]) => src.trim().length > 0)
  const payload: ImportPreviewRequest = {
    entity_type: entityType.value,
    filename: filename.value || `import.${sourceFormat.value.toLowerCase()}`,
    source_format: sourceFormat.value,
    budget_id: entityType.value === 'BUDGET_LINE' && selectedBudgetId.value ? selectedBudgetId.value : undefined,
    column_mapping: includeMapping && mappingEntries.length > 0 ? Object.fromEntries(mappingEntries) : undefined,
  }
  if (sourceFormat.value === 'CSV') {
    payload.csv_text = csvText.value
  } else if (sourceFormat.value === 'JSON') {
    payload.rows = jsonRows.value
  } else {
    payload.content_base64 = contentBase64.value
  }
  return payload
}

async function processFile(file: File): Promise<void> {
  wizardError.value = null
  previewResult.value = null
  committedIds.value = []
  filename.value = file.name
  const fmt = detectImportFormat(file.name)
  sourceFormat.value = fmt

  try {
    if (fmt === 'CSV') {
      const text = await file.text()
      csvText.value = text
      contentBase64.value = ''
      jsonRows.value = []
      sourceHeaders.value = extractHeadersFromCsv(text)
      columnMapping.value = buildAutoColumnMapping(sourceHeaders.value, entityType.value)
      step.value = 2
      return
    }

    if (fmt === 'JSON') {
      const text = await file.text()
      const parsed = extractHeadersFromJson(text)
      jsonRows.value = parsed.rows
      csvText.value = ''
      contentBase64.value = ''
      sourceHeaders.value = parsed.headers
      columnMapping.value = buildAutoColumnMapping(sourceHeaders.value, entityType.value)
      step.value = 2
      return
    }

    const buffer = await file.arrayBuffer()
    contentBase64.value = arrayBufferToBase64(buffer)
    csvText.value = ''
    jsonRows.value = []
    loadingPreview.value = true
    const { data, error } = await api.POST('/api/v1/imports/preview', {
      body: buildPreviewPayload(false),
    })
    if (error || !data) {
      wizardError.value = extractApiError(error, t('imports.errors.parseFailed')).message
      return
    }
    const headerSet = new Set<string>(Object.values(data.data.column_mapping_json ?? {}))
    for (const row of data.preview_rows) {
      for (const k of Object.keys(row)) {
        headerSet.add(k)
      }
    }
    sourceHeaders.value = Array.from(headerSet)
    columnMapping.value = {
      ...buildAutoColumnMapping(sourceHeaders.value, entityType.value),
      ...(data.data.column_mapping_json ?? {}),
    }
    previewResult.value = data
    step.value = 2
  } catch (err) {
    wizardError.value = err instanceof Error ? err.message : t('imports.errors.parseFailed')
  } finally {
    loadingPreview.value = false
  }
}

function handleFileInput(event: Event): void {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (file) {
    void processFile(file)
  }
}

function handleDrop(event: DragEvent): void {
  dragActive.value = false
  const file = event.dataTransfer?.files?.[0]
  if (file) {
    void processFile(file)
  }
}

function loadSampleTemplate(): void {
  wizardError.value = null
  if (entityType.value === 'PAYEE') {
    filename.value = 'payees-template.csv'
    sourceFormat.value = 'CSV'
    csvText.value = 'code,name,payee_type,bank_name,bank_account_no\nSUP-101,Phnom Penh Packaging Co.,SUPPLIER,ABA Bank,001-998-112\nSUP-102,Mekong Cold Chain Ltd.,CONTRACTOR,ACLEDA,002-441-889'
  } else if (entityType.value === 'BUDGET_LINE') {
    filename.value = 'budget-lines-template.csv'
    sourceFormat.value = 'CSV'
    csvText.value = 'category_code,name,approved_amount,currency_code,guardrail_mode\nRAW-01,Raw Sugar & Packaging,12000.00,USD,SOFT_WARNING\nLOG-01,Cold Chain Logistics,8500.00,USD,HARD_BLOCK'
  } else {
    filename.value = 'requests-template.csv'
    sourceFormat.value = 'CSV'
    csvText.value = 'title,subtotal_amount,tax_amount,currency_code,tax_invoice_no\nMonthly Packaging Batch,1200.00,120.00,USD,INV-2026-001'
  }
  sourceHeaders.value = extractHeadersFromCsv(csvText.value)
  columnMapping.value = buildAutoColumnMapping(sourceHeaders.value, entityType.value)
  step.value = 2
}

async function runDryRunPreview(): Promise<void> {
  wizardError.value = null
  loadingPreview.value = true
  try {
    const { data, error } = await api.POST('/api/v1/imports/preview', {
      body: buildPreviewPayload(true),
    })
    if (error || !data) {
      wizardError.value = extractApiError(error, t('imports.errors.previewFailed')).message
      return
    }
    previewResult.value = data
    step.value = 3
    await importJobsQuery.refetch()
  } finally {
    loadingPreview.value = false
  }
}

async function handleCommitImport(): Promise<void> {
  if (!previewResult.value) return
  wizardError.value = null
  loadingCommit.value = true
  try {
    const { data, error } = await api.POST('/api/v1/imports/{jobId}/commit', {
      params: { path: { jobId: previewResult.value.data.id } },
    })
    if (error || !data) {
      wizardError.value = extractApiError(error, t('imports.errors.commitFailed')).message
      return
    }
    committedIds.value = data.committed_ids
    previewResult.value = {
      ...previewResult.value,
      data: data.data,
    }
    step.value = 4
    await importJobsQuery.refetch()
  } finally {
    loadingCommit.value = false
  }
}

function resetWizard(): void {
  step.value = 1
  filename.value = ''
  csvText.value = ''
  contentBase64.value = ''
  jsonRows.value = []
  sourceHeaders.value = []
  columnMapping.value = {}
  previewResult.value = null
  committedIds.value = []
  wizardError.value = null
}

const previewColumns = computed<string[]>(() => {
  const first = previewResult.value?.preview_rows?.[0]
  if (!first) return []
  return Object.keys(first)
})

const canCommit = computed(() => {
  const summary = previewResult.value?.data.summary_json
  if (!summary) return false
  return summary.valid_rows > 0 && summary.error_rows === 0
})
</script>

<template>
  <div class="space-y-6">
    <!-- Header -->
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 class="text-xl font-semibold tracking-tight text-[var(--jl-text)]">
          {{ t('imports.title') }}
        </h1>
        <p class="mt-1 text-sm text-[var(--jl-text-muted)]">
          {{ t('imports.subtitle') }}
        </p>
      </div>

      <UiButton v-if="step > 1" variant="outline" size="sm" @click="resetWizard">
        {{ t('imports.actions.startOver') }}
      </UiButton>
    </div>

    <!-- 4-Step Stepper -->
    <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
      <div
        v-for="s in [
          { num: 1, label: t('imports.steps.upload') },
          { num: 2, label: t('imports.steps.mapColumns') },
          { num: 3, label: t('imports.steps.dryRun') },
          { num: 4, label: t('imports.steps.commit') },
        ]"
        :key="s.num"
        class="flex items-center gap-2.5 rounded-md border px-3 py-2 text-xs font-medium"
        :class="
          step === s.num
            ? 'border-[var(--jl-accent)] bg-[var(--jl-accent)]/10 text-[var(--jl-accent)]'
            : step > s.num
              ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
              : 'border-[var(--jl-border)] bg-[var(--jl-card)] text-[var(--jl-text-muted)]'
        "
      >
        <span
          class="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border text-[11px] font-mono font-semibold tabular-nums"
          :class="
            step === s.num
              ? 'border-[var(--jl-accent)] bg-[var(--jl-accent)] text-white'
              : 'border-[var(--jl-border)] bg-[var(--jl-surface)]'
          "
        >
          {{ s.num }}
        </span>
        <span class="truncate">{{ s.label }}</span>
      </div>
    </div>

    <div
      v-if="wizardError"
      class="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
    >
      {{ wizardError }}
    </div>

    <!-- Step 1: Upload -->
    <div v-if="step === 1" class="jl-card rounded-lg p-5 space-y-5">
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div class="space-y-1.5">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">
            {{ t('imports.fields.entityType') }}
          </label>
          <select
            v-model="entityType"
            class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm text-[var(--jl-text)]"
          >
            <option value="PAYEE">{{ t('imports.entities.payee') }}</option>
            <option value="BUDGET_LINE">{{ t('imports.entities.budgetLine') }}</option>
            <option value="PAYMENT_REQUEST">{{ t('imports.entities.paymentRequest') }}</option>
          </select>
        </div>

        <div v-if="entityType === 'BUDGET_LINE'" class="space-y-1.5">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">
            {{ t('imports.fields.targetBudget') }}
          </label>
          <select
            v-model="selectedBudgetId"
            class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm text-[var(--jl-text)]"
          >
            <option value="">{{ t('imports.fields.autoBudget') }}</option>
            <option v-for="b in budgets" :key="b.id" :value="b.id">
              {{ b.code }} — {{ b.name }} (FY {{ b.fiscal_year }})
            </option>
          </select>
        </div>
      </div>

      <div
        class="flex flex-col items-center justify-center rounded-lg border border-dashed px-6 py-10 text-center transition-colors"
        :class="
          dragActive
            ? 'border-[var(--jl-accent)] bg-[var(--jl-accent)]/5'
            : 'border-[var(--jl-border-strong)] bg-[var(--jl-surface)]/50'
        "
        @dragover.prevent="dragActive = true"
        @dragleave.prevent="dragActive = false"
        @drop.prevent="handleDrop"
      >
        <UploadCloud class="h-8 w-8 text-[var(--jl-text-subtle)]" />
        <p class="mt-2 text-sm font-medium text-[var(--jl-text)]">
          {{ t('imports.dropzone.title') }}
        </p>
        <p class="mt-1 text-xs text-[var(--jl-text-subtle)]">
          {{ t('imports.dropzone.formats') }}
        </p>

        <div class="mt-4 flex flex-wrap items-center justify-center gap-2">
          <label
            class="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-xs font-medium text-[var(--jl-text)] hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <FileSpreadsheet class="h-3.5 w-3.5" />
            <span>{{ loadingPreview ? t('table.loading') : t('imports.actions.chooseFile') }}</span>
            <input
              type="file"
              accept=".xlsx,.xls,.csv,.json"
              class="sr-only"
              @change="handleFileInput"
            />
          </label>
          <UiButton type="button" variant="outline" size="sm" @click="loadSampleTemplate">
            {{ t('imports.actions.loadTemplate') }}
          </UiButton>
        </div>
      </div>
    </div>

    <!-- Step 2: Map Columns -->
    <div v-if="step === 2" class="jl-card rounded-lg p-5 space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--jl-border)] pb-3">
        <div>
          <h2 class="text-sm font-semibold text-[var(--jl-text)]">
            {{ t('imports.steps.mapColumns') }} · <span class="font-mono">{{ filename }}</span>
          </h2>
          <p class="text-xs text-[var(--jl-text-subtle)]">
            {{ t('imports.mapping.subtitle') }}
          </p>
        </div>
        <UiBadge variant="default">{{ sourceFormat }} · {{ entityType }}</UiBadge>
      </div>

      <div class="overflow-x-auto rounded-md border border-[var(--jl-border)]">
        <table class="w-full border-collapse text-left text-xs">
          <thead class="border-b border-[var(--jl-border)] bg-[var(--jl-surface-elevated)] text-[11px] font-semibold uppercase tracking-wide text-[var(--jl-text-muted)]">
            <tr>
              <th class="px-3.5 py-2">{{ t('imports.mapping.targetField') }}</th>
              <th class="px-3.5 py-2">{{ t('imports.mapping.required') }}</th>
              <th class="px-3.5 py-2">{{ t('imports.mapping.sourceColumn') }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[var(--jl-border)]">
            <tr v-for="field in targetFields" :key="field.key">
              <td class="px-3.5 py-2 font-mono font-medium text-[var(--jl-text)]">
                {{ field.key }}
              </td>
              <td class="px-3.5 py-2">
                <UiBadge :variant="field.required ? 'accent' : 'default'">
                  {{ field.required ? t('imports.mapping.yes') : t('imports.mapping.optional') }}
                </UiBadge>
              </td>
              <td class="px-3.5 py-2">
                <select
                  v-model="columnMapping[field.key]"
                  class="h-8 w-full max-w-xs rounded border border-[var(--jl-border)] bg-[var(--jl-card)] px-2 text-xs text-[var(--jl-text)]"
                >
                  <option value="">— {{ t('imports.mapping.unmapped') }} —</option>
                  <option v-for="hdr in sourceHeaders" :key="hdr" :value="hdr">
                    {{ hdr }}
                  </option>
                </select>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="flex items-center justify-between pt-2">
        <UiButton variant="outline" size="sm" @click="step = 1">
          <ArrowLeft class="h-3.5 w-3.5" />
          {{ t('table.previous') }}
        </UiButton>
        <UiButton size="sm" :disabled="loadingPreview" @click="runDryRunPreview">
          {{ loadingPreview ? t('imports.actions.validating') : t('imports.actions.runDryRun') }}
          <ArrowRight class="h-3.5 w-3.5" />
        </UiButton>
      </div>
    </div>

    <!-- Step 3: Dry-Run Validation Preview -->
    <div v-if="step === 3 && previewResult" class="space-y-4">
      <div class="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div class="jl-card rounded-lg p-3.5">
          <div class="text-[11px] text-[var(--jl-text-subtle)]">{{ t('imports.summary.totalRows') }}</div>
          <div class="mt-1 text-xl font-semibold font-mono tabular-nums">
            {{ previewResult.data.summary_json.total_rows }}
          </div>
        </div>
        <div class="jl-card rounded-lg p-3.5">
          <div class="text-[11px] text-[var(--jl-text-subtle)]">{{ t('imports.summary.validRows') }}</div>
          <div class="mt-1 text-xl font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {{ previewResult.data.summary_json.valid_rows }}
          </div>
        </div>
        <div class="jl-card rounded-lg p-3.5">
          <div class="text-[11px] text-[var(--jl-text-subtle)]">{{ t('imports.summary.errorRows') }}</div>
          <div
            class="mt-1 text-xl font-semibold font-mono tabular-nums"
            :class="previewResult.data.summary_json.error_rows > 0 ? 'text-red-600 dark:text-red-400' : 'text-[var(--jl-text)]'"
          >
            {{ previewResult.data.summary_json.error_rows }}
          </div>
        </div>
        <div class="jl-card rounded-lg p-3.5">
          <div class="text-[11px] text-[var(--jl-text-subtle)]">{{ t('imports.summary.duplicateWarnings') }}</div>
          <div
            class="mt-1 text-xl font-semibold font-mono tabular-nums"
            :class="previewResult.data.summary_json.duplicate_rows > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-[var(--jl-text)]'"
          >
            {{ previewResult.data.summary_json.duplicate_rows }}
          </div>
        </div>
        <div class="jl-card rounded-lg p-3.5 col-span-2 lg:col-span-1">
          <div class="text-[11px] text-[var(--jl-text-subtle)]">{{ t('imports.summary.baseTotal') }}</div>
          <div class="mt-1 text-xl font-semibold font-mono tabular-nums text-[var(--jl-accent)]">
            {{
              formatMoney(
                previewResult.data.summary_json.total_base_amount,
                previewResult.data.summary_json.base_currency_code,
                appStore.currencies,
              )
            }}
          </div>
        </div>
      </div>

      <!-- Row-Level Validation Errors -->
      <div
        v-if="previewResult.data.errors_json.length > 0"
        class="jl-card rounded-lg overflow-hidden"
      >
        <div class="flex items-center gap-2 border-b border-[var(--jl-border)] bg-red-50/70 px-4 py-2.5 text-xs font-semibold text-red-800 dark:bg-red-950/30 dark:text-red-300">
          <AlertTriangle class="h-4 w-4" />
          {{ t('imports.summary.errorsTableTitle') }} ({{ previewResult.data.errors_json.length }})
        </div>
        <div class="max-h-60 overflow-auto">
          <table class="w-full border-collapse text-left text-xs">
            <thead class="border-b border-[var(--jl-border)] bg-[var(--jl-surface-elevated)] text-[11px] font-semibold uppercase text-[var(--jl-text-muted)]">
              <tr>
                <th class="px-3.5 py-2">{{ t('imports.errorsTable.row') }}</th>
                <th class="px-3.5 py-2">{{ t('imports.errorsTable.field') }}</th>
                <th class="px-3.5 py-2">{{ t('imports.errorsTable.code') }}</th>
                <th class="px-3.5 py-2">{{ t('imports.errorsTable.message') }}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[var(--jl-border)]">
              <tr v-for="(err, idx) in previewResult.data.errors_json" :key="`${err.row_number}-${idx}`">
                <td class="px-3.5 py-2 font-mono tabular-nums">{{ err.row_number }}</td>
                <td class="px-3.5 py-2 font-mono">{{ err.field }}</td>
                <td class="px-3.5 py-2">
                  <UiBadge :variant="err.code.includes('DUPLICATE') ? 'warning' : 'destructive'">
                    {{ err.code }}
                  </UiBadge>
                </td>
                <td class="px-3.5 py-2 text-[var(--jl-text-muted)]">{{ err.message }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Mapped Preview Rows -->
      <div class="jl-card rounded-lg overflow-hidden">
        <div class="border-b border-[var(--jl-border)] px-4 py-2.5 text-xs font-semibold text-[var(--jl-text)]">
          {{ t('imports.summary.previewTableTitle') }}
        </div>
        <div v-if="previewResult.preview_rows.length === 0" class="px-4 py-6 text-center text-xs text-[var(--jl-text-subtle)]">
          {{ t('table.empty') }}
        </div>
        <div v-else class="max-h-72 overflow-auto">
          <table class="w-full border-collapse text-left text-xs">
            <thead class="border-b border-[var(--jl-border)] bg-[var(--jl-surface-elevated)] text-[11px] font-semibold uppercase text-[var(--jl-text-muted)]">
              <tr>
                <th v-for="col in previewColumns" :key="col" class="whitespace-nowrap px-3.5 py-2 font-mono">
                  {{ col }}
                </th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[var(--jl-border)]">
              <tr v-for="(row, rIdx) in previewResult.preview_rows" :key="rIdx">
                <td
                  v-for="col in previewColumns"
                  :key="col"
                  class="whitespace-nowrap px-3.5 py-2 font-mono tabular-nums text-[var(--jl-text)]"
                >
                  {{ row[col] ?? '—' }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="flex items-center justify-between">
        <UiButton variant="outline" size="sm" @click="step = 2">
          <ArrowLeft class="h-3.5 w-3.5" />
          {{ t('imports.actions.backToMap') }}
        </UiButton>
        <UiButton
          size="sm"
          :disabled="!canCommit || loadingCommit"
          @click="handleCommitImport"
        >
          <CheckCircle2 class="h-3.5 w-3.5" />
          {{ loadingCommit ? t('imports.actions.committing') : t('imports.actions.commitImport') }}
        </UiButton>
      </div>
    </div>

    <!-- Step 4: Committed -->
    <div v-if="step === 4 && previewResult" class="jl-card rounded-lg p-6 space-y-4">
      <div class="flex items-start gap-3">
        <CheckCircle2 class="h-6 w-6 shrink-0 text-emerald-600" />
        <div class="space-y-1">
          <h2 class="text-base font-semibold text-[var(--jl-text)]">
            {{ t('imports.committed.title') }}
          </h2>
          <p class="text-xs text-[var(--jl-text-muted)] tabular-nums">
            {{ t('imports.committed.countLabel') }}: <strong>{{ committedIds.length }}</strong> · {{ previewResult.data.filename }}
          </p>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2 pt-2">
        <NuxtLink to="/budget">
          <UiButton variant="outline" size="sm">{{ t('nav.budget') }}</UiButton>
        </NuxtLink>
        <NuxtLink to="/payments?view=payees">
          <UiButton variant="outline" size="sm">{{ t('nav.payments') }}</UiButton>
        </NuxtLink>
        <NuxtLink to="/expenses">
          <UiButton variant="outline" size="sm">{{ t('nav.expenses') }}</UiButton>
        </NuxtLink>
        <UiButton size="sm" @click="resetWizard">
          {{ t('imports.actions.importAnother') }}
        </UiButton>
      </div>
    </div>

    <!-- Recent Import Jobs History -->
    <div class="space-y-3">
      <div>
        <h2 class="text-sm font-semibold text-[var(--jl-text)]">
          {{ t('imports.history.title') }}
        </h2>
        <p class="text-xs text-[var(--jl-text-subtle)]">
          {{ t('imports.history.subtitle') }}
        </p>
      </div>

      <UiServerDataTable
        page-key="imports"
        :columns="jobColumns"
        :data="importJobs"
        :meta="importJobsMeta"
        :table-query="tableQuery"
        :tabs="jobTabs"
        :is-loading="importJobsQuery.isLoading.value"
        :is-error="importJobsQuery.isError.value"
        @retry="importJobsQuery.refetch()"
      />
    </div>
  </div>
</template>
