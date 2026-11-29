<script setup lang="ts">
import { computed } from 'vue'
import {
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectPortal,
  SelectRoot,
  SelectTrigger,
  SelectValue,
  SelectViewport,
} from 'reka-ui'
import { Check, ChevronDown } from 'lucide-vue-next'
import { cn } from '~/lib/utils'

export interface SelectOption {
  value: string
  label: string
  disabled?: boolean
}

interface Props {
  modelValue?: string
  options: SelectOption[]
  placeholder?: string
  disabled?: boolean
  size?: 'sm' | 'md'
  invalid?: boolean
  id?: string
  ariaLabel?: string
  class?: string
}

const props = withDefaults(defineProps<Props>(), {
  modelValue: undefined,
  placeholder: 'Select...',
  disabled: false,
  size: 'md',
  invalid: false,
  id: undefined,
  ariaLabel: undefined,
  class: undefined,
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const sizeClasses = computed(() =>
  props.size === 'sm' ? 'h-8 px-2.5 text-xs' : 'h-9 px-3 text-sm',
)
</script>

<template>
  <SelectRoot
    :model-value="props.modelValue"
    :disabled="props.disabled"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <SelectTrigger
      :id="props.id"
      :aria-label="props.ariaLabel"
      :aria-invalid="props.invalid || undefined"
      :class="
        cn(
          'inline-flex w-full items-center justify-between gap-2 rounded-md border bg-[var(--jl-card)] text-[var(--jl-text)] focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer',
          props.invalid
            ? 'border-[var(--jl-accent)] focus-visible:ring-[var(--jl-accent)]'
            : 'border-[var(--jl-border-strong)] focus-visible:ring-[var(--jl-ring)]',
          sizeClasses,
          props.class,
        )
      "
    >
      <SelectValue :placeholder="props.placeholder" class="truncate" />
      <ChevronDown class="h-3.5 w-3.5 shrink-0 text-[var(--jl-text-subtle)]" />
    </SelectTrigger>

    <SelectPortal>
      <SelectContent
        position="popper"
        :side-offset="4"
        class="z-50 min-w-[var(--reka-select-trigger-width)] max-h-64 overflow-hidden rounded-lg border border-[var(--jl-border)] bg-[var(--jl-card)] text-[var(--jl-text)] shadow-lg"
      >
        <SelectViewport class="p-1">
          <SelectItem
            v-for="option in props.options"
            :key="option.value"
            :value="option.value"
            :disabled="option.disabled"
            class="relative flex w-full cursor-pointer select-none items-center rounded-md py-1.5 pl-7 pr-2.5 text-sm outline-none data-[highlighted]:bg-[var(--jl-surface-elevated)] data-[state=checked]:font-medium data-[state=checked]:text-[var(--jl-accent)] data-[disabled]:pointer-events-none data-[disabled]:opacity-50"
          >
            <SelectItemIndicator class="absolute left-2 inline-flex items-center">
              <Check class="h-3.5 w-3.5 text-[var(--jl-accent)]" />
            </SelectItemIndicator>
            <SelectItemText>{{ option.label }}</SelectItemText>
          </SelectItem>
        </SelectViewport>
      </SelectContent>
    </SelectPortal>
  </SelectRoot>
</template>
