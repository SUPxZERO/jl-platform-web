<script setup lang="ts">
import { computed } from 'vue'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '~/lib/utils'

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--jl-ring)] disabled:pointer-events-none disabled:opacity-50 cursor-pointer',
  {
    variants: {
      variant: {
        default:
          'bg-[var(--jl-accent)] text-[var(--jl-accent-foreground)] hover:bg-[var(--jl-accent-hover)] border border-transparent',
        secondary:
          'bg-[var(--jl-surface-elevated)] text-[var(--jl-text)] hover:bg-[var(--jl-border)] border border-[var(--jl-border)]',
        outline:
          'bg-[var(--jl-card)] text-[var(--jl-text)] border border-[var(--jl-border-strong)] hover:bg-[var(--jl-surface-muted)]',
        ghost:
          'text-[var(--jl-text-muted)] hover:bg-[var(--jl-surface-elevated)] hover:text-[var(--jl-text)] border border-transparent',
        destructive:
          'bg-[var(--jl-accent)] text-[var(--jl-accent-foreground)] hover:bg-[var(--jl-accent-hover)] border border-transparent',
      },
      size: {
        sm: 'h-8 px-2.5 text-xs',
        md: 'h-9 px-3.5 text-sm',
        lg: 'h-10 px-4 text-sm',
        icon: 'h-9 w-9 p-0',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'md',
    },
  },
)

type ButtonVariants = VariantProps<typeof buttonVariants>

interface Props {
  variant?: ButtonVariants['variant']
  size?: ButtonVariants['size']
  type?: 'button' | 'submit' | 'reset'
  disabled?: boolean
  class?: string
}

const props = withDefaults(defineProps<Props>(), {
  variant: 'default',
  size: 'md',
  type: 'button',
  disabled: false,
  class: undefined,
})

const classes = computed(() =>
  cn(buttonVariants({ variant: props.variant, size: props.size }), props.class),
)
</script>

<template>
  <button :type="props.type" :disabled="props.disabled" :class="classes">
    <slot />
  </button>
</template>
