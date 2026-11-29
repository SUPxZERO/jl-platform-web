<script setup lang="ts">
import { computed } from 'vue'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '~/lib/utils'

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium border tabular-nums',
  {
    variants: {
      variant: {
        default:
          'bg-[var(--jl-surface-elevated)] text-[var(--jl-text)] border-[var(--jl-border)]',
        outline:
          'bg-[var(--jl-card)] text-[var(--jl-text-muted)] border-[var(--jl-border-strong)]',
        muted:
          'bg-[var(--jl-surface-muted)] text-[var(--jl-text-muted)] border-[var(--jl-border)]',
        accent:
          'bg-[var(--jl-accent-soft)] text-[var(--jl-accent)] border-[var(--jl-accent-border)]',
        crimson:
          'bg-[var(--jl-accent)] text-[var(--jl-accent-foreground)] border-transparent',
        // Temporary Wave 1 aliases mapped to strict 3-color Slate/Crimson styles (migrated in Wave 2)
        gold:
          'bg-[var(--jl-surface-elevated)] text-[var(--jl-text)] border-[var(--jl-border-strong)]',
        success:
          'bg-[var(--jl-card)] text-[var(--jl-text)] border-[var(--jl-border-strong)]',
        warning:
          'bg-[var(--jl-accent-soft)] text-[var(--jl-accent)] border-[var(--jl-accent-border)]',
        destructive:
          'bg-[var(--jl-accent)] text-[var(--jl-accent-foreground)] border-transparent',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
)

type BadgeVariants = VariantProps<typeof badgeVariants>

interface Props {
  variant?: BadgeVariants['variant']
  class?: string
}

const props = withDefaults(defineProps<Props>(), {
  variant: 'default',
  class: undefined,
})

const classes = computed(() => cn(badgeVariants({ variant: props.variant }), props.class))
</script>

<template>
  <span :class="classes">
    <slot />
  </span>
</template>
