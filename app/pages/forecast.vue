<script setup lang="ts">
const { t } = useI18n()
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-xl font-semibold tracking-tight text-[var(--jl-text)]">
        {{ t('forecast.title') }}
      </h1>
      <p class="mt-1 text-sm text-[var(--jl-text-muted)]">
        {{ t('forecast.subtitle') }}
      </p>
    </div>

    <FinanceCashFlowForecastPanel />
  </div>
</template>
