import tailwindcss from '@tailwindcss/vite'

export default defineNuxtConfig({
  compatibilityDate: '2025-02-01',
  future: {
    compatibilityVersion: 4,
  },
  devtools: { enabled: false },
  ssr: false,
  modules: ['@pinia/nuxt', '@nuxtjs/i18n'],
  css: [
    '@fontsource/inter/400.css',
    '@fontsource/inter/500.css',
    '@fontsource/inter/600.css',
    '@fontsource/inter/700.css',
    '@fontsource/noto-sans-khmer/400.css',
    '@fontsource/noto-sans-khmer/500.css',
    '@fontsource/noto-sans-khmer/600.css',
    '@fontsource/noto-sans-khmer/700.css',
    '~/assets/css/main.css',
  ],
  vite: {
    plugins: [tailwindcss()],
  },
  typescript: {
    strict: true,
    shim: false,
  },
  i18n: {
    locales: [
      { code: 'km', language: 'km-KH', name: 'ខ្មែរ', file: 'km.json' },
      { code: 'en', language: 'en-US', name: 'English', file: 'en.json' },
    ],
    defaultLocale: 'km',
    strategy: 'no_prefix',
    restructureDir: 'i18n',
    langDir: '.',
    detectBrowserLanguage: false,
    bundle: {
      optimizeTranslationDirective: false,
    },
  },
  runtimeConfig: {
    public: {
      apiBaseUrl: process.env.NUXT_PUBLIC_API_BASE_URL || 'http://localhost:3001',
    },
  },
  nitro: {
    devProxy: {
      '/api': {
        target: 'http://localhost:3001/api',
        changeOrigin: true,
      },
    },
  },
  app: {
    head: {
      title: 'សិប្បកម្ម JL — Operations & Finance Platform',
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      ],
    },
  },
})
