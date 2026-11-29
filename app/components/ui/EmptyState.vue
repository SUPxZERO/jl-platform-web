<script setup lang="ts">
import type { Component } from 'vue'
import { Inbox } from 'lucide-vue-next'
import { cn } from '~/lib/utils'

interface Props {
  title: string
  description?: string
  icon?: Component
  compact?: boolean
  class?: string
}

const props = withDefaults(defineProps<Props>(), {
  description: undefined,
  icon: undefined,
  compact: false,
  class: undefined,
})
</script>

<template>
  <div
    :class="
      cn(
        'flex flex-col items-center justify-center rounded-lg border border-dashed border-[var(--jl-border-strong)] bg-[var(--jl-surface-muted)] text-center',
        props.compact ? 'px-4 py-6' : 'px-6 py-10',
        props.class,
      )
    "
  >
    <div
      class="mb-2.5 flex h-9 w-9 items-center justify-center rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] text-[var(--jl-text-subtle)]"
    >
      <slot name="icon">
        <component :is="props.icon ?? Inbox" class="h-4 w-4" />
      </slot>
    </div>

    <p class="text-sm font-medium text-[var(--jl-text)]">
      {{ props.title }}
    </p>
    <p
      v-if="props.description"
      class="mt-1 max-w-sm text-xs text-[var(--jl-text-subtle)]"
    >
      {{ props.description }}
    </p>

    <div v-if="$slots.action" class="mt-3 flex items-center gap-2">
      <slot name="action" />
    </div>
  </div>
</template>
