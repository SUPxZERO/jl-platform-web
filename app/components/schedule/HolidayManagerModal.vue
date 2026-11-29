<script setup lang="ts">
import { ref, watch } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { RefreshCw, Sparkles } from 'lucide-vue-next'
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
  <UiModal
    :open="props.open"
    :title="t('schedule.holidaysModal.title')"
    :description="t('schedule.holidaysModal.subtitle')"
    size="lg"
    @update:open="emit('update:open', $event)"
  >
    <div class="space-y-4">
      <UiAlert
        v-if="errorMsg"
        variant="destructive"
        :description="errorMsg"
      />
      <UiAlert
        v-if="statusMsg"
        variant="accent"
        :description="statusMsg"
      />

      <!-- Cambodia Public Holidays Sync -->
      <div class="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface-muted)] p-3">
        <div class="flex items-center gap-2 text-xs">
          <Sparkles class="h-4 w-4 text-[var(--jl-accent)]" />
          <span class="font-medium">{{ t('schedule.holidaysModal.syncTitle') }}</span>
        </div>
        <div class="flex items-center gap-2">
          <UiInput
            :model-value="String(syncYear)"
            type="number"
            min="2020"
            max="2100"
            size="sm"
            class="w-24 font-mono tabular-nums"
            @update:model-value="syncYear = Number($event) || new Date().getFullYear()"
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
          <UiInput
            v-model="newHoliday.date"
            type="date"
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
                <UiBadge :variant="h.is_public_holiday ? 'accent' : 'muted'">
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
  </UiModal>
</template>
