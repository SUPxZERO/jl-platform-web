<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import { ScheduleXCalendar } from '@schedule-x/vue'
import {
  createCalendar,
  createViewMonthAgenda,
  createViewMonthGrid,
  createViewWeek,
  type CalendarEventExternal,
} from '@schedule-x/calendar'
import { createEventsServicePlugin } from '@schedule-x/events-service'
import '@schedule-x/theme-default/dist/index.css'
import { CalendarDays, CalendarPlus, Link2 } from 'lucide-vue-next'
import { useAppStore } from '~/stores/app'
import {
  extractApiError,
  useApiClient,
  type ScheduleEvent,
} from '~/composables/useApiClient'
import {
  formatMonthRange,
  resolveScheduleCategory,
  toScheduleXEvents,
} from '~/composables/useScheduleMapper'

const { t, locale } = useI18n()
const appStore = useAppStore()
const api = useApiClient()

const icsModalOpen = ref(false)
const holidayModalOpen = ref(false)
const drawerOpen = ref(false)
const selectedEvent = ref<ScheduleEvent | null>(null)
const loadingEvents = ref(false)
const loadError = ref<string | null>(null)

const eventIndex = ref<Record<string, ScheduleEvent>>({})
const counts = ref({
  installments: 0,
  leaves: 0,
  holidays: 0,
  saas_renewals: 0,
  domain_expiries: 0,
  ssl_expiries: 0,
  total: 0,
})
const currentRange = ref(formatMonthRange(new Date()))

const eventsService = createEventsServicePlugin()

async function fetchBackendEvents(
  start: string,
  end: string,
): Promise<CalendarEventExternal[]> {
  currentRange.value = { start, end }
  loadingEvents.value = true
  loadError.value = null
  try {
    const { data, error } = await api.GET('/api/v1/schedule/events', {
      params: {
        query: {
          start,
          end,
          dept: appStore.activeDepartment !== 'all' ? appStore.activeDepartment : undefined,
        },
      },
    })
    if (error || !data) {
      loadError.value = extractApiError(error, t('table.error')).message
      return []
    }
    const nextMap: Record<string, ScheduleEvent> = {}
    for (const ev of data.data) {
      nextMap[ev.id] = ev
    }
    eventIndex.value = nextMap
    counts.value = data.meta.counts
    return toScheduleXEvents(data.data)
  } finally {
    loadingEvents.value = false
  }
}

async function reloadCurrentRange(): Promise<void> {
  const mapped = await fetchBackendEvents(
    currentRange.value.start,
    currentRange.value.end,
  )
  eventsService.set(mapped)
}

const calendarApp = shallowRef(
  createCalendar({
    views: [createViewMonthGrid(), createViewWeek(), createViewMonthAgenda()],
    defaultView: 'month-grid',
    locale: locale.value === 'km' ? 'km-KH' : 'en-US',
    plugins: [eventsService],
    calendars: {
      installment: {
        colorName: 'installment',
        lightColors: { main: '#b3202f', container: '#fdf2f3', onContainer: '#b3202f' },
      },
      leave: {
        colorName: 'leave',
        lightColors: { main: '#334155', container: '#f1f5f9', onContainer: '#0f172a' },
      },
      publicHoliday: {
        colorName: 'publicHoliday',
        lightColors: { main: '#0f172a', container: '#f1f5f9', onContainer: '#0f172a' },
      },
      companyHoliday: {
        colorName: 'companyHoliday',
        lightColors: { main: '#64748b', container: '#f1f5f9', onContainer: '#334155' },
      },
      saasRenewal: {
        colorName: 'saasRenewal',
        lightColors: { main: '#334155', container: '#f1f5f9', onContainer: '#0f172a' },
      },
      domainExpiry: {
        colorName: 'domainExpiry',
        lightColors: { main: '#64748b', container: '#f1f5f9', onContainer: '#334155' },
      },
      sslExpiry: {
        colorName: 'sslExpiry',
        lightColors: { main: '#b3202f', container: '#fdf2f3', onContainer: '#b3202f' },
      },
    },
    callbacks: {
      fetchEvents: async (range) => {
        const start = range.start.toPlainDate().toString()
        const end = range.end.toPlainDate().toString()
        return fetchBackendEvents(start, end)
      },
      onEventClick: (calEvent) => {
        const found = eventIndex.value[String(calEvent.id)]
        if (found) {
          selectedEvent.value = found
          drawerOpen.value = true
        }
      },
    },
  }),
)

