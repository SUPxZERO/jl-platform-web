<script setup lang="ts">
import { cn } from '~/lib/utils'

interface Props {
  modelValue?: string
  placeholder?: string
  disabled?: boolean
  readonly?: boolean
  rows?: number
  id?: string
  invalid?: boolean
  class?: string
}

const props = withDefaults(defineProps<Props>(), {
  modelValue: '',
  placeholder: undefined,
  disabled: false,
  readonly: false,
  rows: 3,
  id: undefined,
  invalid: false,
  class: undefined,
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

function onInput(event: Event): void {
  const target = event.target as HTMLTextAreaElement
  emit('update:modelValue', target.value)
}
</script>

<template>
  <textarea
    :id="props.id"
    :value="props.modelValue"
    :placeholder="props.placeholder"
    :disabled="props.disabled"
    :readonly="props.readonly"
    :rows="props.rows"
    :aria-invalid="props.invalid || undefined"
    :class="
      cn(
        'flex w-full rounded-md border bg-[var(--jl-card)] px-3 py-2 text-sm text-[var(--jl-text)] placeholder:text-[var(--jl-text-subtle)] focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50',
        props.invalid
          ? 'border-[var(--jl-accent)] focus-visible:ring-[var(--jl-accent)]'
          : 'border-[var(--jl-border-strong)] focus-visible:ring-[var(--jl-ring)]',
        props.class,
      )
    "
    @input="onInput"
  />
</template>
