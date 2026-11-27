<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
} from 'reka-ui'
import {
  Building2,
  CalendarDays,
  CreditCard,
  FileSpreadsheet,
  FolderKanban,
  Languages,
  LayoutDashboard,
  MonitorCog,
  Moon,
  PieChart,
  Plus,
  Receipt,
  Search,
  Settings2,
  ShieldCheck,
  Users,
} from 'lucide-vue-next'
import { useAppStore, type DepartmentFilter } from '~/stores/app'
import { useLocaleSwitcher } from '~/composables/useLocaleShortcut'

interface CommandItem {
  id: string
  group: 'navigation' | 'departments' | 'actions'
  label: string
  hint?: string
  icon: unknown
  run: () => void | Promise<unknown>
}

const props = defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  'preview-pdf': []
}>()

const { t } = useI18n()
const router = useRouter()
const appStore = useAppStore()
const { toggleLocale } = useLocaleSwitcher()

const query = ref('')

function closeAndRun(fn: () => void | Promise<unknown>): void {
  emit('update:open', false)
  query.value = ''
  void fn()
}

function selectDept(dept: DepartmentFilter): void {
  appStore.setDepartment(dept)
  void router.push({ path: '/', query: { dept, page: '1' } })
}

const allItems = computed<CommandItem[]>(() => {
  const items: CommandItem[] = [
    {
      id: 'nav-overview',
      group: 'navigation',
      label: t('nav.overview'),
      hint: '/',
      icon: LayoutDashboard,
      run: () => router.push('/'),
    },
    {
      id: 'nav-budget',
      group: 'navigation',
      label: t('nav.budget'),
      hint: '/budget',
      icon: PieChart,
      run: () => router.push('/budget'),
    },
    {
      id: 'nav-expenses',
      group: 'navigation',
      label: t('nav.expenses'),
      hint: '/expenses',
      icon: Receipt,
      run: () => router.push('/expenses'),
    },
    {
      id: 'nav-payments',
      group: 'navigation',
      label: t('nav.payments'),
      hint: '/payments',
      icon: CreditCard,
      run: () => router.push('/payments'),
    },
    {
      id: 'nav-hr',
      group: 'navigation',
      label: t('nav.hr'),
      hint: '/hr',
      icon: Users,
      run: () => router.push('/hr'),
    },
    {
      id: 'nav-it',
      group: 'navigation',
      label: t('nav.it'),
      hint: '/it',
      icon: MonitorCog,
      run: () => router.push('/it'),
    },
    {
      id: 'nav-plan',
      group: 'navigation',
      label: t('nav.plan'),
      hint: '/plan',
      icon: FileSpreadsheet,
      run: () => router.push('/plan'),
    },
    {
      id: 'nav-projects',
      group: 'navigation',
      label: t('nav.projects'),
      hint: '/projects',
      icon: FolderKanban,
      run: () => router.push('/projects'),
    },
    {
      id: 'nav-schedule',
      group: 'navigation',
      label: t('nav.schedule'),
      hint: '/schedule',
      icon: CalendarDays,
      run: () => router.push('/schedule'),
    },
  ]

  if (appStore.canAccessUtilities) {
    items.push(
      {
        id: 'nav-admin-studio',
        group: 'navigation',
        label: t('nav.adminStudio'),
        hint: '/admin-studio',
        icon: Settings2,
        run: () => router.push('/admin-studio'),
      },
      {
        id: 'nav-security-backups',
        group: 'navigation',
        label: t('nav.securityBackups'),
        hint: '/security-backups',
        icon: ShieldCheck,
        run: () => router.push('/security-backups'),
      },
    )
  }

  const depts: Array<{ id: DepartmentFilter; label: string }> =
    appStore.departments.length > 0
      ? [
          { id: 'all', label: t('departments.all') },
          ...appStore.departments
            .filter((d) => d.status === 'ACTIVE')
            .map((d) => ({ id: d.code, label: `${d.name} (${d.code})` })),
        ]
      : [
          { id: 'all', label: t('departments.all') },
          { id: 'FIN', label: t('departments.finance') },
          { id: 'HR', label: t('departments.hr') },
          { id: 'IT', label: t('departments.it') },
          { id: 'OPS', label: t('departments.operations') },
        ]

  for (const dept of depts) {
    items.push({
      id: `dept-${dept.id}`,
      group: 'departments',
      label: dept.label,
      icon: Building2,
      run: () => selectDept(dept.id),
    })
  }

  items.push(
    {
      id: 'action-new-request',
      group: 'actions',
      label: t('commandPalette.actionNewRequest'),
      hint: 'N',
      icon: Plus,
      run: () => router.push({ path: '/expenses', query: { new: '1' } }),
    },
    {
      id: 'action-language',
      group: 'actions',
      label: t('commandPalette.actionToggleLanguage'),
      hint: 'Alt+L',
      icon: Languages,
      run: () => toggleLocale(),
    },
    {
      id: 'action-theme',
      group: 'actions',
      label: t('commandPalette.actionToggleTheme'),
      icon: Moon,
      run: () => appStore.toggleTheme(),
    },
  )

  return items
})

