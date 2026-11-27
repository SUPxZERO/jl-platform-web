<script setup lang="ts">
import { computed } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { useAppStore } from '~/stores/app'
import {
  useApiClient,
  type CustomFieldDefinition,
  type PaginatedCustomFieldDefinitions,
} from '~/composables/useApiClient'

interface Props {
  entityType: string
  modelValue?: Record<string, unknown> | null
  readonly?: boolean
  includeDrafts?: boolean
  overrideFields?: CustomFieldDefinition[]
}

const props = withDefaults(defineProps<Props>(), {
  modelValue: () => ({}),
  readonly: false,
  includeDrafts: false,
  overrideFields: undefined,
})

const emit = defineEmits<{
  'update:modelValue': [value: Record<string, unknown>]
}>()

const { t } = useI18n()
const appStore = useAppStore()
const api = useApiClient()

const fieldsQuery = useQuery<PaginatedCustomFieldDefinitions>({
  queryKey: [
    'dynamic-custom-fields',
    () => props.entityType,
    () => props.includeDrafts,
    () => appStore.activeCompanyId,
  ],
  enabled: () => !props.overrideFields && Boolean(props.entityType),
  queryFn: async () => {
    const { data, error } = await api.GET('/api/v1/admin/custom-fields', {
      params: {
        query: {
          entity_type: props.entityType,
          tab: props.includeDrafts ? 'all' : 'PUBLISHED',
          pageSize: 100,
          sortBy: 'sort_order',
          sortDir: 'asc',
        },
      },
    })
    if (error || !data) {
      return {
        data: [],
        meta: { page: 1, pageSize: 100, total: 0, totalPages: 1, tabCounts: {}, aggregates: {} },
      }
    }
    return data
  },
})

const fields = computed<CustomFieldDefinition[]>(() => {
  const list = props.overrideFields ?? fieldsQuery.data.value?.data ?? []
  return [...list].sort((a, b) => a.sort_order - b.sort_order)
})

function extractSelectOptions(field: CustomFieldDefinition): string[] {
  const raw = field.options_json
  if (Array.isArray(raw)) {
    return raw.map((item) => String(item))
  }
  if (raw && typeof raw === 'object' && 'options' in raw && Array.isArray((raw as { options?: unknown }).options)) {
    return ((raw as { options: unknown[] }).options).map((item) => String(item))
  }
  return []
}

function readValue(key: string): unknown {
  return props.modelValue?.[key]
}

function readStringValue(key: string): string {
  const val = readValue(key)
  if (val === undefined || val === null) return ''
  return String(val)
}

function readBooleanValue(key: string): boolean {
  return Boolean(readValue(key))
}

function readMultiValue(key: string): string[] {
  const val = readValue(key)
  return Array.isArray(val) ? val.map((v) => String(v)) : []
}

function updateField(key: string, nextVal: unknown): void {
  const current: Record<string, unknown> = { ...(props.modelValue ?? {}) }
  if (nextVal === '' || nextVal === undefined || nextVal === null) {
    delete current[key]
  } else {
    current[key] = nextVal
  }
  emit('update:modelValue', current)
}

function toggleMultiOption(key: string, opt: string): void {
  const current = new Set(readMultiValue(key))
  if (current.has(opt)) {
    current.delete(opt)
  } else {
    current.add(opt)
  }
  updateField(key, Array.from(current))
}

function formatReadonlyValue(field: CustomFieldDefinition): string {
  const val = readValue(field.field_key)
  if (val === undefined || val === null || val === '') return '—'
  if (field.field_type === 'BOOLEAN') {
    return val ? t('workspaces.adminStudio.yes') : t('workspaces.adminStudio.no')
  }
  if (Array.isArray(val)) {
    return val.join(', ')
  }
  return String(val)
}
</script>

