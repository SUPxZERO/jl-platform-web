<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { Languages, Lock, Moon, ShieldCheck, Sun } from 'lucide-vue-next'
import { useAppStore } from '~/stores/app'
import { useLocaleSwitcher } from '~/composables/useLocaleShortcut'
import { useApiClient } from '~/composables/useApiClient'

definePageMeta({
  layout: 'auth',
})

const router = useRouter()
const appStore = useAppStore()
const api = useApiClient()
const { t, locale } = useI18n()
const { toggleLocale } = useLocaleSwitcher()

const step = ref<'credentials' | 'totp'>('credentials')
const email = ref('')
const password = ref('')
const totpCode = ref('')
const twoFactorToken = ref('')
const pending = ref(false)
const errorMessage = ref<string | null>(null)

async function handleCredentialsSubmit(): Promise<void> {
  errorMessage.value = null
  pending.value = true
  try {
    const { data, error } = await api.POST('/api/v1/auth/login', {
      body: {
        email: email.value.trim(),
        password: password.value,
      },
    })

    if (error || !data) {
      errorMessage.value = error?.error.message ?? t('auth.errorGeneric')
      return
    }

    if (data.requiresTwoFactor && data.twoFactorToken) {
      twoFactorToken.value = data.twoFactorToken
      step.value = 'totp'
      return
    }

    appStore.setCompanyProfile({
      id: data.company.id,
      name: data.company.name,
      legalName: data.company.legal_name,
      accentColor: data.company.accent_color,
      baseCurrency: 'USD',
    })
    appStore.setUser({
      id: data.user.id,
      email: data.user.email,
      name: data.user.name,
      role: data.membership.role,
      twoFactorEnabled: data.user.totp_enabled,
      preferredLocale: data.user.preferred_locale,
    })

    await router.push('/')
  } catch {
    errorMessage.value = t('auth.errorGeneric')
  } finally {
    pending.value = false
  }
}

async function handleTotpSubmit(): Promise<void> {
  errorMessage.value = null
  pending.value = true
  try {
    const { data, error } = await api.POST('/api/v1/auth/verify-2fa', {
      body: {
        twoFactorToken: twoFactorToken.value,
        code: totpCode.value.trim(),
      },
    })

    if (error || !data) {
      errorMessage.value = error?.error.message ?? t('auth.errorTotp')
      return
    }

    appStore.setCompanyProfile({
      id: data.company.id,
      name: data.company.name,
      legalName: data.company.legal_name,
      accentColor: data.company.accent_color,
      baseCurrency: 'USD',
    })
    appStore.setUser({
      id: data.user.id,
      email: data.user.email,
      name: data.user.name,
      role: data.membership.role,
      twoFactorEnabled: data.user.totp_enabled,
      preferredLocale: data.user.preferred_locale,
    })

    await router.push('/')
  } catch {
    errorMessage.value = t('auth.errorTotp')
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <div class="flex min-h-screen flex-col justify-between px-4 py-8">
    <div class="mx-auto flex w-full max-w-md items-center justify-end gap-2">
      <UiButton variant="outline" size="sm" @click="toggleLocale()">
        <Languages class="h-3.5 w-3.5" />
        <span class="uppercase font-semibold">{{ locale }}</span>
      </UiButton>
      <UiButton
        variant="outline"
        size="icon"
        :aria-label="t('header.themeToggle')"
        @click="appStore.toggleTheme()"
      >
        <Sun v-if="appStore.theme === 'dark'" class="h-4 w-4" />
        <Moon v-else class="h-4 w-4" />
      </UiButton>
    </div>

    <div class="mx-auto w-full max-w-md">
      <div class="jl-card rounded-lg p-6 sm:p-8">
        <div class="mb-6 flex items-center gap-3">
          <span
            class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[var(--jl-accent)] text-sm font-bold text-white"
          >
            JL
          </span>
          <div>
            <h1 class="text-lg font-semibold text-[var(--jl-text)]">
              {{ step === 'credentials' ? t('auth.title') : t('auth.totpTitle') }}
            </h1>
            <p class="text-xs text-[var(--jl-text-subtle)]">
              {{
                step === 'credentials'
                  ? t('auth.subtitle')
                  : t('auth.totpSubtitle')
              }}
            </p>
          </div>
        </div>

        <div
          v-if="errorMessage"
          class="mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
        >
          {{ errorMessage }}
        </div>

        <form
          v-if="step === 'credentials'"
          class="space-y-4"
          @submit.prevent="handleCredentialsSubmit"
        >
          <div class="space-y-1.5">
            <label
              for="login-email"
              class="block text-xs font-medium text-[var(--jl-text-muted)]"
            >
              {{ t('auth.emailLabel') }}
            </label>
            <UiInput
              id="login-email"
              v-model="email"
              type="email"
              autocomplete="email"
              :placeholder="t('auth.emailPlaceholder')"
            />
          </div>

          <div class="space-y-1.5">
            <label
              for="login-password"
              class="block text-xs font-medium text-[var(--jl-text-muted)]"
            >
              {{ t('auth.passwordLabel') }}
            </label>
            <UiInput
              id="login-password"
              v-model="password"
              type="password"
              autocomplete="current-password"
              :placeholder="t('auth.passwordPlaceholder')"
            />
          </div>

          <UiButton type="submit" class="w-full" :disabled="pending">
            <Lock class="h-3.5 w-3.5" />
            {{ pending ? t('auth.signingIn') : t('auth.signInButton') }}
          </UiButton>
        </form>

        <form v-else class="space-y-4" @submit.prevent="handleTotpSubmit">
          <div class="space-y-1.5">
            <label
              for="totp-code"
              class="block text-xs font-medium text-[var(--jl-text-muted)]"
            >
              {{ t('auth.totpLabel') }}
            </label>
            <UiInput
              id="totp-code"
              v-model="totpCode"
              type="text"
              autocomplete="one-time-code"
              class="font-mono tracking-widest tabular-nums"
              :placeholder="t('auth.totpPlaceholder')"
            />
          </div>

          <UiButton type="submit" class="w-full" :disabled="pending">
            <ShieldCheck class="h-3.5 w-3.5" />
            {{ pending ? t('auth.verifyingTotp') : t('auth.verifyTotpButton') }}
          </UiButton>

          <UiButton
            type="button"
            variant="ghost"
            class="w-full"
            @click="step = 'credentials'"
          >
            {{ t('auth.backToLogin') }}
          </UiButton>
        </form>

        <div
          class="mt-6 flex items-center gap-1.5 border-t border-[var(--jl-border)] pt-4 text-xs text-[var(--jl-text-subtle)]"
        >
          <ShieldCheck class="h-3.5 w-3.5 text-[var(--jl-gold)]" />
          <span>{{ t('auth.sessionCookieHint') }}</span>
        </div>
      </div>
    </div>

    <div class="text-center text-xs text-[var(--jl-text-subtle)]">
      {{ appStore.activeCompany.name }} · {{ appStore.activeCompany.legalName }}
    </div>
  </div>
</template>
