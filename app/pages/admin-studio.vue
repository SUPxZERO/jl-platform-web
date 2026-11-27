<script setup lang="ts">
import { computed, h, ref, watch } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { type ColumnDef } from '@tanstack/vue-table'
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Coins,
  Hash,
  ListChecks,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  UploadCloud,
  X,
} from 'lucide-vue-next'
import type { components } from '~/api/schema'
import { useAppStore } from '~/stores/app'
import { extractApiError, useApiClient } from '~/composables/useApiClient'
import { useServerTableQuery } from '~/composables/useServerTableQuery'
import UiBadge from '~/components/ui/Badge.vue'

type StudioTab = 'brandingCurrency' | 'customFields' | 'approvalRules' | 'numberingRoles'
type Company = components['schemas']['Company']
type UpdateBrandingRequest = components['schemas']['UpdateBrandingRequest']
type Currency = components['schemas']['Currency']
type CreateCurrencyRequest = components['schemas']['CreateCurrencyRequest']
type PaginatedCurrencies = components['schemas']['PaginatedCurrencies']
type PaginationMeta = components['schemas']['PaginationMeta']

const ACCENT_SWATCHES = [
  { label: 'Slate', hex: '#334155' },
  { label: 'Crimson', hex: '#B3202F' },
  { label: 'Gold', hex: '#C99A2E' },
] as const

const HEX_COLOR_PATTERN = /^#[0-9A-Fa-f]{6}$/

const { t } = useI18n()
const appStore = useAppStore()
const api = useApiClient()

const activeStudioTab = ref<StudioTab>('brandingCurrency')
const provisionWizardOpen = ref(false)
const logoUploading = ref(false)
const logoInputRef = ref<HTMLInputElement | null>(null)

// ---------------------------------------------------------------------------
// Section 1: Company Profile & Branding (GET & PATCH /api/v1/admin/branding)
// ---------------------------------------------------------------------------

const companyForm = ref({
  name: appStore.activeCompany.name,
  legal_name: appStore.activeCompany.legalName,
  accent_color: appStore.activeCompany.accentColor || '#B3202F',
  fiscal_year_start_month: '1',
  logo_url: appStore.activeCompany.logoUrl ?? '',
})
const companyFormDirty = ref(false)
const companySaving = ref(false)
const companySaveError = ref<string | null>(null)
const companySaved = ref(false)

const companyQuery = useQuery<Company>({
  queryKey: ['company-branding', () => appStore.activeCompanyId],
  queryFn: async () => {
    const { data: payload, error } = await api.GET('/api/v1/admin/branding')
    if (error || !payload) {
      throw new Error(extractApiError(error, t('workspaces.adminStudio.companyLoadError')).message)
    }
    return payload.data
  },
})

function syncFormFromCompany(company: Company): void {
  companyForm.value = {
    name: company.name,
    legal_name: company.legal_name,
    accent_color: company.accent_color || '#B3202F',
    fiscal_year_start_month: String(company.fiscal_year_start_month),
    logo_url: company.logo_url ?? '',
  }
  companyFormDirty.value = false
}

watch(
  () => companyQuery.data.value,
  (company) => {
    if (!company) return
    if (!companyFormDirty.value) {
      syncFormFromCompany(company)
    }
    appStore.setCompanyProfile({
      id: company.id,
      name: company.name,
      legalName: company.legal_name,
      accentColor: company.accent_color,
      baseCurrency: appStore.activeCompany.baseCurrency,
      logoUrl: company.logo_url,
    })
  },
  { immediate: true },
)

async function handleLogoFileChange(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return

  logoUploading.value = true
  companySaveError.value = null
  try {
    const mimeType = file.type || 'image/png'
    const { data, error } = await api.POST('/api/v1/admin/branding/logo-presign', {
      body: {
        file_name: file.name,
        mime_type: mimeType,
        size_bytes: file.size,
      },
    })
    if (error || !data) {
      companySaveError.value = extractApiError(error, t('receipts.uploadFailed')).message
      return
    }
    if (data.data.storageProvider === 'R2') {
      const putRes = await fetch(data.data.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': mimeType },
        body: file,
      })
      if (!putRes.ok) {
        companySaveError.value = t('receipts.uploadFailed')
        return
      }
    }
    const att = data.data.attachment as { id?: string; object_key?: string }
    const { data: dl } = att.id
      ? await api.GET('/api/v1/documents/{id}/download', {
          params: { path: { id: att.id } },
        })
      : { data: null }
    companyForm.value.logo_url = dl?.data.downloadUrl ?? data.data.uploadUrl
    markCompanyDirty()
  } finally {
    logoUploading.value = false
  }
}

const isAccentValid = computed(() =>
  HEX_COLOR_PATTERN.test(companyForm.value.accent_color.trim()),
)

const previewAccentColor = computed(() =>
  isAccentValid.value ? companyForm.value.accent_color.trim() : '#B3202F',
)

