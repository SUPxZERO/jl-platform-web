<script setup lang="ts">
interface Props {
  titleKey: string
  subtitleKey: string
  badgeKey: string
  noticeKey: string
}

const props = defineProps<Props>()
const { t } = useI18n()
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <div class="flex items-center gap-2.5">
          <h1 class="text-xl font-semibold tracking-tight text-[var(--jl-text)]">
            {{ t(props.titleKey) }}
          </h1>
          <UiBadge variant="gold">{{ t(props.badgeKey) }}</UiBadge>
        </div>
        <p class="mt-1 text-sm text-[var(--jl-text-muted)]">
          {{ t(props.subtitleKey) }}
        </p>
      </div>
    </div>

    <div class="jl-card rounded-lg p-6">
      <p class="text-sm text-[var(--jl-text-muted)]">
        {{ t(props.noticeKey) }}
      </p>
    </div>
  </div>
</template>
