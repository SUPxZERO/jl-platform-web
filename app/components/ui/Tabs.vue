<script setup lang="ts">
import { TabsList, TabsRoot, TabsTrigger } from 'reka-ui'
import { cn } from '~/lib/utils'

export interface TabItem {
  id: string
  label: string
  count?: number
  disabled?: boolean
}

interface Props {
  modelValue: string
  tabs: TabItem[]
  variant?: 'underline' | 'pill'
  class?: string
}

const props = withDefaults(defineProps<Props>(), {
  variant: 'underline',
  class: undefined,
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()
</script>

<template>
  <TabsRoot
    :model-value="props.modelValue"
    :class="cn('w-full', props.class)"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <TabsList
      :class="
        props.variant === 'pill'
          ? 'inline-flex flex-wrap items-center gap-1 rounded-lg border border-[var(--jl-border)] bg-[var(--jl-surface-muted)] p-1'
          : 'flex flex-wrap items-center gap-1 border-b border-[var(--jl-border)]'
      "
    >
      <TabsTrigger
        v-for="tab in props.tabs"
        :key="tab.id"
        :value="tab.id"
        :disabled="tab.disabled"
        :class="
          props.variant === 'pill'
            ? 'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer disabled:pointer-events-none disabled:opacity-50 data-[state=active]:bg-[var(--jl-card)] data-[state=active]:text-[var(--jl-text)] data-[state=active]:shadow-xs text-[var(--jl-text-muted)] hover:text-[var(--jl-text)]'
            : '-mb-px inline-flex items-center gap-1.5 border-b-2 border-transparent px-3 py-2 text-xs font-medium transition-colors cursor-pointer disabled:pointer-events-none disabled:opacity-50 text-[var(--jl-text-muted)] hover:border-[var(--jl-border-strong)] hover:text-[var(--jl-text)] data-[state=active]:border-[var(--jl-accent)] data-[state=active]:text-[var(--jl-text)]'
        "
      >
        <span>{{ tab.label }}</span>
        <span
          v-if="tab.count !== undefined"
          class="rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-1.5 py-0.5 text-[11px] leading-none font-medium text-[var(--jl-text-muted)] tabular-nums"
        >
          {{ tab.count }}
        </span>
      </TabsTrigger>
    </TabsList>

    <slot />
  </TabsRoot>
</template>