function selectAccentSwatch(hex: string): void {
  companyForm.value.accent_color = hex
  companyFormDirty.value = true
  companySaved.value = false
  companySaveError.value = null
}

function markCompanyDirty(): void {
  companyFormDirty.value = true
  companySaved.value = false
  companySaveError.value = null
}

async function handleSaveCompany(): Promise<void> {
  companySaveError.value = null
  companySaved.value = false

  const name = companyForm.value.name.trim()
  const legalName = companyForm.value.legal_name.trim()
  const accentColor = companyForm.value.accent_color.trim()
  const fiscalMonth = Number.parseInt(companyForm.value.fiscal_year_start_month, 10)
  const logoUrl = companyForm.value.logo_url.trim()

  if (!name || !legalName) {
    companySaveError.value = `${t('workspaces.adminStudio.companyNameLabel')} & ${t('workspaces.adminStudio.legalNameLabel')}`
    return
  }

  if (!HEX_COLOR_PATTERN.test(accentColor)) {
    companySaveError.value = `${t('workspaces.adminStudio.accentColorLabel')}: #RRGGBB`
    return
  }

  if (!Number.isInteger(fiscalMonth) || fiscalMonth < 1 || fiscalMonth > 12) {
    companySaveError.value = `${t('workspaces.adminStudio.fiscalMonthLabel')} (1–12)`
    return
  }

  const body: UpdateBrandingRequest = {
    name,
    legal_name: legalName,
    accent_color: accentColor,
    fiscal_year_start_month: fiscalMonth,
    logo_url: logoUrl.length > 0 ? logoUrl : null,
  }

  companySaving.value = true
  try {
    const { data: payload, error } = await api.PATCH('/api/v1/admin/branding', {
      body,
    })
    if (error || !payload) {
      companySaveError.value =
        extractApiError(error, t('workspaces.adminStudio.companyLoadError')).message
      return
    }

    const updated = payload.data
    syncFormFromCompany(updated)
    companySaved.value = true
    appStore.setCompanyProfile({
      id: updated.id,
      name: updated.name,
      legalName: updated.legal_name,
      accentColor: updated.accent_color,
      baseCurrency: appStore.activeCompany.baseCurrency,
      logoUrl: updated.logo_url,
    })
    void companyQuery.refetch()
  } catch (err) {
    companySaveError.value =
      err instanceof Error ? err.message : t('workspaces.adminStudio.companyLoadError')
  } finally {
    companySaving.value = false
  }
}

// ---------------------------------------------------------------------------
// Section 2: Dynamic Currency Engine (GET & POST /api/v1/currencies)
// ---------------------------------------------------------------------------

const tableQuery = useServerTableQuery({
  sortBy: 'code',
  sortDir: 'asc',
})