watch(
  () => appStore.activeDepartment,
  () => {
    void reloadCurrentRange()
  },
)

const selectedCategoryLabel = computed(() => {
  if (!selectedEvent.value) return ''
  const cat = resolveScheduleCategory(selectedEvent.value)
  return t(`schedule.categories.${cat}`)
})

function categoryBadgeVariant(
  event: ScheduleEvent,
): 'crimson' | 'accent' | 'default' | 'muted' | 'outline' {
  const cat = resolveScheduleCategory(event)
  if (cat === 'installment') return 'crimson'
  if (cat === 'sslExpiry') return 'accent'
  if (cat === 'leave' || cat === 'saasRenewal') return 'outline'
  if (cat === 'publicHoliday') return 'default'
  return 'muted'
}
</script>

<template>
  <div class="space-y-5">
    <!-- Header -->
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 class="text-xl font-semibold tracking-tight text-[var(--jl-text)]">
          {{ t('workspaces.schedule.title') }}
        </h1>
        <p class="mt-1 text-sm text-[var(--jl-text-muted)]">
          {{ t('workspaces.schedule.subtitle') }}
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <UiButton variant="outline" size="md" @click="icsModalOpen = true">
          <Link2 class="h-4 w-4" />
          {{ t('schedule.actions.icsFeed') }}
        </UiButton>
        <UiButton variant="default" size="md" @click="holidayModalOpen = true">
          <CalendarPlus class="h-4 w-4" />
          {{ t('schedule.actions.manageHolidays') }}
        </UiButton>
      </div>
    </div>

    <!-- Category Pills & Range Counts -->
    <div class="jl-card flex flex-wrap items-center justify-between gap-3 rounded-lg px-4 py-3">
      <div class="flex flex-wrap items-center gap-2">
        <UiBadge variant="crimson">
          <span class="h-2 w-2 rounded-full bg-[#b3202f]" />
          {{ t('schedule.categories.installment') }} ({{ counts.installments }})
        </UiBadge>
        <UiBadge variant="outline">
          <span class="h-2 w-2 rounded-full bg-slate-700" />
          {{ t('schedule.categories.leave') }} ({{ counts.leaves }})
        </UiBadge>
        <UiBadge variant="default">
          <span class="h-2 w-2 rounded-full bg-slate-900" />
          {{ t('schedule.categories.publicHoliday') }} ({{ counts.holidays }})
        </UiBadge>
        <UiBadge variant="muted">
          <span class="h-2 w-2 rounded-full bg-slate-500" />
          {{ t('schedule.categories.companyHoliday') }}
        </UiBadge>
        <UiBadge variant="outline">
          <span class="h-2 w-2 rounded-full bg-slate-700" />
          {{ t('schedule.categories.saasRenewal') }} ({{ counts.saas_renewals }})
        </UiBadge>
        <UiBadge variant="muted">
          <span class="h-2 w-2 rounded-full bg-slate-500" />
          {{ t('schedule.categories.domainExpiry') }} ({{ counts.domain_expiries }})
        </UiBadge>
        <UiBadge variant="accent">
          <span class="h-2 w-2 rounded-full bg-[#b3202f]" />
          {{ t('schedule.categories.sslExpiry') }} ({{ counts.ssl_expiries }})
        </UiBadge>
      </div>

      <div class="flex items-center gap-2 text-xs text-[var(--jl-text-subtle)] tabular-nums">
        <CalendarDays class="h-3.5 w-3.5" />
        <span>{{ currentRange.start }} → {{ currentRange.end }}</span>
        <span v-if="loadingEvents">· {{ t('table.loading') }}</span>
      </div>
    </div>

    <UiAlert
      v-if="loadError"
      variant="destructive"
      :description="loadError"
    />

    <!-- Schedule-X Interactive Calendar -->
    <div class="jl-card overflow-hidden rounded-lg p-2">
      <ClientOnly>
        <ScheduleXCalendar :calendar-app="calendarApp" />
      </ClientOnly>
    </div>

    <!-- Event Detail Slide-Over Drawer -->
    <UiSlideOverDrawer
      :open="drawerOpen"
      :title="selectedEvent?.title ?? t('drawer.title')"
      :subtitle="selectedCategoryLabel"
      @update:open="drawerOpen = $event"
    >
      <template #header-actions>
        <UiBadge v-if="selectedEvent" :variant="categoryBadgeVariant(selectedEvent)">
          {{ selectedCategoryLabel }}
        </UiBadge>
      </template>

      <template #metadata>
        <dl
          v-if="selectedEvent"
          class="divide-y divide-[var(--jl-border)] rounded-md border border-[var(--jl-border)] text-xs"
        >
          <div class="flex justify-between px-4 py-2.5">
            <dt class="text-[var(--jl-text-subtle)]">{{ t('schedule.drawer.eventType') }}</dt>
            <dd class="font-mono font-semibold">{{ selectedEvent.event_type }}</dd>
          </div>
          <div class="flex justify-between px-4 py-2.5">
            <dt class="text-[var(--jl-text-subtle)]">{{ t('hr.leave.fields.dateRange') }}</dt>
            <dd class="font-mono tabular-nums">
              {{ selectedEvent.start_date.slice(0, 10) }} → {{ selectedEvent.end_date.slice(0, 10) }}
            </dd>
          </div>
          <div class="flex justify-between px-4 py-2.5">
            <dt class="text-[var(--jl-text-subtle)]">{{ t('table.columns.status') }}</dt>
            <dd>{{ selectedEvent.status }}</dd>
          </div>
          <div class="flex justify-between px-4 py-2.5">
            <dt class="text-[var(--jl-text-subtle)]">{{ t('schedule.drawer.referenceId') }}</dt>
            <dd class="font-mono text-[11px]">{{ selectedEvent.reference_id }}</dd>
          </div>
        </dl>

        <div v-if="selectedEvent" class="pt-2">
          <NuxtLink
            v-if="selectedEvent.event_type === 'INSTALLMENT_DUE'"
            to="/payments"
            class="text-xs font-medium text-[var(--jl-accent)] underline"
          >
            {{ t('schedule.drawer.openPayments') }}
          </NuxtLink>
          <NuxtLink
            v-else-if="selectedEvent.event_type === 'EMPLOYEE_LEAVE'"
            to="/hr?view=leave"
            class="text-xs font-medium text-[var(--jl-accent)] underline"
          >
            {{ t('schedule.drawer.openLeave') }}
          </NuxtLink>
          <NuxtLink
            v-else-if="
              selectedEvent.event_type === 'SAAS_RENEWAL' ||
              selectedEvent.event_type === 'DOMAIN_EXPIRY' ||
              selectedEvent.event_type === 'SSL_EXPIRY'
            "
            to="/it"
            class="text-xs font-medium text-[var(--jl-accent)] underline"
          >
            {{ t('schedule.drawer.openIt') }}
          </NuxtLink>
        </div>
      </template>
    </UiSlideOverDrawer>

    <!-- Modals -->
    <ScheduleIcsFeedModal
      :open="icsModalOpen"
      @update:open="icsModalOpen = $event"
    />

    <ScheduleHolidayManagerModal
      :open="holidayModalOpen"
      @update:open="holidayModalOpen = $event"
      @updated="reloadCurrentRange"
    />
  </div>
</template>

<style>
.sx-vue-calendar-wrapper {
  width: 100%;
  min-height: 680px;
  height: 700px;
}
</style>
