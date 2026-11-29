<script setup lang="ts">
import { computed } from 'vue'
import { AlertCircle, Info, X } from 'lucide-vue-next'
import { cn } from '~/lib/utils'

interface Props {
  variant?: 'default' | 'accent' | 'destructive'
  title?: string
  description?: string
  dismissible?: boolean
  class?: string
}

const props = withDefaults(defineProps<Props>(), {
  variant: 'default',
  title: undefined,
  description: undefined,
  dismissible: false,
  class: undefined,
})

const emit = defineEmits<{
  dismiss: []
}>()

const isCrimson = computed(
  () => props.variant === 'accent' || props.variant === 'destructive',
)
</script>

<template>
  <div
    role="alert"
    :class="
      cn(
        'flex items-start gap-3 rounded-lg border px-4 py-3 text-sm',
        isCrimson
          ? 'border-[var(--jl-accent-border)] bg-[var(--jl-accent-soft)] text-[var(--jl-accent)]'
          : 'border-[var(--jl-border)] bg-[var(--jl-surface-muted)] text-[var(--jl-text)]',
        props.class,
      )
    "
  >
    <div class="mt-0.5 shrink-0">
      <slot name="icon">
        <AlertCircle v-if="isCrimson" class="h-4 w-4" />
        <Info v-else class="h-4 w-4 text-[var(--jl-text-muted)]" />
      </slot>
    </div>

    <div class="min-w-0 flex-1 space-y-0.5">
      <p v-if="props.title" class="text-sm font-medium leading-5">
        {{ props.title }}
      </p>
      <p
        v-if="props.description"
        class="text-xs leading-4"
        :class="isCrimson ? 'text-[var(--jl-accent)]/90' : 'text-[var(--jl-text-muted)]'"
      >
        {{ props.description }}
      </p>
      <slot />
    </div>

    <div v-if="$slots.action" class="shrink-0">
      <slot name="action" />
    </div>

    <button
      v-if="props.dismissible"
      type="button"
      class="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md opacity-70 hover:opacity-100 cursor-pointer"
      aria-label="Dismiss"
      @click="emit('dismiss')"
    >
      <X class="h-3.5 w-3.5" />
    </button>
  </div>
</template>
