<script setup lang="ts">
import { computed } from 'vue'
import { cn } from '~/lib/utils'

interface Props {
  padding?: 'none' | 'sm' | 'md' | 'lg'
  class?: string
}

const props = withDefaults(defineProps<Props>(), {
  padding: 'md',
  class: undefined,
})

const bodyPaddingClass = computed(() => {
  switch (props.padding) {
    case 'none':
      return ''
    case 'sm':
      return 'p-3'
    case 'lg':
      return 'p-6'
    default:
      return 'p-5'
  }
})
</script>

<template>
  <div
    :class="
      cn(
        'rounded-lg border border-[var(--jl-border)] bg-[var(--jl-card)] shadow-xs',
        props.class,
      )
    "
  >
    <div
      v-if="$slots.header"
      class="border-b border-[var(--jl-border)] px-5 py-3.5"
    >
      <slot name="header" />
    </div>

    <div :class="bodyPaddingClass">
      <slot />
    </div>

    <div
      v-if="$slots.footer"
      class="border-t border-[var(--jl-border)] bg-[var(--jl-surface-muted)] px-5 py-3 rounded-b-lg"
    >
      <slot name="footer" />
    </div>
  </div>
</template>
