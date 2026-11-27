<script setup lang="ts">
import { ref, watch } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
} from 'reka-ui'
import { CalendarPlus, RefreshCw, Sparkles, X } from 'lucide-vue-next'
import { useAppStore } from '~/stores/app'
import {
  extractApiError,
  useApiClient,
  type Holiday,
  type PaginatedHolidays,
} from '~/composables/useApiClient'

interface Props {
  open: boolean
}

const props = defineProps<Props>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  updated: []
}>()

const { t } = useI18n()
const appStore = useAppStore()
const api = useApiClient()

const syncYear = ref(new Date().getFullYear())
const syncing = ref(false)
const creating = ref(false)
const errorMsg = ref<string | null>(null)
const statusMsg = ref<string | null>(null)

const newHoliday = ref({
  date: new Date().toISOString().slice(0, 10),
  name: '',
  is_public_holiday: false,
})

const holidaysQuery = useQuery<PaginatedHolidays>({
  queryKey: ['schedule-holidays', () => appStore.activeCompanyId],
  enabled: () => props.open,
  queryFn: async () => {
    const { data, error } = await api.GET('/api/v1/holidays', {
      params: {
        query: {
          pageSize: 100,
          sortBy: 'date',
          sortDir: 'asc',
        },
      },
    })
    if (error || !data) {
      throw new Error(extractApiError(error, t('table.error')).message)
    }
    return data
  },
})

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      errorMsg.value = null
      statusMsg.value = null
      void holidaysQuery.refetch()
    }
  },
)

async function handleSyncCambodia(): Promise<void> {
  syncing.value = true
  errorMsg.value = null
  statusMsg.value = null
  try {
    const { data, error } = await api.POST('/api/v1/holidays/sync-cambodia', {
      body: { year: syncYear.value },
    })
    if (error || !data) {
      errorMsg.value = extractApiError(error, t('table.error')).message
      return
    }
    statusMsg.value = `${t('schedule.holidaysModal.syncedPrefix')} ${data.data.syncedCount} (${data.data.source})`
    await holidaysQuery.refetch()
    emit('updated')
  } finally {
    syncing.value = false
  }
}

async function handleCreateHoliday(): Promise<void> {
  if (!newHoliday.value.date || !newHoliday.value.name.trim()) return
  creating.value = true
  errorMsg.value = null
  statusMsg.value = null
  try {
    const { error } = await api.POST('/api/v1/holidays', {
      body: {
        date: newHoliday.value.date,
        name: newHoliday.value.name.trim(),
        is_public_holiday: newHoliday.value.is_public_holiday,
        country_code: 'KH',
        is_custom: true,
      },
    })
    if (error) {
      errorMsg.value = extractApiError(error, t('table.error')).message
      return
    }
    newHoliday.value.name = ''
    statusMsg.value = t('schedule.holidaysModal.created')
    await holidaysQuery.refetch()
    emit('updated')
  } finally {
    creating.value = false
  }
}

function holidayList(): Holiday[] {
  return holidaysQuery.data.value?.data ?? []
}
</script>

