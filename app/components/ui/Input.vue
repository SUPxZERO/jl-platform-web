<script setup lang="ts">
import { computed } from 'vue'
import { cn } from '~/lib/utils'

interface Props {
  modelValue?: string
  type?: string
  placeholder?: string
  disabled?: boolean
  id?: string
  autocomplete?: string
  size?: 'sm' | 'md'
  invalid?: boolean
  class?: string
}

const props = withDefaults(defineProps<Props>(), {
  modelValue: '',
  type: 'text',
  placeholder: undefined,
  disabled: false,
  id: undefined,
  autocomplete: undefined,
  size: 'md',
  invalid: false,
  class: undefined,
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const sizeClasses = computed(() =>
  props.size === 'sm' ? 'h-8 px-2.5 py-1 text-xs' : 'h-9 px-3 py-1.5 text-sm',
)

function onInput(event: Event): void {
  const target = event.target as HTMLInputElement
  emit('update:modelValue', target.value)
}
</script>

<template>
  <input
    :id="props.id"
    :type="props.type"
    :value="props.modelValue"
    :placeholder="props.placeholder"
    :disabled="props.disabled"
    :autocomplete="props.autocomplete"
    :aria-invalid="props.invalid || undefined"
    :class="
      cn(
        'flex w-full rounded-md border bg-[var(--jl-card)] text-[var(--jl-text)] placeholder:text-[var(--jl-text-subtle)] focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50',
        props.invalid
          ? 'border-[var(--jl-accent)] focus-visible:ring-[var(--jl-accent)]'
          : 'border-[var(--jl-border-strong)] focus-visible:ring-[var(--jl-ring)]',
        sizeClasses,
        props.class,
      )
    "
    @input="onInput"
  />
</template>
