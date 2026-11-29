<script setup lang="ts">
import { computed } from 'vue'
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-vue-next'
import type { ToastVariant } from '~/composables/useToast'
import { cn } from '~/lib/utils'

interface Props {
  id: string
  title: string
  description?: string
  variant?: ToastVariant
  class?: string
}

const props = withDefaults(defineProps<Props>(), {
  description: undefined,
  variant: 'default',
  class: undefined,
})

const emit = defineEmits<{
  dismiss: [id: string]
}>()

const isDestructive = computed(() => props.variant === 'destructive')
const isAccent = computed(() => props.variant === 'accent')
</script>

<template>
  <div
    role="status"
    :class="
      cn(
        'pointer-events-auto flex w-full items-start gap-3 rounded-lg border p-4 shadow-lg',
        isDestructive
          ? 'border-[var(--jl-accent-border)] bg-[var(--jl-accent-soft)] text-[var(--jl-accent)]'
          : isAccent
            ? 'border-[var(--jl-accent-border)] bg-[var(--jl-card)] text-[var(--jl-text)]'
            : 'border-[var(--jl-border)] bg-[var(--jl-card)] text-[var(--jl-text)]',
        props.class,
      )
    "
  >
    <div class="mt-0.5 shrink-0">
      <AlertCircle v-if="isDestructive" class="h-4 w-4 text-[var(--jl-accent)]" />
      <Info v-else-if="isAccent" class="h-4 w-4 text-[var(--jl-accent)]" />
      <CheckCircle2 v-else class="h-4 w-4 text-[var(--jl-text)]" />
    </div>

    <div class="min-w-0 flex-1 space-y-0.5">
      <p class="text-sm font-medium leading-5">
        {{ props.title }}
      </p>
      <p
        v-if="props.description"
        class="text-xs leading-4"
        :class="
          isDestructive
            ? 'text-[var(--jl-accent)]/90'
            : 'text-[var(--jl-text-muted)]'
        "
      >
        {{ props.description }}
      </p>
    </div>

    <button
      type="button"
      class="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[var(--jl-text-muted)] hover:bg-[var(--jl-surface-elevated)] hover:text-[var(--jl-text)] cursor-pointer"
      aria-label="Close"
      @click="emit('dismiss', props.id)"
    >
      <X class="h-3.5 w-3.5" />
    </button>
  </div>
</template>