<template>
  <DialogRoot :open="props.open" @update:open="emit('update:open', $event)">
    <DialogPortal>
      <DialogOverlay class="fixed inset-0 z-40 bg-slate-950/40" />
      <DialogContent
        class="fixed left-1/2 top-12 z-50 flex max-h-[85vh] w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 flex-col rounded-lg border border-[var(--jl-border)] bg-[var(--jl-card)] text-[var(--jl-text)] focus:outline-none"
      >
        <div class="flex items-start justify-between gap-3 border-b border-[var(--jl-border)] px-5 py-4">
          <div>
            <DialogTitle class="flex items-center gap-2 text-base font-semibold">
              <CalendarPlus class="h-4 w-4 text-[var(--jl-accent)]" />
              {{ t('schedule.holidaysModal.title') }}
            </DialogTitle>
            <DialogDescription class="mt-0.5 text-xs text-[var(--jl-text-muted)]">
              {{ t('schedule.holidaysModal.subtitle') }}
            </DialogDescription>
          </div>
          <DialogClose
            class="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--jl-border)] text-[var(--jl-text-muted)] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X class="h-4 w-4" />
          </DialogClose>
        </div>

        <div class="flex-1 overflow-y-auto p-5 space-y-4">
          <div
            v-if="errorMsg"
            class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
          >
            {{ errorMsg }}
          </div>
          <div
            v-if="statusMsg"
            class="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
          >
            {{ statusMsg }}
          </div>

          <!-- Cambodia Public Holidays Sync -->
          <div class="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-3">
            <div class="flex items-center gap-2 text-xs">
              <Sparkles class="h-4 w-4 text-[var(--jl-gold)]" />
              <span class="font-medium">{{ t('schedule.holidaysModal.syncTitle') }}</span>
            </div>
            <div class="flex items-center gap-2">
              <input
                v-model.number="syncYear"
                type="number"
                min="2020"
                max="2100"
                class="h-8 w-24 rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-2.5 text-xs font-mono tabular-nums"
              />
              <UiButton size="sm" variant="default" :disabled="syncing" @click="handleSyncCambodia">
                <RefreshCw class="h-3.5 w-3.5" :class="{ 'animate-spin': syncing }" />
                {{ syncing ? t('common.saving') : t('schedule.holidaysModal.syncButton') }}
              </UiButton>
            </div>
          </div>

          <!-- Add Custom Holiday -->
          <form
            class="grid grid-cols-1 gap-3 rounded-md border border-[var(--jl-border)] p-3 sm:grid-cols-12"
            @submit.prevent="handleCreateHoliday"
          >
            <div class="sm:col-span-4">
              <input
                v-model="newHoliday.date"
                type="date"
                class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-xs"
              />
            </div>
            <div class="sm:col-span-5">
              <UiInput
                v-model="newHoliday.name"
                :placeholder="t('schedule.holidaysModal.namePlaceholder')"
              />
            </div>
            <div class="flex items-center justify-end gap-2 sm:col-span-3">
              <UiButton type="submit" size="sm" variant="outline" :disabled="creating">
                {{ t('schedule.holidaysModal.addButton') }}
              </UiButton>
            </div>
          </form>

          <!-- Holiday List -->
          <div class="overflow-x-auto rounded-md border border-[var(--jl-border)]">
            <table class="w-full border-collapse text-left text-xs">
              <thead class="border-b border-[var(--jl-border)] bg-[var(--jl-surface-elevated)] text-[11px] font-semibold uppercase text-[var(--jl-text-muted)]">
                <tr>
                  <th class="px-3 py-2">{{ t('schedule.holidaysModal.dateCol') }}</th>
                  <th class="px-3 py-2">{{ t('schedule.holidaysModal.nameCol') }}</th>
                  <th class="px-3 py-2">{{ t('payments.columns.type') }}</th>
                  <th class="px-3 py-2">{{ t('schedule.holidaysModal.sourceCol') }}</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[var(--jl-border)]">
                <tr v-for="h in holidayList()" :key="h.id">
                  <td class="px-3 py-2 font-mono tabular-nums">{{ h.date.slice(0, 10) }}</td>
                  <td class="px-3 py-2 font-medium">{{ h.name }}</td>
                  <td class="px-3 py-2">
                    <UiBadge :variant="h.is_public_holiday ? 'success' : 'default'">
                      {{ h.is_public_holiday ? t('schedule.categories.publicHoliday') : t('schedule.categories.companyHoliday') }}
                    </UiBadge>
                  </td>
                  <td class="px-3 py-2 text-[var(--jl-text-subtle)]">{{ h.source }}</td>
                </tr>
                <tr v-if="holidayList().length === 0">
                  <td colspan="4" class="px-3 py-6 text-center text-[var(--jl-text-subtle)]">
                    {{ t('table.empty') }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
