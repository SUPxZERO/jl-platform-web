<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'
import { useLocaleSwitcher } from '~/composables/useLocaleShortcut'

const { toggleLocale } = useLocaleSwitcher()

function handleGlobalKeys(event: KeyboardEvent): void {
  if (event.altKey && (event.key === 'l' || event.key === 'L')) {
    event.preventDefault()
    void toggleLocale()
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleGlobalKeys)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleGlobalKeys)
})
</script>

<template>
  <div class="min-h-screen bg-[var(--jl-surface)] text-[var(--jl-text)]">
    <slot />
  </div>
</template>
