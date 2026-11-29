<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  ArrowLeftRight,
  Bell,
  Building2,
  CalendarDays,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Command,
  CreditCard,
  FileSpreadsheet,
  FolderKanban,
  Languages,
  LayoutDashboard,
  LogOut,
  MonitorCog,
  PieChart,
  Receipt,
  Settings2,
  ShieldCheck,
  UploadCloud,
  Users,
} from 'lucide-vue-next'
import {
  useAppStore,
  type CurrencyDisplayMode,
  type DepartmentFilter,
  type UserRole,
} from '~/stores/app'
import { useLocaleSwitcher } from '~/composables/useLocaleShortcut'
import { dispatchShortcutEvent } from '~/composables/useShortcuts'
import {
  DEV_ROLE_PRESETS,
  postDevLogin,
  useApiClient,
  type InAppNotification,
} from '~/composables/useApiClient'

const isDev = import.meta.dev
const route = useRoute()
const router = useRouter()
const appStore = useAppStore()
const api = useApiClient()
const { t } = useI18n()
const { locale, toggleLocale } = useLocaleSwitcher()

const notificationsOpen = ref(false)
const alerts = ref<InAppNotification[]>([])
const unreadAlertsCount = ref(0)
const roleSwitching = ref(false)

const devRoleSelectOptions = computed(() =>
  DEV_ROLE_PRESETS.map((preset) => ({
    value: preset.role,
    label: t(`auth.roles.${preset.role}.label`),
  })),
)

async function handleDevRoleSwitch(nextRole: string): Promise<void> {
  const preset = DEV_ROLE_PRESETS.find((item) => item.role === (nextRole as UserRole))
  if (!preset || roleSwitching.value) return
  roleSwitching.value = true
  try {
    const { data } = await postDevLogin({
      email: preset.email,
      role: preset.role,
    })
    if (data) {
      appStore.applyAuthSession(data)
      void loadAlerts()
    }
  } finally {
    roleSwitching.value = false
  }
}

async function loadAlerts(): Promise<void> {
  try {
    const { data } = await api.GET('/api/v1/it/alerts', {
      params: { query: { pageSize: 10, tab: 'UNREAD' } },
    })
    if (data) {
      alerts.value = data.data
      unreadAlertsCount.value = data.meta.tabCounts?.UNREAD ?? data.meta.total
    }
  } catch {
    // Ignore when unauthenticated
  }
}

async function markAlertRead(alert: InAppNotification): Promise<void> {
  try {
    await api.POST('/api/v1/it/alerts/{id}/read', {
      params: { path: { id: alert.id } },
    })
    await loadAlerts()
    notificationsOpen.value = false
    if (alert.deep_link) {
      await router.push(alert.deep_link)
    } else {
      await router.push('/it?view=alerts')
    }
  } catch {
    notificationsOpen.value = false
  }
}

const workspaceLinks = computed(() => [
  { to: '/budget', label: t('nav.budget'), icon: PieChart },
  { to: '/expenses', label: t('nav.expenses'), icon: Receipt },
  { to: '/payments', label: t('nav.payments'), icon: CreditCard },
  { to: '/reconciliation', label: t('nav.reconciliation'), icon: ArrowLeftRight },
  { to: '/forecast', label: t('nav.forecast'), icon: CalendarRange },
  { to: '/imports', label: t('nav.imports'), icon: UploadCloud },
  { to: '/hr', label: t('nav.hr'), icon: Users },
  { to: '/it', label: t('nav.it'), icon: MonitorCog },
  { to: '/plan', label: t('nav.plan'), icon: FileSpreadsheet },
  { to: '/projects', label: t('nav.projects'), icon: FolderKanban },
  { to: '/schedule', label: t('nav.schedule'), icon: CalendarDays },
])

const utilityLinks = computed(() => [
  { to: '/admin-studio', label: t('nav.adminStudio'), icon: Settings2 },
  { to: '/security-backups', label: t('nav.securityBackups'), icon: ShieldCheck },
])

