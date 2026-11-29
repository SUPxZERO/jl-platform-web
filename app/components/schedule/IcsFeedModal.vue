<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Check, Copy, RefreshCw } from 'lucide-vue-next'
import { useAppStore } from '~/stores/app'
import { extractApiError, useApiClient } from '~/composables/useApiClient'

interface Props {
  open: boolean
}

const props = defineProps<Props>()

const emit = defineEmits<{
  'update:open': [value: boolean]
}>()

const { t } = useI18n()
const appStore = useAppStore()
const api = useApiClient()

const loading = ref(false)
const rotating = ref(false)
const copied = ref(false)
const errorMsg = ref<string | null>(null)
const feedData = ref<{
  token: string
  feedUrl: string
  rotated: boolean
  version: number
} | null>(null)

const webcalUrl = computed(() => {
  if (!feedData.value?.feedUrl) return ''
  return feedData.value.feedUrl.replace(/^https?:\/\//, 'webcal://')
})

async function fetchOrRotateToken(rotate: boolean): Promise<void> {
  if (rotate) {
    rotating.value = true
  } else {
    loading.value = true
  }
  errorMsg.value = null
  try {
    const { data, error } = await api.POST('/api/v1/schedule/ics-token', {
      body: {
        rotate,
        dept: appStore.activeDepartment !== 'all' ? appStore.activeDepartment : undefined,
      },
    })
    if (error || !data) {
      errorMsg.value = extractApiError(error, t('table.error')).message
      return
    }
    feedData.value = data.data
  } finally {
    loading.value = false
    rotating.value = false
  }
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      copied.value = false
      void fetchOrRotateToken(false)
    }
  },
)

async function handleCopy(): Promise<void> {
  if (!feedData.value?.feedUrl || typeof navigator === 'undefined') return
  await navigator.clipboard.writeText(feedData.value.feedUrl)
  copied.value = true
  setTimeout(() => {
    copied.value = false
  }, 2000)
}
</script>

<template>
  <UiModal
    :open="props.open"
    :title="t('schedule.icsModal.title')"
    :description="t('schedule.icsModal.subtitle')"
    size="md"
    @update:open="emit('update:open', $event)"
  >
    <div class="space-y-4">
      <UiAlert
        v-if="errorMsg"
        variant="destructive"
        :description="errorMsg"
      />

      <div v-if="loading" class="py-4 text-center text-xs text-[var(--jl-text-subtle)]">
        {{ t('table.loading') }}
      </div>

      <template v-else-if="feedData">
        <div class="space-y-1.5">
          <div class="flex items-center justify-between text-xs">
            <span class="font-medium text-[var(--jl-text-muted)]">
              {{ t('schedule.icsModal.feedUrlLabel') }}
            </span>
            <UiBadge variant="default">v{{ feedData.version }}</UiBadge>
          </div>
          <div class="flex items-center gap-2">
            <UiInput
              :model-value="feedData.feedUrl"
              type="text"
              readonly
              class="font-mono"
            />
            <UiButton size="sm" variant="default" @click="handleCopy">
              <Check v-if="copied" class="h-3.5 w-3.5" />
              <Copy v-else class="h-3.5 w-3.5" />
              {{ copied ? t('schedule.icsModal.copied') : t('schedule.icsModal.copy') }}
            </UiButton>
          </div>
        </div>

        <div class="rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface-muted)] p-3 text-xs text-[var(--jl-text-muted)] space-y-1.5">
          <p>{{ t('schedule.icsModal.instructions') }}</p>
          <a
            v-if="webcalUrl"
            :href="webcalUrl"
            class="inline-block font-medium text-[var(--jl-accent)] underline"
          >
            {{ t('schedule.icsModal.subscribeWebcal') }}
          </a>
        </div>

        <div class="flex items-center justify-between border-t border-[var(--jl-border)] pt-3">
          <span class="text-[11px] text-[var(--jl-text-subtle)]">
            {{ t('schedule.icsModal.rotateHint') }}
          </span>
          <UiButton
            size="sm"
            variant="outline"
            :disabled="rotating"
            @click="fetchOrRotateToken(true)"
          >
            <RefreshCw class="h-3.5 w-3.5" :class="{ 'animate-spin': rotating }" />
            {{ t('schedule.icsModal.rotate') }}
          </UiButton>
        </div>
      </template>
    </div>
  </UiModal>
</template>
