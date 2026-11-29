<script setup lang="ts">
import { computed } from 'vue'
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
} from 'reka-ui'
import { X } from 'lucide-vue-next'
import { cn } from '~/lib/utils'

interface Props {
  open: boolean
  title: string
  description?: string
  size?: 'sm' | 'md' | 'lg' | 'xl'
  closable?: boolean
  class?: string
}

const props = withDefaults(defineProps<Props>(), {
  description: undefined,
  size: 'md',
  closable: true,
  class: undefined,
})

const emit = defineEmits<{
  'update:open': [value: boolean]
}>()

const sizeClass = computed(() => {
  switch (props.size) {
    case 'sm':
      return 'max-w-sm'
    case 'lg':
      return 'max-w-2xl'
    case 'xl':
      return 'max-w-4xl'
    default:
      return 'max-w-lg'
  }
})
</script>

<template>
  <DialogRoot :open="props.open" @update:open="emit('update:open', $event)">
    <DialogPortal>
      <DialogOverlay class="fixed inset-0 z-50 bg-slate-950/40 transition-opacity" />
      <DialogContent
        :class="
          cn(
            'fixed left-1/2 top-1/2 z-50 flex max-h-[85vh] w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col rounded-lg border border-[var(--jl-border)] bg-[var(--jl-card)] text-[var(--jl-text)] shadow-lg focus:outline-none',
            sizeClass,
            props.class,
          )
        "
      >
        <div
          class="flex items-start justify-between gap-4 border-b border-[var(--jl-border)] px-5 py-4"
        >
          <div class="min-w-0">
            <DialogTitle class="truncate text-base font-semibold text-[var(--jl-text)]">
              {{ props.title }}
            </DialogTitle>
            <DialogDescription
              v-if="props.description"
              class="mt-0.5 text-xs text-[var(--jl-text-subtle)]"
            >
              {{ props.description }}
            </DialogDescription>
          </div>
          <DialogClose
            v-if="props.closable"
            class="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[var(--jl-border)] text-[var(--jl-text-muted)] hover:bg-[var(--jl-surface-elevated)] hover:text-[var(--jl-text)] cursor-pointer"
            aria-label="Close"
          >
            <X class="h-4 w-4" />
          </DialogClose>
        </div>

        <div class="flex-1 overflow-y-auto px-5 py-4">
          <slot />
        </div>

        <div
          v-if="$slots.footer"
          class="flex items-center justify-end gap-2 border-t border-[var(--jl-border)] bg-[var(--jl-surface-muted)] px-5 py-3 rounded-b-lg"
        >
          <slot name="footer" />
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
