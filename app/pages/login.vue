<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  Eye,
  EyeOff,
  Languages,
  Lock,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from 'lucide-vue-next'
import { useAppStore, type UserRole } from '~/stores/app'
import { useLocaleSwitcher } from '~/composables/useLocaleShortcut'
import {
  DEV_ROLE_PRESETS,
  postDevLogin,
  useApiClient,
} from '~/composables/useApiClient'

definePageMeta({
  layout: 'auth',
})

const isDev = import.meta.dev
const router = useRouter()
const appStore = useAppStore()
const api = useApiClient()
const { t, locale } = useI18n()
const { toggleLocale } = useLocaleSwitcher()

const step = ref<'credentials' | 'totp'>('credentials')
const email = ref('')
const password = ref('')
const showPassword = ref(false)
const totpCode = ref('')
const twoFactorToken = ref('')
const pending = ref(false)
const devLoginRole = ref<UserRole | null>(null)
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

    appStore.applyAuthSession(data)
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

    appStore.applyAuthSession(data)
    await router.push('/')
  } catch {
    errorMessage.value = t('auth.errorTotp')
  } finally {
    pending.value = false
  }
}

async function handleDevFastLogin(presetEmail: string, role: UserRole): Promise<void> {
  errorMessage.value = null
  devLoginRole.value = role
  try {
    const { data, error } = await postDevLogin({ email: presetEmail, role })
    if (error || !data) {
      errorMessage.value = error?.message ?? t('auth.errorGeneric')
      return
    }
    appStore.applyAuthSession(data)
    await router.push('/')
  } catch {
    errorMessage.value = t('auth.errorGeneric')
  } finally {
    devLoginRole.value = null
  }
}
</script>

<template>
  <div class="flex min-h-screen flex-col justify-between bg-[var(--jl-surface-muted)] px-4 py-8">
    <div class="mx-auto flex w-full max-w-4xl items-center justify-between gap-2">
      <div class="flex items-center gap-2 text-xs font-medium text-[var(--jl-text-muted)]">
        <span
          class="inline-flex h-6 w-6 items-center justify-center rounded bg-[var(--jl-accent)] text-[10px] font-bold text-white"
        >
          JL
        </span>
        <span>{{ appStore.activeCompany.name }}</span>
      </div>
      <UiButton variant="outline" size="sm" @click="toggleLocale()">
        <Languages class="h-3.5 w-3.5" />
        <span class="uppercase font-semibold">{{ locale }}</span>
      </UiButton>
    </div>

    <div
      class="mx-auto my-6 w-full"
      :class="isDev && step === 'credentials' ? 'max-w-4xl' : 'max-w-md'"
    >
      <div
        class="grid gap-6"
        :class="isDev && step === 'credentials' ? 'lg:grid-cols-12' : 'grid-cols-1'"
      >
        <div
          class="jl-card overflow-hidden rounded-xl shadow-sm"
          :class="isDev && step === 'credentials' ? 'lg:col-span-6' : ''"
        >
          <div class="h-1.5 w-full bg-[var(--jl-accent)]" />
          <div class="p-6 sm:p-8">
            <div class="mb-6 flex items-center gap-3.5">
              <span
                class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[var(--jl-accent)] text-sm font-bold text-white shadow-sm"
              >
                JL
              </span>
              <div class="min-w-0">
                <h1 class="text-lg font-semibold tracking-tight text-[var(--jl-text)]">
                  {{ step === 'credentials' ? t('auth.title') : t('auth.totpTitle') }}
                </h1>
                <p class="truncate text-xs text-[var(--jl-text-subtle)]">
                  {{
                    step === 'credentials'
                      ? t('auth.subtitle')
                      : t('auth.totpSubtitle')
                  }}
                </p>
              </div>
            </div>

            <UiAlert
              v-if="errorMessage"
              variant="destructive"
              class="mb-4"
              :description="errorMessage"
            />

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
                <div class="relative">
                  <UiInput
                    id="login-password"
                    v-model="password"
                    :type="showPassword ? 'text' : 'password'"
                    autocomplete="current-password"
                    class="pr-9"
                    :placeholder="t('auth.passwordPlaceholder')"
                  />
                  <button
                    type="button"
                    class="absolute inset-y-0 right-0 flex items-center px-2.5 text-[var(--jl-text-subtle)] hover:text-[var(--jl-text)] cursor-pointer"
                    :title="showPassword ? t('auth.hidePassword') : t('auth.showPassword')"
                    :aria-label="showPassword ? t('auth.hidePassword') : t('auth.showPassword')"
                    @click="showPassword = !showPassword"
                  >
                    <EyeOff v-if="showPassword" class="h-4 w-4" />
                    <Eye v-else class="h-4 w-4" />
                  </button>
                </div>
              </div>

              <UiButton type="submit" class="w-full" :disabled="pending || devLoginRole !== null">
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
              <ShieldCheck class="h-3.5 w-3.5 shrink-0 text-[var(--jl-accent)]" />
              <span>{{ t('auth.sessionCookieHint') }}</span>
            </div>
          </div>
        </div>

        <div
          v-if="isDev && step === 'credentials'"
          class="jl-card rounded-xl p-6 shadow-sm lg:col-span-6"
        >
          <div class="mb-4 flex items-start justify-between gap-2">
            <div>
              <div class="flex items-center gap-2">
                <Sparkles class="h-4 w-4 text-[var(--jl-accent)]" />
                <h2 class="text-sm font-semibold text-[var(--jl-text)]">
                  {{ t('auth.fastLoginTitle') }}
                </h2>
              </div>
              <p class="mt-1 text-xs text-[var(--jl-text-subtle)]">
                {{ t('auth.fastLoginSubtitle') }}
              </p>
            </div>
            <UiBadge variant="accent">
              {{ t('auth.fastLoginBadge') }}
            </UiBadge>
          </div>

          <div class="space-y-2.5">
            <button
              v-for="preset in DEV_ROLE_PRESETS"
              :key="preset.role"
              type="button"
              :disabled="pending || devLoginRole !== null"
              class="group flex w-full items-start justify-between gap-3 rounded-lg border border-[var(--jl-border)] bg-[var(--jl-surface)] px-3.5 py-2.5 text-left transition-colors hover:border-[var(--jl-accent)] hover:bg-[var(--jl-accent-soft)] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
              @click="handleDevFastLogin(preset.email, preset.role)"
            >
              <div class="min-w-0">
                <div class="flex items-center gap-2">
                  <span class="text-xs font-semibold text-[var(--jl-text)] group-hover:text-[var(--jl-accent)]">
                    {{ t(`auth.roles.${preset.role}.label`) }}
                  </span>
                  <span class="font-mono text-[11px] text-[var(--jl-text-subtle)]">
                    {{ preset.email }}
                  </span>
                </div>
                <p class="mt-0.5 text-[11px] text-[var(--jl-text-muted)]">
                  {{ t(`auth.roles.${preset.role}.summary`) }}
                </p>
              </div>
              <UserCheck
                class="mt-0.5 h-4 w-4 shrink-0 text-[var(--jl-text-subtle)] group-hover:text-[var(--jl-accent)]"
                :class="devLoginRole === preset.role ? 'animate-pulse text-[var(--jl-accent)]' : ''"
              />
            </button>
          </div>
        </div>
      </div>
    </div>

    <div class="text-center text-xs text-[var(--jl-text-subtle)]">
      {{ appStore.activeCompany.name }} · {{ appStore.activeCompany.legalName }}
    </div>
  </div>
</template>