const departmentOptions = computed<Array<{ id: DepartmentFilter; label: string }>>(
  () => {
    const base: Array<{ id: DepartmentFilter; label: string }> = [
      { id: 'all', label: t('departments.all') },
    ]
    if (appStore.departments.length > 0) {
      for (const dept of appStore.departments) {
        if (dept.status === 'ACTIVE') {
          base.push({ id: dept.code, label: `${dept.name} (${dept.code})` })
        }
      }
      return base
    }
    return [
      ...base,
      { id: 'FIN', label: t('departments.finance') },
      { id: 'HR', label: t('departments.hr') },
      { id: 'IT', label: t('departments.it') },
      { id: 'OPS', label: t('departments.operations') },
    ]
  },
)

const currencyModes = computed<Array<{ id: CurrencyDisplayMode; label: string }>>(
  () => {
    const items: Array<{ id: CurrencyDisplayMode; label: string }> =
      appStore.activeCurrencies.map((c) => ({
        id: c.code,
        label: c.is_base ? `${c.code} (${t('header.baseSuffix')})` : c.code,
      }))
    items.push({ id: 'ORIGINAL', label: t('header.currencyOriginal') })
    return items
  },
)

const currentBreadcrumb = computed(() => {
  const path = route.path
  if (path === '/') return t('nav.overview')
  const match = [...workspaceLinks.value, ...utilityLinks.value].find(
    (item) => item.to === path,
  )
  return match?.label ?? path.replace('/', '')
})

const departmentSelectOptions = computed(() =>
  departmentOptions.value.map((d) => ({ value: d.id, label: d.label })),
)

const companySelectOptions = computed(() =>
  appStore.companies.map((c) => ({ value: c.id, label: c.name })),
)

const currencySelectOptions = computed(() =>
  currencyModes.value.map((m) => ({ value: m.id, label: m.label })),
)

const DEPT_SYNCED_ROUTES = new Set(['/', '/budget', '/expenses', '/payments', '/hr', '/it', '/plan', '/projects', '/schedule'])

function handleDepartmentChange(nextDept: string): void {
  appStore.setDepartment(nextDept)
  if (DEPT_SYNCED_ROUTES.has(route.path)) {
    void router.replace({
      query: {
        ...route.query,
        dept: nextDept,
        page: '1',
      },
    })
  }
}

async function handleSignOut(): Promise<void> {
  try {
    await api.POST('/api/v1/auth/logout')
  } finally {
    appStore.setUser(null)
    await router.push('/login')
  }
}

function handleGlobalKeydown(event: KeyboardEvent): void {
  dispatchShortcutEvent(
    event,
    {
      onCommandPalette: () => appStore.setCommandPaletteOpen(!appStore.commandPaletteOpen),
      onToggleLocale: () => {
        void toggleLocale()
      },
      onNewRequest: () => {
        void router.push({ path: '/expenses', query: { new: '1' } })
      },
    },
    { modalOrPaletteOpen: appStore.commandPaletteOpen },
  )
}

onMounted(() => {
  window.addEventListener('keydown', handleGlobalKeydown)
  void appStore.hydrateSession()

  void api.GET('/api/v1/currencies', {
    params: { query: { pageSize: 50, tab: 'ACTIVE' } },
  }).then(({ data }) => {
    if (data?.data && data.data.length > 0) {
      appStore.setCurrencies(data.data)
      const hasMatch = data.data.some((c) => c.code === appStore.activeCurrency)
      if (!hasMatch && appStore.activeCurrency !== 'ORIGINAL') {
        appStore.setCurrency(appStore.baseCurrencyCode)
      }
    }
  }).catch(() => {})

  void api.GET('/api/v1/departments', {
    params: { query: { pageSize: 50, tab: 'ACTIVE' } },
  }).then(({ data }) => {
    if (data?.data) {
      appStore.setDepartments(data.data)
    }
  }).catch(() => {})

  void loadAlerts()
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleGlobalKeydown)
})
</script>

