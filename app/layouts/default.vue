<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  Bell,
  Building2,
  CalendarDays,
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
  Moon,
  PieChart,
  Receipt,
  Settings2,
  ShieldCheck,
  Sun,
  Users,
} from 'lucide-vue-next'
import {
  useAppStore,
  type CurrencyDisplayMode,
  type DepartmentFilter,
} from '~/stores/app'
import { useLocaleSwitcher } from '~/composables/useLocaleShortcut'
import { useApiClient, type InAppNotification } from '~/composables/useApiClient'

const route = useRoute()
const router = useRouter()
const appStore = useAppStore()
const api = useApiClient()
const { t } = useI18n()
const { locale, toggleLocale } = useLocaleSwitcher()

const notificationsOpen = ref(false)
const alerts = ref<InAppNotification[]>([])
const unreadAlertsCount = ref(0)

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

const DEPT_SYNCED_ROUTES = new Set(['/', '/budget', '/expenses', '/payments', '/hr', '/it', '/plan', '/projects', '/schedule'])

function handleDepartmentChange(event: Event): void {
  const target = event.target as HTMLSelectElement
  const nextDept = target.value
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

function handleCompanyChange(event: Event): void {
  const target = event.target as HTMLSelectElement
  appStore.setCompany(target.value)
}

function handleCurrencySelectChange(event: Event): void {
  const target = event.target as HTMLSelectElement
  appStore.setCurrency(target.value)
}

async function handleSignOut(): Promise<void> {
  try {
    await api.POST('/api/v1/auth/logout')
  } finally {
    appStore.setUser(null)
    await router.push('/login')
  }
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true
  return target.isContentEditable
}

function handleGlobalKeydown(event: KeyboardEvent): void {
  if ((event.metaKey || event.ctrlKey) && (event.key === 'k' || event.key === 'K')) {
    event.preventDefault()
    appStore.setCommandPaletteOpen(!appStore.commandPaletteOpen)
    return
  }
  if (event.altKey && (event.key === 'l' || event.key === 'L')) {
    event.preventDefault()
    void toggleLocale()
    return
  }
  if (
    !event.metaKey &&
    !event.ctrlKey &&
    !event.altKey &&
    (event.key === 'n' || event.key === 'N') &&
    !isEditableTarget(event.target)
  ) {
    event.preventDefault()
    void router.push({ path: '/expenses', query: { new: '1' } })
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleGlobalKeydown)
  void api.GET('/api/v1/auth/session').then(({ data }) => {
    if (data) {
      appStore.setCompanyProfile({
        id: data.company.id,
        name: data.company.name,
        legalName: data.company.legal_name,
        accentColor: data.company.accent_color,
        baseCurrency: appStore.baseCurrencyCode,
        logoUrl: data.company.logo_url,
      })
      appStore.setUser({
        id: data.user.id,
        email: data.user.email,
        name: data.user.name,
        role: data.membership.role,
        twoFactorEnabled: data.user.totp_enabled,
        preferredLocale: data.user.preferred_locale,
      })
    }
  }).catch(() => {})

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

          <select
            :aria-label="t('app.companySwitcher')"
            :value="appStore.activeCompanyId"
            class="mt-2.5 h-8 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] px-2 text-xs font-medium text-[var(--jl-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--jl-ring)]"
            @change="handleCompanyChange"
          >
            <option
              v-for="company in appStore.companies"
              :key="company.id"
              :value="company.id"
            >
              {{ company.name }}
            </option>
          </select>
        </div>

        <button
          type="button"
          class="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[var(--jl-border)] text-[var(--jl-text-muted)] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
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
          <select
            :value="appStore.activeDepartment"
            class="h-8 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-2 text-xs text-[var(--jl-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--jl-ring)]"
            @change="handleDepartmentChange"
          >
            <option
              v-for="dept in departmentOptions"
              :key="dept.id"
              :value="dept.id"
            >
              {{ dept.label }}
            </option>
          </select>
        </div>

        <nav class="space-y-1">
          <NuxtLink
            to="/"
            class="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors"
            :class="
              route.path === '/'
                ? 'bg-[#B3202F]/10 text-[#B3202F] dark:bg-[#B3202F]/20 dark:text-red-300'
                : 'text-[var(--jl-text-muted)] hover:bg-slate-100 hover:text-[var(--jl-text)] dark:hover:bg-slate-800'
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
                ? 'bg-[#B3202F]/10 text-[#B3202F] dark:bg-[#B3202F]/20 dark:text-red-300'
                : 'text-[var(--jl-text-muted)] hover:bg-slate-100 hover:text-[var(--jl-text)] dark:hover:bg-slate-800'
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
                ? 'bg-[#B3202F]/10 text-[#B3202F] dark:bg-[#B3202F]/20 dark:text-red-300'
                : 'text-[var(--jl-text-muted)] hover:bg-slate-100 hover:text-[var(--jl-text)] dark:hover:bg-slate-800'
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
            <Building2 class="h-3.5 w-3.5 text-[var(--jl-gold)]" />
            {{ appStore.baseCurrencyCode }}
          </span>
          <span class="font-mono">M3</span>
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
              class="rounded px-2 py-1 font-medium transition-colors cursor-pointer"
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

          <select
            :aria-label="t('header.currency')"
            :value="appStore.activeCurrency"
            class="md:hidden h-8 rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] px-2 text-xs font-medium text-[var(--jl-text)]"
            @change="handleCurrencySelectChange"
          >
            <option
              v-for="mode in currencyModes"
              :key="mode.id"
              :value="mode.id"
            >
              {{ mode.label }}
            </option>
          </select>

          <UiButton
            variant="outline"
            size="sm"
            :title="t('header.languageToggle')"
            @click="toggleLocale()"
          >
            <Languages class="h-3.5 w-3.5" />
            <span class="font-semibold uppercase">{{ locale }}</span>
          </UiButton>

          <UiButton
            variant="outline"
            size="icon"
            :title="t('header.themeToggle')"
            :aria-label="t('header.themeToggle')"
            @click="appStore.toggleTheme()"
          >
            <Sun v-if="appStore.theme === 'dark'" class="h-4 w-4" />
            <Moon v-else class="h-4 w-4" />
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
              class="absolute right-0 mt-2 w-80 rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] p-2 text-xs text-[var(--jl-text-muted)] shadow-sm"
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
              <div v-if="alerts.length === 0" class="px-2 py-4 text-center">
                {{ t('header.noNotifications') }}
              </div>
              <div v-else class="max-h-72 divide-y divide-[var(--jl-border)] overflow-y-auto">
                <button
                  v-for="alert in alerts"
                  :key="alert.id"
                  type="button"
                  class="flex w-full flex-col gap-0.5 px-2 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer"
                  @click="markAlertRead(alert)"
                >
                  <div class="flex items-center justify-between gap-2">
                    <span class="font-medium text-[var(--jl-text)] truncate">{{ alert.title }}</span>
                    <UiBadge :variant="alert.severity === 'CRITICAL' ? 'destructive' : 'warning'">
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
            <UiBadge :variant="appStore.user.twoFactorEnabled ? 'success' : 'warning'">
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
          class="shrink-0 rounded px-2.5 py-1 font-medium"
          :class="route.path === '/' ? 'bg-[#B3202F]/10 text-[#B3202F]' : 'text-[var(--jl-text-muted)]'"
        >
          {{ t('nav.overview') }}
        </NuxtLink>
        <NuxtLink
          v-for="item in workspaceLinks"
          :key="item.to"
          :to="item.to"
          class="shrink-0 rounded px-2.5 py-1 font-medium"
          :class="route.path === item.to ? 'bg-[#B3202F]/10 text-[#B3202F]' : 'text-[var(--jl-text-muted)]'"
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