<template>
  <div v-if="fields.length > 0" class="space-y-3">
    <div class="text-[11px] font-semibold uppercase tracking-wider text-[var(--jl-text-subtle)]">
      {{ t('adminStudio.customFields.dynamicSectionTitle') }}
    </div>

    <dl
      v-if="props.readonly"
      class="divide-y divide-[var(--jl-border)] rounded-md border border-[var(--jl-border)]"
    >
      <div
        v-for="field in fields"
        :key="field.id"
        class="flex items-center justify-between gap-4 px-4 py-2 text-xs"
      >
        <dt class="text-[var(--jl-text-subtle)]">
          {{ field.label }}
        </dt>
        <dd class="font-medium text-[var(--jl-text)] tabular-nums">
          {{ formatReadonlyValue(field) }}
        </dd>
      </div>
    </dl>

    <div v-else class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div
        v-for="field in fields"
        :key="field.id"
        class="space-y-1"
        :class="field.field_type === 'TEXTAREA' ? 'sm:col-span-2' : ''"
      >
        <label class="flex items-center gap-1.5 text-xs font-medium text-[var(--jl-text-muted)]">
          <span>{{ field.label }}</span>
          <span v-if="field.is_required" class="text-red-600">*</span>
          <UiBadge v-if="field.status === 'DRAFT'" variant="warning">
            {{ t('adminStudio.customFields.draft') }}
          </UiBadge>
        </label>

        <textarea
          v-if="field.field_type === 'TEXTAREA'"
          rows="2"
          :value="readStringValue(field.field_key)"
          class="w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 py-1.5 text-sm text-[var(--jl-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--jl-ring)]"
          @input="updateField(field.field_key, ($event.target as HTMLTextAreaElement).value)"
        />

        <label
          v-else-if="field.field_type === 'BOOLEAN'"
          class="inline-flex h-9 items-center gap-2 rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-xs text-[var(--jl-text)] cursor-pointer"
        >
          <input
            type="checkbox"
            :checked="readBooleanValue(field.field_key)"
            class="h-4 w-4 accent-[var(--jl-accent)]"
            @change="updateField(field.field_key, ($event.target as HTMLInputElement).checked)"
          />
          <span>{{ field.label }}</span>
        </label>

        <select
          v-else-if="field.field_type === 'SELECT'"
          :value="readStringValue(field.field_key)"
          class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm text-[var(--jl-text)]"
          @change="updateField(field.field_key, ($event.target as HTMLSelectElement).value)"
        >
          <option value="">—</option>
          <option
            v-for="opt in extractSelectOptions(field)"
            :key="opt"
            :value="opt"
          >
            {{ opt }}
          </option>
        </select>

        <div
          v-else-if="field.field_type === 'MULTI_SELECT'"
          class="flex flex-wrap gap-1.5 rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] p-2"
        >
          <button
            v-for="opt in extractSelectOptions(field)"
            :key="opt"
            type="button"
            class="rounded border px-2 py-0.5 text-xs transition-colors cursor-pointer"
            :class="
              readMultiValue(field.field_key).includes(opt)
                ? 'border-[var(--jl-accent)] bg-[var(--jl-accent)]/10 text-[var(--jl-accent)]'
                : 'border-[var(--jl-border)] text-[var(--jl-text-muted)]'
            "
            @click="toggleMultiOption(field.field_key, opt)"
          >
            {{ opt }}
          </button>
        </div>

        <input
          v-else-if="field.field_type === 'DATE'"
          type="date"
          :value="readStringValue(field.field_key)"
          class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm text-[var(--jl-text)]"
          @input="updateField(field.field_key, ($event.target as HTMLInputElement).value)"
        />

        <input
          v-else-if="field.field_type === 'NUMBER' || field.field_type === 'DECIMAL'"
          type="number"
          :step="field.field_type === 'DECIMAL' ? '0.01' : '1'"
          :value="readStringValue(field.field_key)"
          class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm font-mono tabular-nums text-[var(--jl-text)]"
          @input="updateField(field.field_key, ($event.target as HTMLInputElement).value)"
        />

        <UiInput
          v-else
          :type="field.field_type === 'EMAIL' ? 'email' : field.field_type === 'URL' ? 'url' : 'text'"
          :model-value="readStringValue(field.field_key)"
          @update:model-value="updateField(field.field_key, $event)"
        />
      </div>
    </div>
  </div>
</template>