const currenciesQuery = useQuery<PaginatedCurrencies>({
  queryKey: ['currencies', tableQuery.apiQueryParams, () => appStore.activeCompanyId],
  queryFn: async () => {
    const qState = tableQuery.state.value
    const { data: payload, error } = await api.GET('/api/v1/currencies', {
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
      throw new Error(error?.error.message ?? t('table.error'))
    }
    return payload
  },
})

const tableRows = computed<Currency[]>(() => currenciesQuery.data.value?.data ?? [])
const tableMeta = computed<PaginationMeta>(
  () =>
    currenciesQuery.data.value?.meta ?? {
      page: tableQuery.state.value.page,
      pageSize: tableQuery.state.value.pageSize,
      total: 0,
      totalPages: 1,
      tabCounts: {},
      aggregates: {},
    },
)

const columns = computed<ColumnDef<Currency, unknown>[]>(() => [
  {
    id: 'code',
    accessorKey: 'code',
    header: () => t('workspaces.adminStudio.columns.code'),
    cell: ({ row }) =>
      h('span', { class: 'font-mono text-xs font-semibold tabular-nums' }, row.original.code),
  },
  {
    id: 'name',
    accessorKey: 'name',
    header: () => t('workspaces.adminStudio.columns.name'),
    cell: ({ row }) =>
      h('span', { class: 'font-medium text-[var(--jl-text)]' }, row.original.name),
  },
  {
    id: 'symbol',
    accessorKey: 'symbol',
    header: () => t('workspaces.adminStudio.columns.symbol'),
    cell: ({ row }) =>
      h('span', { class: 'font-mono text-xs tabular-nums' }, row.original.symbol),
  },
  {
    id: 'decimal_places',
    accessorKey: 'decimal_places',
    header: () => t('workspaces.adminStudio.columns.decimalPlaces'),
    cell: ({ row }) =>
      h(
        'span',
        { class: 'block text-right font-mono text-xs tabular-nums text-[var(--jl-text)]' },
        String(row.original.decimal_places),
      ),
  },
  {
    id: 'rate_to_base',
    accessorKey: 'rate_to_base',
    header: () => t('workspaces.adminStudio.columns.rateToBase'),
    cell: ({ row }) =>
      h(
        'span',
        { class: 'block text-right font-mono text-xs tabular-nums text-[var(--jl-text)]' },
        row.original.rate_to_base,
      ),
  },
  {
    id: 'is_base',
    accessorKey: 'is_base',
    header: () => t('workspaces.adminStudio.columns.base'),
    cell: ({ row }) =>
      h(
        UiBadge,
        { variant: row.original.is_base ? 'gold' : 'default' },
        () =>
          row.original.is_base
            ? t('workspaces.adminStudio.baseBadge')
            : t('workspaces.adminStudio.quoteBadge'),
      ),
  },
  {
    id: 'is_active',
    accessorKey: 'is_active',
    header: () => t('workspaces.adminStudio.columns.status'),
    cell: ({ row }) =>
      h(
        UiBadge,
        { variant: row.original.is_active ? 'success' : 'default' },
        () =>
          row.original.is_active
            ? t('table.columns.active')
            : t('table.columns.inactive'),
      ),
  },
  {
    id: 'updated_at',
    accessorKey: 'updated_at',
    header: () => t('workspaces.adminStudio.columns.updatedAt'),
    cell: ({ row }) =>
      h(
        'span',
        { class: 'text-xs text-[var(--jl-text-subtle)] tabular-nums' },
        new Date(row.original.updated_at).toLocaleDateString(),
      ),
  },
])

// Add Currency inline form
const showAddCurrencyForm = ref(false)
const creatingCurrency = ref(false)
const currencyCreateError = ref<string | null>(null)
const currencyCreatedMessage = ref<string | null>(null)

const newCurrencyForm = ref({
  code: '',
  name: '',
  symbol: '',
  decimal_places: '2',
  rate_to_base: '1.000000',
  is_base: false,
  is_active: true,
})

function resetNewCurrencyForm(): void {
  newCurrencyForm.value = {
    code: '',
    name: '',
    symbol: '',
    decimal_places: '2',
    rate_to_base: '1.000000',
    is_base: false,
    is_active: true,
  }
}

function toggleAddCurrencyForm(): void {
  showAddCurrencyForm.value = !showAddCurrencyForm.value
  currencyCreateError.value = null
  if (showAddCurrencyForm.value) {
    currencyCreatedMessage.value = null
  }
}

function cancelAddCurrency(): void {
  showAddCurrencyForm.value = false
  currencyCreateError.value = null
  resetNewCurrencyForm()
}

async function handleCreateCurrency(): Promise<void> {
  currencyCreateError.value = null
  currencyCreatedMessage.value = null

  const code = newCurrencyForm.value.code.trim().toUpperCase()
  const name = newCurrencyForm.value.name.trim()
  const symbol = newCurrencyForm.value.symbol.trim()
  const decimalPlaces = Number.parseInt(newCurrencyForm.value.decimal_places, 10)
  const rateToBase = newCurrencyForm.value.rate_to_base.trim()

  if (!code || !name || !symbol || !rateToBase) {
    currencyCreateError.value = `${t('workspaces.adminStudio.currencyCodeLabel')}, ${t('workspaces.adminStudio.currencyNameLabel')}, ${t('workspaces.adminStudio.currencySymbolLabel')}, ${t('workspaces.adminStudio.rateToBaseLabel')}`
    return
  }

  if (!Number.isInteger(decimalPlaces) || decimalPlaces < 0 || decimalPlaces > 8) {
    currencyCreateError.value = `${t('workspaces.adminStudio.decimalPlacesLabel')} (0–8)`
    return
  }

  const body: CreateCurrencyRequest = {
    code,
    name,
    symbol,
    decimal_places: decimalPlaces,
    rate_to_base: rateToBase,
    is_base: newCurrencyForm.value.is_base,
    is_active: newCurrencyForm.value.is_active,
  }

  creatingCurrency.value = true
  try {
    const { data: payload, error } = await api.POST('/api/v1/currencies', {
      body,
    })
    if (error || !payload) {
      currencyCreateError.value = error?.error.message ?? t('table.error')
      return
    }

    currencyCreatedMessage.value = t('workspaces.adminStudio.currencyCreated')
    resetNewCurrencyForm()
    showAddCurrencyForm.value = false
    await currenciesQuery.refetch()
  } catch (err) {
    currencyCreateError.value = err instanceof Error ? err.message : t('table.error')
  } finally {
    creatingCurrency.value = false
  }
}

// Currency inspection & update drawer + FX sync
const drawerOpen = ref(false)
const selectedCurrency = ref<Currency | null>(null)
const currencyEditRate = ref('')
const currencyEditActive = ref(true)
const currencyBusy = ref(false)
const syncFxBusy = ref(false)

function handleCurrencyRowClick(row: Currency): void {
  selectedCurrency.value = row
  currencyEditRate.value = row.rate_to_base
  currencyEditActive.value = row.is_active
  drawerOpen.value = true
}

async function handleSyncFx(): Promise<void> {
  syncFxBusy.value = true
  currencyCreateError.value = null
  try {
    const { data, error } = await api.POST('/api/v1/currencies/sync-fx', { body: {} })
    if (error || !data) {
      currencyCreateError.value = extractApiError(error, t('table.error')).message
      return
    }
    currencyCreatedMessage.value = `${t('adminStudio.currency.fxSynced')} (${data.data.source})`
    await currenciesQuery.refetch()
  } finally {
    syncFxBusy.value = false
  }
}

async function handleSaveCurrencyDrawer(): Promise<void> {
  if (!selectedCurrency.value) return
  currencyBusy.value = true
  try {
    const { data, error } = await api.PATCH('/api/v1/currencies/{id}', {
      params: { path: { id: selectedCurrency.value.id } },
      body: {
        rate_to_base: currencyEditRate.value.trim(),
        is_active: currencyEditActive.value,
      },
    })
    if (!error && data) {
      selectedCurrency.value = data.data
      await currenciesQuery.refetch()
    }
  } finally {
    currencyBusy.value = false
  }
}

async function handleSetBaseCurrency(currencyId: string): Promise<void> {
  currencyBusy.value = true
  try {
    const { data, error } = await api.POST('/api/v1/currencies/{id}/set-base', {
      params: { path: { id: currencyId } },
    })
    if (!error && data) {
      selectedCurrency.value = data.data
      await currenciesQuery.refetch()
    }
  } finally {
    currencyBusy.value = false
  }
}
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <div class="flex items-center gap-2.5">
          <h1 class="text-xl font-semibold tracking-tight text-[var(--jl-text)]">
            {{ t('workspaces.adminStudio.title') }}
          </h1>
          <UiBadge variant="gold">
            {{ t('workspaces.adminStudio.scaffoldBadge') }}
          </UiBadge>
        </div>
        <p class="mt-1 text-sm text-[var(--jl-text-muted)]">
          {{ t('workspaces.adminStudio.subtitle') }}
        </p>
      </div>

      <UiButton variant="default" size="sm" @click="provisionWizardOpen = true">
        <Building2 class="h-3.5 w-3.5" />
        {{ t('adminStudio.companyWizard.openButton') }}
      </UiButton>
    </div>

    <!-- Studio Navigation Tabs -->
    <div class="flex flex-wrap items-center gap-1.5 border-b border-[var(--jl-border)] pb-3">
      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium cursor-pointer"
        :class="
          activeStudioTab === 'brandingCurrency'
            ? 'border-[var(--jl-accent)] bg-[#B3202F]/10 text-[var(--jl-accent)]'
            : 'border-[var(--jl-border)] bg-[var(--jl-card)] text-[var(--jl-text-muted)]'
        "
        @click="activeStudioTab = 'brandingCurrency'"
      >
        <Coins class="h-3.5 w-3.5" />
        {{ t('adminStudio.tabs.brandingCurrency') }}
      </button>
      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium cursor-pointer"
        :class="
          activeStudioTab === 'customFields'
            ? 'border-[var(--jl-accent)] bg-[#B3202F]/10 text-[var(--jl-accent)]'
            : 'border-[var(--jl-border)] bg-[var(--jl-card)] text-[var(--jl-text-muted)]'
        "
        @click="activeStudioTab = 'customFields'"
      >
        <ListChecks class="h-3.5 w-3.5" />
        {{ t('adminStudio.tabs.customFields') }}
      </button>
      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium cursor-pointer"
        :class="
          activeStudioTab === 'approvalRules'
            ? 'border-[var(--jl-accent)] bg-[#B3202F]/10 text-[var(--jl-accent)]'
            : 'border-[var(--jl-border)] bg-[var(--jl-card)] text-[var(--jl-text-muted)]'
        "
        @click="activeStudioTab = 'approvalRules'"
      >
        <ShieldCheck class="h-3.5 w-3.5" />
        {{ t('adminStudio.tabs.approvalRules') }}
      </button>
      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium cursor-pointer"
        :class="
          activeStudioTab === 'numberingRoles'
            ? 'border-[var(--jl-accent)] bg-[#B3202F]/10 text-[var(--jl-accent)]'
            : 'border-[var(--jl-border)] bg-[var(--jl-card)] text-[var(--jl-text-muted)]'
        "
        @click="activeStudioTab = 'numberingRoles'"
      >
        <Hash class="h-3.5 w-3.5" />
        {{ t('adminStudio.tabs.numberingRoles') }}
      </button>
    </div>

    <template v-if="activeStudioTab === 'brandingCurrency'">
    <!-- Section 1: Company Profile & Branding -->
    <section class="jl-card rounded-lg">
      <div
        class="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--jl-border)] px-5 py-4"
      >
        <div class="flex items-start gap-2.5">
          <Building2 class="mt-0.5 h-4 w-4 shrink-0 text-[var(--jl-accent)]" />
          <div>
            <h2 class="text-sm font-semibold text-[var(--jl-text)]">
              {{ t('workspaces.adminStudio.companySectionTitle') }}
            </h2>
            <p class="text-xs text-[var(--jl-text-subtle)]">
              {{ t('workspaces.adminStudio.companySectionSubtitle') }}
            </p>
          </div>
        </div>

        <UiButton
          v-if="companyQuery.isError.value"
          variant="outline"
          size="sm"
          @click="companyQuery.refetch()"
        >
          <RefreshCw class="h-3.5 w-3.5" />
          {{ t('table.retry') }}
        </UiButton>
      </div>

      <form class="space-y-5 p-5" @submit.prevent="handleSaveCompany">
        <div
          v-if="companyQuery.isError.value"
          class="flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
        >
          <AlertCircle class="h-4 w-4 shrink-0" />
          <span>{{ t('workspaces.adminStudio.companyLoadError') }}</span>
        </div>

        <div
          v-if="companySaveError"
          class="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
        >
          <AlertCircle class="h-4 w-4 shrink-0" />
          <span>{{ companySaveError }}</span>
        </div>

        <div
          v-if="companySaved"
          class="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
        >
          <CheckCircle2 class="h-4 w-4 shrink-0" />
          <span>{{ t('workspaces.adminStudio.companySaved') }}</span>
        </div>

        <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div class="space-y-1.5">
            <label
              for="company-name"
              class="block text-xs font-medium text-[var(--jl-text-muted)]"
            >
              {{ t('workspaces.adminStudio.companyNameLabel') }}
            </label>
            <UiInput
              id="company-name"
              :model-value="companyForm.name"
              @update:model-value="
                (val) => {
                  companyForm.name = val
                  markCompanyDirty()
                }
              "
            />
          </div>

          <div class="space-y-1.5">
            <label
              for="company-legal-name"
              class="block text-xs font-medium text-[var(--jl-text-muted)]"
            >
              {{ t('workspaces.adminStudio.legalNameLabel') }}
            </label>
            <UiInput
              id="company-legal-name"
              :model-value="companyForm.legal_name"
              @update:model-value="
                (val) => {
                  companyForm.legal_name = val
                  markCompanyDirty()
                }
              "
            />
          </div>

          <div class="space-y-1.5">
            <label
              for="company-accent-color"
              class="block text-xs font-medium text-[var(--jl-text-muted)]"
            >
              {{ t('workspaces.adminStudio.accentColorLabel') }}
            </label>
            <div class="flex flex-wrap items-center gap-2">
              <span
                class="h-9 w-9 shrink-0 rounded-md border border-[var(--jl-border)]"
                :style="{ backgroundColor: previewAccentColor }"
                :aria-label="previewAccentColor"
              />
              <UiInput
                id="company-accent-color"
                :model-value="companyForm.accent_color"
                placeholder="#B3202F"
                class="w-32 font-mono uppercase tabular-nums"
                @update:model-value="
                  (val) => {
                    companyForm.accent_color = val
                    markCompanyDirty()
                  }
                "
              />
              <div class="flex items-center gap-1.5">
                <button
                  v-for="swatch in ACCENT_SWATCHES"
                  :key="swatch.hex"
                  type="button"
                  class="inline-flex h-9 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors cursor-pointer"
                  :class="
                    companyForm.accent_color.toUpperCase() === swatch.hex.toUpperCase()
                      ? 'border-[var(--jl-text)] bg-[var(--jl-surface-elevated)] text-[var(--jl-text)]'
                      : 'border-[var(--jl-border)] bg-[var(--jl-card)] text-[var(--jl-text-muted)] hover:bg-slate-50 dark:hover:bg-slate-800'
                  "
                  @click="selectAccentSwatch(swatch.hex)"
                >
                  <span
                    class="h-3 w-3 rounded-sm border border-[var(--jl-border)]"
                    :style="{ backgroundColor: swatch.hex }"
                  />
                  <span>{{ swatch.label }}</span>
                  <span class="font-mono text-[11px] tabular-nums text-[var(--jl-text-subtle)]">
                    {{ swatch.hex }}
                  </span>
                </button>
              </div>
            </div>
          </div>

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div class="space-y-1.5">
              <label
                for="company-fiscal-month"
                class="block text-xs font-medium text-[var(--jl-text-muted)]"
              >
                {{ t('workspaces.adminStudio.fiscalMonthLabel') }}
              </label>
              <UiInput
                id="company-fiscal-month"
                type="number"
                :model-value="companyForm.fiscal_year_start_month"
                class="font-mono tabular-nums"
                @update:model-value="
                  (val) => {
                    companyForm.fiscal_year_start_month = val
                    markCompanyDirty()
                  }
                "
              />
            </div>

            <div class="space-y-1.5">
              <label
                for="company-logo-url"
                class="block text-xs font-medium text-[var(--jl-text-muted)]"
              >
                {{ t('workspaces.adminStudio.logoUrlLabel') }}
              </label>
              <div class="flex items-center gap-2">
                <UiInput
                  id="company-logo-url"
                  type="url"
                  :model-value="companyForm.logo_url"
                  placeholder="https://example.com/logo.png"
                  @update:model-value="
                    (val) => {
                      companyForm.logo_url = val
                      markCompanyDirty()
                    }
                  "
                />
                <input
                  ref="logoInputRef"
                  type="file"
                  accept="image/*"
                  class="hidden"
                  @change="handleLogoFileChange"
                />
                <UiButton
                  type="button"
                  size="sm"
                  variant="outline"
                  :disabled="logoUploading"
                  @click="logoInputRef?.click()"
                >
                  <UploadCloud class="h-3.5 w-3.5" />
                  {{ logoUploading ? t('receipts.uploading') : t('adminStudio.branding.uploadLogo') }}
                </UiButton>
              </div>
            </div>
          </div>
        </div>

        <div class="flex items-center justify-end border-t border-[var(--jl-border)] pt-4">
          <UiButton type="submit" :disabled="companySaving">
            <Save class="h-3.5 w-3.5" />
            {{
              companySaving
                ? t('workspaces.adminStudio.savingCompany')
                : t('workspaces.adminStudio.saveCompany')
            }}
          </UiButton>
        </div>
      </form>
    </section>

    <!-- Section 2: Dynamic Currency Engine -->
    <section class="space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-start gap-2.5">
          <Coins class="mt-0.5 h-4 w-4 shrink-0 text-[var(--jl-gold)]" />
          <div>
            <h2 class="text-sm font-semibold text-[var(--jl-text)]">
              {{ t('workspaces.adminStudio.currencySectionTitle') }}
            </h2>
            <p class="text-xs text-[var(--jl-text-subtle)]">
              {{ t('workspaces.adminStudio.currencySectionSubtitle') }}
            </p>
          </div>
        </div>

        <div class="flex items-center gap-2">
          <UiButton
            variant="outline"
            size="sm"
            :disabled="syncFxBusy"
            @click="handleSyncFx"
          >
            <RefreshCw class="h-3.5 w-3.5" :class="syncFxBusy ? 'animate-spin' : ''" />
            {{ t('adminStudio.currency.syncFx') }}
          </UiButton>
          <UiButton
            variant="default"
            size="sm"
            @click="toggleAddCurrencyForm"
          >
            <Plus class="h-3.5 w-3.5" />
            {{ t('workspaces.adminStudio.addCurrencyButton') }}
          </UiButton>
        </div>
      </div>

      <div
        v-if="currencyCreatedMessage"
        class="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
      >
        <CheckCircle2 class="h-4 w-4 shrink-0" />
        <span>{{ currencyCreatedMessage }}</span>
      </div>

      <!-- Inline Add Currency Form -->
      <div
        v-if="showAddCurrencyForm"
        class="jl-card rounded-lg p-5"
      >
        <div class="mb-4 flex items-center justify-between border-b border-[var(--jl-border)] pb-3">
          <h3 class="text-sm font-semibold text-[var(--jl-text)]">
            {{ t('workspaces.adminStudio.addCurrencyTitle') }}
          </h3>
          <button
            type="button"
            class="inline-flex h-7 w-7 items-center justify-center rounded border border-[var(--jl-border)] text-[var(--jl-text-muted)] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            :aria-label="t('workspaces.adminStudio.cancel')"
            @click="cancelAddCurrency"
          >
            <X class="h-3.5 w-3.5" />
          </button>
        </div>

        <div
          v-if="currencyCreateError"
          class="mb-4 flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
        >
          <AlertCircle class="h-4 w-4 shrink-0" />
          <span>{{ currencyCreateError }}</span>
        </div>

        <form class="space-y-4" @submit.prevent="handleCreateCurrency">
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div class="space-y-1.5">
              <label
                for="new-currency-code"
                class="block text-xs font-medium text-[var(--jl-text-muted)]"
              >
                {{ t('workspaces.adminStudio.currencyCodeLabel') }}
              </label>
              <UiInput
                id="new-currency-code"
                v-model="newCurrencyForm.code"
                placeholder="THB"
                class="font-mono uppercase tabular-nums"
              />
            </div>

            <div class="space-y-1.5">
              <label
                for="new-currency-name"
                class="block text-xs font-medium text-[var(--jl-text-muted)]"
              >
                {{ t('workspaces.adminStudio.currencyNameLabel') }}
              </label>
              <UiInput
                id="new-currency-name"
                v-model="newCurrencyForm.name"
                placeholder="Thai Baht"
              />
            </div>

            <div class="space-y-1.5">
              <label
                for="new-currency-symbol"
                class="block text-xs font-medium text-[var(--jl-text-muted)]"
              >
                {{ t('workspaces.adminStudio.currencySymbolLabel') }}
              </label>
              <UiInput
                id="new-currency-symbol"
                v-model="newCurrencyForm.symbol"
                placeholder="฿"
                class="font-mono tabular-nums"
              />
            </div>

            <div class="space-y-1.5">
              <label
                for="new-currency-decimals"
                class="block text-xs font-medium text-[var(--jl-text-muted)]"
              >
                {{ t('workspaces.adminStudio.decimalPlacesLabel') }}
              </label>
              <UiInput
                id="new-currency-decimals"
                v-model="newCurrencyForm.decimal_places"
                type="number"
                class="font-mono tabular-nums"
              />
            </div>

            <div class="space-y-1.5">
              <label
                for="new-currency-rate"
                class="block text-xs font-medium text-[var(--jl-text-muted)]"
              >
                {{ t('workspaces.adminStudio.rateToBaseLabel') }}
              </label>
              <UiInput
                id="new-currency-rate"
                v-model="newCurrencyForm.rate_to_base"
                placeholder="34.500000"
                class="font-mono tabular-nums"
              />
            </div>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--jl-border)] pt-4">
            <div class="flex flex-wrap items-center gap-6">
              <label class="inline-flex items-center gap-2 text-xs font-medium text-[var(--jl-text)] cursor-pointer">
                <input
                  v-model="newCurrencyForm.is_base"
                  type="checkbox"
                  class="h-4 w-4 rounded border-[var(--jl-border)] accent-[var(--jl-accent)]"
                />
                <span>{{ t('workspaces.adminStudio.isBaseLabel') }}</span>
              </label>

              <label class="inline-flex items-center gap-2 text-xs font-medium text-[var(--jl-text)] cursor-pointer">
                <input
                  v-model="newCurrencyForm.is_active"
                  type="checkbox"
                  class="h-4 w-4 rounded border-[var(--jl-border)] accent-[var(--jl-accent)]"
                />
                <span>{{ t('workspaces.adminStudio.isActiveLabel') }}</span>
              </label>
            </div>

            <div class="flex items-center gap-2">
              <UiButton
                type="button"
                variant="outline"
                size="sm"
                @click="cancelAddCurrency"
              >
                {{ t('workspaces.adminStudio.cancel') }}
              </UiButton>
              <UiButton
                type="submit"
                size="sm"
                :disabled="creatingCurrency"
              >
                {{
                  creatingCurrency
                    ? t('workspaces.adminStudio.creatingCurrency')
                    : t('workspaces.adminStudio.createCurrency')
                }}
              </UiButton>
            </div>
          </div>
        </form>
      </div>

      <UiServerDataTable
        :columns="columns"
        :data="tableRows"
        :meta="tableMeta"
        :table-query="tableQuery"
        :is-loading="currenciesQuery.isLoading.value"
        :is-error="currenciesQuery.isError.value"
        @row-click="handleCurrencyRowClick"
        @retry="currenciesQuery.refetch()"
      />
    </section>

    <UiSlideOverDrawer
      :open="drawerOpen"
      :title="
        selectedCurrency
          ? `${selectedCurrency.code} — ${selectedCurrency.name}`
          : t('drawer.title')
      "
      :subtitle="selectedCurrency?.symbol"
      @update:open="drawerOpen = $event"
    >
      <template #metadata>
        <dl
          v-if="selectedCurrency"
          class="divide-y divide-[var(--jl-border)] rounded-md border border-[var(--jl-border)]"
        >
          <div class="flex items-center justify-between gap-4 px-4 py-2.5 text-xs">
            <dt class="text-[var(--jl-text-subtle)]">
              {{ t('workspaces.adminStudio.drawer.currencyId') }}
            </dt>
            <dd class="font-mono tabular-nums text-[var(--jl-text)]">
              {{ selectedCurrency.id }}
            </dd>
          </div>
          <div class="flex items-center justify-between gap-4 px-4 py-2.5 text-xs">
            <dt class="text-[var(--jl-text-subtle)]">
              {{ t('workspaces.adminStudio.drawer.companyId') }}
            </dt>
            <dd class="font-mono tabular-nums text-[var(--jl-text)]">
              {{ selectedCurrency.company_id }}
            </dd>
          </div>
          <div class="flex items-center justify-between gap-4 px-4 py-2.5 text-xs">
            <dt class="text-[var(--jl-text-subtle)]">
              {{ t('workspaces.adminStudio.columns.code') }}
            </dt>
            <dd class="font-mono font-semibold tabular-nums text-[var(--jl-text)]">
              {{ selectedCurrency.code }}
            </dd>
          </div>
          <div class="flex items-center justify-between gap-4 px-4 py-2.5 text-xs">
            <dt class="text-[var(--jl-text-subtle)]">
              {{ t('workspaces.adminStudio.columns.name') }}
            </dt>
            <dd class="font-medium text-[var(--jl-text)]">
              {{ selectedCurrency.name }}
            </dd>
          </div>
          <div class="flex items-center justify-between gap-4 px-4 py-2.5 text-xs">
            <dt class="text-[var(--jl-text-subtle)]">
              {{ t('workspaces.adminStudio.columns.symbol') }}
            </dt>
            <dd class="font-mono tabular-nums text-[var(--jl-text)]">
              {{ selectedCurrency.symbol }}
            </dd>
          </div>
          <div class="flex items-center justify-between gap-4 px-4 py-2.5 text-xs">
            <dt class="text-[var(--jl-text-subtle)]">
              {{ t('workspaces.adminStudio.drawer.decimalPlaces') }}
            </dt>
            <dd class="font-mono tabular-nums text-[var(--jl-text)]">
              {{ selectedCurrency.decimal_places }}
            </dd>
          </div>
          <div class="flex items-center justify-between gap-4 px-4 py-2.5 text-xs">
            <dt class="text-[var(--jl-text-subtle)]">
              {{ t('workspaces.adminStudio.drawer.rateToBase') }}
            </dt>
            <dd class="font-mono tabular-nums text-[var(--jl-text)]">
              {{ selectedCurrency.rate_to_base }}
            </dd>
          </div>
          <div class="flex items-center justify-between gap-4 px-4 py-2.5 text-xs">
            <dt class="text-[var(--jl-text-subtle)]">
              {{ t('workspaces.adminStudio.isBaseLabel') }}
            </dt>
            <dd>
              <UiBadge :variant="selectedCurrency.is_base ? 'gold' : 'default'">
                {{
                  selectedCurrency.is_base
                    ? t('workspaces.adminStudio.yes')
                    : t('workspaces.adminStudio.no')
                }}
              </UiBadge>
            </dd>
          </div>
          <div class="flex items-center justify-between gap-4 px-4 py-2.5 text-xs">
            <dt class="text-[var(--jl-text-subtle)]">
              {{ t('workspaces.adminStudio.isActiveLabel') }}
            </dt>
            <dd>
              <UiBadge :variant="selectedCurrency.is_active ? 'success' : 'default'">
                {{
                  selectedCurrency.is_active
                    ? t('workspaces.adminStudio.yes')
                    : t('workspaces.adminStudio.no')
                }}
              </UiBadge>
            </dd>
          </div>
          <div class="flex items-center justify-between gap-4 px-4 py-2.5 text-xs">
            <dt class="text-[var(--jl-text-subtle)]">
              {{ t('workspaces.adminStudio.drawer.createdAt') }}
            </dt>
            <dd class="font-mono tabular-nums text-[var(--jl-text)]">
              {{ selectedCurrency.created_at }}
            </dd>
          </div>
          <div class="flex items-center justify-between gap-4 px-4 py-2.5 text-xs">
            <dt class="text-[var(--jl-text-subtle)]">
              {{ t('workspaces.adminStudio.drawer.updatedAt') }}
            </dt>
            <dd class="font-mono tabular-nums text-[var(--jl-text)]">
              {{ selectedCurrency.updated_at }}
            </dd>
          </div>
        </dl>

        <div v-if="selectedCurrency" class="space-y-3 rounded-md border border-[var(--jl-border)] p-4">
          <div class="space-y-1">
            <label class="block text-xs font-medium text-[var(--jl-text-muted)]">
              {{ t('workspaces.adminStudio.rateToBaseLabel') }}
            </label>
            <UiInput v-model="currencyEditRate" class="font-mono tabular-nums" :disabled="selectedCurrency.is_base" />
          </div>
          <label class="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
            <input v-model="currencyEditActive" type="checkbox" class="h-4 w-4 accent-[var(--jl-accent)]" :disabled="selectedCurrency.is_base" />
            <span>{{ t('workspaces.adminStudio.isActiveLabel') }}</span>
          </label>
          <div class="flex flex-wrap gap-2">
            <UiButton size="sm" variant="default" :disabled="currencyBusy" @click="handleSaveCurrencyDrawer">
              {{ t('it.actions.saveRecord') }}
            </UiButton>
            <UiButton
              v-if="!selectedCurrency.is_base"
              size="sm"
              variant="outline"
              :disabled="currencyBusy"
              @click="handleSetBaseCurrency(selectedCurrency.id)"
            >
              {{ t('adminStudio.currency.setBase') }}
            </UiButton>
          </div>
        </div>
      </template>
    </UiSlideOverDrawer>
    </template>

    <AdminCustomFieldsStudio v-else-if="activeStudioTab === 'customFields'" />
    <AdminApprovalRulesStudio v-else-if="activeStudioTab === 'approvalRules'" />
    <AdminNumberingAndRolesStudio v-else />

    <AdminProvisionCompanyDrawer
      :open="provisionWizardOpen"
      @update:open="provisionWizardOpen = $event"
    />
  </div>
</template>
