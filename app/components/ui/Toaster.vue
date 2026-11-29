<script setup lang="ts">
import { useToast } from '~/composables/useToast'

const { toasts, dismiss } = useToast()
</script>

<template>
  <div
    aria-live="polite"
    class="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-full max-w-sm flex-col gap-2"
  >
    <UiToast
      v-for="item in toasts"
      :id="item.id"
      :key="item.id"
      :title="item.title"
      :description="item.description"
      :variant="item.variant"
      @dismiss="dismiss"
    />
  </div>
</template>
