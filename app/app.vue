<script setup lang="ts">
import { onMounted } from 'vue'
import { useAppStore } from '~/stores/app'

const appStore = useAppStore()
const { locale, setLocale } = useI18n()

onMounted(async () => {
  appStore.initPreferences()
  void appStore.hydrateSession()
  if (typeof localStorage !== 'undefined') {
    const savedLocale = localStorage.getItem('jl_locale')
    if (savedLocale === 'km' || savedLocale === 'en') {
      if (locale.value !== savedLocale) {
        await setLocale(savedLocale)
      }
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
  <UiToaster />
</template>