const filteredItems = computed<CommandItem[]>(() => {
  const term = query.value.trim().toLowerCase()
  if (!term) return allItems.value
  return allItems.value.filter(
    (item) =>
      item.label.toLowerCase().includes(term) ||
      (item.hint?.toLowerCase().includes(term) ?? false),
  )
})

const groupedItems = computed(() => {
  const groups: Array<{ key: CommandItem['group']; title: string; items: CommandItem[] }> = [
    {
      key: 'navigation',
      title: t('commandPalette.groupNavigation'),
      items: filteredItems.value.filter((i) => i.group === 'navigation'),
    },
    {
      key: 'departments',
      title: t('commandPalette.groupDepartments'),
      items: filteredItems.value.filter((i) => i.group === 'departments'),
    },
    {
      key: 'actions',
      title: t('commandPalette.groupActions'),
      items: filteredItems.value.filter((i) => i.group === 'actions'),
    },
  ]
  return groups.filter((g) => g.items.length > 0)
})
</script>

<template>
  <DialogRoot :open="props.open" @update:open="emit('update:open', $event)">
    <DialogPortal>
      <DialogOverlay class="fixed inset-0 z-50 bg-slate-950/40" />
      <DialogContent
        class="fixed left-1/2 top-20 z-50 w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-lg border border-[var(--jl-border)] bg-[var(--jl-card)] text-[var(--jl-text)] focus:outline-none"
      >
        <DialogTitle class="sr-only">{{ t('commandPalette.title') }}</DialogTitle>
        <DialogDescription class="sr-only">
          {{ t('commandPalette.placeholder') }}
        </DialogDescription>

        <div class="flex items-center gap-2 border-b border-[var(--jl-border)] px-3.5 py-2.5">
          <Search class="h-4 w-4 text-[var(--jl-text-subtle)]" />
          <input
            v-model="query"
            type="text"
            autofocus
            :placeholder="t('commandPalette.placeholder')"
            class="h-8 w-full bg-transparent text-sm text-[var(--jl-text)] placeholder:text-[var(--jl-text-subtle)] focus:outline-none"
          />
          <span
            class="shrink-0 rounded border border-[var(--jl-border)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--jl-text-subtle)]"
          >
            {{ t('commandPalette.shortcutHint') }}
          </span>
        </div>

        <div class="max-h-96 overflow-y-auto p-2">
          <div
            v-if="groupedItems.length === 0"
            class="px-3 py-8 text-center text-xs text-[var(--jl-text-subtle)]"
          >
            {{ t('commandPalette.empty') }}
          </div>

          <div
            v-for="group in groupedItems"
            :key="group.key"
            class="mb-2 last:mb-0"
          >
            <div
              class="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--jl-text-subtle)]"
            >
              {{ group.title }}
            </div>
            <button
              v-for="item in group.items"
              :key="item.id"
              type="button"
              class="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-sm transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              @click="closeAndRun(item.run)"
            >
              <span class="flex items-center gap-2.5">
                <component
                  :is="item.icon"
                  class="h-4 w-4 text-[var(--jl-text-muted)]"
                />
                <span>{{ item.label }}</span>
              </span>
              <span
                v-if="item.hint"
                class="text-xs font-mono text-[var(--jl-text-subtle)]"
              >
                {{ item.hint }}
              </span>
            </button>
          </div>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