<template>
  <div class="flex min-h-screen bg-[var(--jl-surface)] text-[var(--jl-text)]">
    <aside
      class="sticky top-0 hidden md:flex h-screen shrink-0 flex-col border-r border-[var(--jl-border)] bg-[var(--jl-card)] transition-all duration-150"
      :class="appStore.sidebarCollapsed ? 'w-16' : 'w-64'"
    >
      <div
        class="flex items-center justify-between gap-2 border-b border-[var(--jl-border)] px-3 py-3"
      >
        <div v-if="!appStore.sidebarCollapsed" class="min-w-0 flex-1">
          <div class="flex items-center gap-2">
            <img
              v-if="appStore.activeCompany.logoUrl"
              :src="appStore.activeCompany.logoUrl"
              :alt="appStore.activeCompany.name"
              class="h-7 w-7 shrink-0 rounded-md border border-[var(--jl-border)] object-cover bg-white"
            />
            <span
              v-else
              class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[var(--jl-accent)] text-xs font-bold text-white"
            >
              JL
            </span>
            <div class="min-w-0">
              <div class="truncate text-sm font-semibold leading-tight">
                {{ appStore.activeCompany.name }}
              </div>
              <div class="truncate text-[10px] text-[var(--jl-text-subtle)]">
                {{ appStore.activeCompany.legalName }}
              </div>
            </div>
          </div>

          <UiSelect
            :aria-label="t('app.companySwitcher')"
            :model-value="appStore.activeCompanyId"
            :options="companySelectOptions"
            size="sm"
            class="mt-2.5"
            @update:model-value="appStore.setCompany($event)"
          />
        </div>

        <button
          type="button"
          class="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[var(--jl-border)] text-[var(--jl-text-muted)] hover:bg-[var(--jl-surface-elevated)] hover:text-[var(--jl-text)] cursor-pointer"
          :title="
            appStore.sidebarCollapsed
              ? t('nav.expandSidebar')
              : t('nav.collapseSidebar')
          "
          :aria-label="
            appStore.sidebarCollapsed
              ? t('nav.expandSidebar')
              : t('nav.collapseSidebar')
          "
          @click="appStore.toggleSidebar()"
        >
          <ChevronRight v-if="appStore.sidebarCollapsed" class="h-4 w-4" />
          <ChevronLeft v-else class="h-4 w-4" />
        </button>
      </div>

      <div class="flex-1 overflow-y-auto px-2.5 py-3 space-y-5">
        <div v-if="!appStore.sidebarCollapsed">
          <button
            type="button"
            class="flex h-8 w-full items-center justify-between rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] px-2.5 text-xs text-[var(--jl-text-muted)] hover:border-[var(--jl-border-strong)] cursor-pointer"
            @click="appStore.setCommandPaletteOpen(true)"
          >
            <span class="flex items-center gap-1.5">
              <Command class="h-3.5 w-3.5" />
              {{ t('nav.commandTrigger') }}
            </span>
            <kbd class="font-mono text-[10px] text-[var(--jl-text-subtle)]">
              Ctrl+K
            </kbd>
          </button>
        </div>

        <div v-if="!appStore.sidebarCollapsed" class="space-y-1.5">
          <label
            class="block px-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--jl-text-subtle)]"
          >
            {{ t('nav.departments') }}
          </label>
          <UiSelect
            :model-value="appStore.activeDepartment"
            :options="departmentSelectOptions"
            size="sm"
            @update:model-value="handleDepartmentChange"
          />
        </div>

        <nav class="space-y-1">
          <NuxtLink
            to="/"
            class="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors"
            :class="
              route.path === '/'
                ? 'bg-[var(--jl-accent-soft)] text-[var(--jl-accent)]'
                : 'text-[var(--jl-text-muted)] hover:bg-[var(--jl-surface-elevated)] hover:text-[var(--jl-text)]'
            "
          >
            <LayoutDashboard class="h-4 w-4 shrink-0" />
            <span v-if="!appStore.sidebarCollapsed" class="truncate">
              {{ t('nav.overview') }}
            </span>
          </NuxtLink>

          <div
            v-if="!appStore.sidebarCollapsed"
            class="px-2.5 pt-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--jl-text-subtle)]"
          >
            {{ t('nav.coreWorkspaces') }}
          </div>

          <NuxtLink
            v-for="item in workspaceLinks"
            :key="item.to"
            :to="item.to"
            class="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors"
            :class="
              route.path === item.to
                ? 'bg-[var(--jl-accent-soft)] text-[var(--jl-accent)]'
                : 'text-[var(--jl-text-muted)] hover:bg-[var(--jl-surface-elevated)] hover:text-[var(--jl-text)]'
            "
          >
            <component :is="item.icon" class="h-4 w-4 shrink-0" />
            <span v-if="!appStore.sidebarCollapsed" class="truncate">
              {{ item.label }}
            </span>
          </NuxtLink>
        </nav>

        <div v-if="appStore.canAccessUtilities" class="space-y-1">
          <div
            v-if="!appStore.sidebarCollapsed"
            class="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--jl-text-subtle)]"
          >
            {{ t('nav.utilities') }}
          </div>

          <NuxtLink
            v-for="item in utilityLinks"
            :key="item.to"
            :to="item.to"
            class="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors"
            :class="
              route.path === item.to
                ? 'bg-[var(--jl-accent-soft)] text-[var(--jl-accent)]'
                : 'text-[var(--jl-text-muted)] hover:bg-[var(--jl-surface-elevated)] hover:text-[var(--jl-text)]'
            "
          >
            <component :is="item.icon" class="h-4 w-4 shrink-0" />
            <span v-if="!appStore.sidebarCollapsed" class="truncate">
              {{ item.label }}
            </span>
          </NuxtLink>
        </div>
      </div>

      <div class="border-t border-[var(--jl-border)] p-2.5">
        <div
          v-if="!appStore.sidebarCollapsed"
          class="flex items-center justify-between text-[11px] text-[var(--jl-text-subtle)]"
        >
          <span class="flex items-center gap-1.5">
            <Building2 class="h-3.5 w-3.5 text-[var(--jl-accent)]" />
            {{ appStore.baseCurrencyCode }}
          </span>
          <span class="font-mono">M4</span>
        </div>
      </div>
    </aside>

    <div class="flex min-w-0 flex-1 flex-col">
      <header
        class="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-[var(--jl-border)] bg-[var(--jl-card)] px-4 md:px-6"
      >
        <div class="flex min-w-0 items-center gap-2 text-sm">
          <span class="font-semibold text-[var(--jl-text)] truncate">
            {{ appStore.activeCompany.name }}
          </span>
          <span class="text-[var(--jl-text-subtle)]">/</span>
          <span class="truncate text-[var(--jl-text-muted)]">
            {{ currentBreadcrumb }}
          </span>
        </div>

        <div class="flex items-center gap-2">
          <div
            class="hidden md:flex items-center rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-0.5 text-xs"
            role="group"
            :aria-label="t('header.currency')"
          >
            <button
              v-for="mode in currencyModes"
              :key="mode.id"
              type="button"
              class="rounded-md px-2 py-1 font-medium transition-colors cursor-pointer"
              :class="
                appStore.activeCurrency === mode.id
                  ? 'bg-[var(--jl-card)] text-[var(--jl-text)] border border-[var(--jl-border)]'
                  : 'text-[var(--jl-text-subtle)] hover:text-[var(--jl-text)] border border-transparent'
              "
              @click="appStore.setCurrency(mode.id)"
            >
              {{ mode.label }}
            </button>
          </div>

          <UiSelect
            :aria-label="t('header.currency')"
            :model-value="appStore.activeCurrency"
            :options="currencySelectOptions"
            size="sm"
            class="md:hidden w-28"
            @update:model-value="appStore.setCurrency($event)"
          />

          <UiSelect
            v-if="isDev"
            :aria-label="t('header.quickRoleSwitcher')"
            :model-value="appStore.user?.role"
            :placeholder="t('header.quickRoleSwitcher')"
            :options="devRoleSelectOptions"
            :disabled="roleSwitching"
            size="sm"
            class="w-36 border-dashed"
            @update:model-value="handleDevRoleSwitch"
          />

          <UiButton
            variant="outline"
            size="sm"
            :title="t('header.languageToggle')"
            @click="toggleLocale()"
          >
            <Languages class="h-3.5 w-3.5" />
            <span class="font-semibold uppercase">{{ locale }}</span>
          </UiButton>

          <div class="relative">
            <UiButton
              variant="outline"
              size="icon"
              :title="t('header.notifications')"
              :aria-label="t('header.notifications')"
              @click="notificationsOpen = !notificationsOpen"
            >
              <Bell class="h-4 w-4" />
              <span
                v-if="unreadAlertsCount > 0"
                class="absolute -right-1 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--jl-accent)] px-1 text-[10px] font-bold text-white tabular-nums"
              >
                {{ unreadAlertsCount }}
              </span>
            </UiButton>
            <div
              v-if="notificationsOpen"
              class="absolute right-0 mt-2 w-80 rounded-lg border border-[var(--jl-border)] bg-[var(--jl-card)] p-2 text-xs text-[var(--jl-text-muted)] shadow-lg"
            >
              <div class="flex items-center justify-between border-b border-[var(--jl-border)] px-2 py-1.5">
                <span class="font-semibold text-[var(--jl-text)]">{{ t('header.notifications') }}</span>
                <NuxtLink
                  to="/it?view=alerts"
                  class="text-[11px] font-medium text-[var(--jl-accent)] underline"
                  @click="notificationsOpen = false"
                >
                  {{ t('it.alerts.viewAll') }}
                </NuxtLink>
              </div>
              <UiEmptyState
                v-if="alerts.length === 0"
                compact
                :title="t('header.noNotifications')"
                class="mt-2"
              />
              <div v-else class="max-h-72 divide-y divide-[var(--jl-border)] overflow-y-auto">
                <button
                  v-for="alert in alerts"
                  :key="alert.id"
                  type="button"
                  class="flex w-full flex-col gap-0.5 rounded-md px-2 py-2 text-left hover:bg-[var(--jl-surface-muted)] cursor-pointer"
                  @click="markAlertRead(alert)"
                >
                  <div class="flex items-center justify-between gap-2">
                    <span class="font-medium text-[var(--jl-text)] truncate">{{ alert.title }}</span>
                    <UiBadge :variant="alert.severity === 'CRITICAL' ? 'crimson' : 'accent'">
                      {{ alert.severity }}
                    </UiBadge>
                  </div>
                  <p class="text-[11px] text-[var(--jl-text-subtle)] line-clamp-2">
                    {{ alert.message }}
                  </p>
                </button>
              </div>
            </div>
          </div>

          <div
            v-if="appStore.user"
            class="hidden sm:flex items-center gap-2 border-l border-[var(--jl-border)] pl-3"
          >
            <UiBadge :variant="appStore.user.twoFactorEnabled ? 'outline' : 'accent'">
              <ShieldCheck class="h-3 w-3" />
              {{
                appStore.user.twoFactorEnabled
                  ? t('header.twoFactorActive')
                  : t('header.twoFactorPending')
              }}
            </UiBadge>
            <span class="text-xs font-medium text-[var(--jl-text)]">
              {{ appStore.user.name }}
            </span>
            <UiButton
              variant="ghost"
              size="icon"
              :title="t('header.signOut')"
              :aria-label="t('header.signOut')"
              @click="handleSignOut"
            >
              <LogOut class="h-4 w-4" />
            </UiButton>
          </div>
          <NuxtLink v-else to="/login">
            <UiButton size="sm">{{ t('header.signIn') }}</UiButton>
          </NuxtLink>
        </div>
      </header>

      <nav
        class="flex md:hidden items-center gap-1 overflow-x-auto border-b border-[var(--jl-border)] bg-[var(--jl-card)] px-3 py-1.5 text-xs"
      >
        <NuxtLink
          to="/"
          class="shrink-0 rounded-md px-2.5 py-1 font-medium"
          :class="route.path === '/' ? 'bg-[var(--jl-accent-soft)] text-[var(--jl-accent)]' : 'text-[var(--jl-text-muted)]'"
        >
          {{ t('nav.overview') }}
        </NuxtLink>
        <NuxtLink
          v-for="item in workspaceLinks"
          :key="item.to"
          :to="item.to"
          class="shrink-0 rounded-md px-2.5 py-1 font-medium"
          :class="route.path === item.to ? 'bg-[var(--jl-accent-soft)] text-[var(--jl-accent)]' : 'text-[var(--jl-text-muted)]'"
        >
          {{ item.label }}
        </NuxtLink>
      </nav>

      <main class="flex-1 p-4 md:p-6">
        <slot />
      </main>
    </div>

    <CommandPalette
      :open="appStore.commandPaletteOpen"
      @update:open="appStore.setCommandPaletteOpen($event)"
    />
  </div>
</template>
