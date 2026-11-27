<script setup lang="ts">
import { onMounted } from 'vue'
import { useAppStore } from '~/stores/app'

const appStore = useAppStore()
const { locale } = useI18n()

onMounted(() => {
  appStore.initPreferences()
  if (typeof localStorage !== 'undefined') {
    const savedLocale = localStorage.getItem('jl_locale')
    if (savedLocale === 'km' || savedLocale === 'en') {
      locale.value = savedLocale
    }
  }
  if (typeof document !== 'undefined') {
    document.documentElement.lang = locale.value === 'km' ? 'km' : 'en'
  }
})
</script>

<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>
