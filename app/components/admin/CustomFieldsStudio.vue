<script setup lang="ts">
import { computed, ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Eye,
  GripVertical,
  Plus,
  Trash2,
  Upload,
} from 'lucide-vue-next'
import { useAppStore } from '~/stores/app'
import {
  extractApiError,
  useApiClient,
  type CreateCustomFieldDefinitionRequest,
  type CustomFieldDefinition,
  type PaginatedCustomFieldDefinitions,
} from '~/composables/useApiClient'

const ENTITY_TYPES = [
  'PAYMENT_REQUEST',
  'PROJECT',
  'PROJECT_ACTIVITY',
  'HARDWARE_ASSET',
  'SAAS_SUBSCRIPTION',
  'DOMAIN_SSL',
  'IT_TICKET',
] as const

const FIELD_TYPES: CreateCustomFieldDefinitionRequest['field_type'][] = [
  'TEXT',
  'TEXTAREA',
  'NUMBER',
  'DECIMAL',
  'BOOLEAN',
  'DATE',
  'SELECT',
  'MULTI_SELECT',
  'EMAIL',
  'URL',
]

const { t } = useI18n()
const appStore = useAppStore()
const api = useApiClient()

const selectedEntity = ref<string>('PAYMENT_REQUEST')
const showCreate = ref(false)
const busy = ref(false)
const errorMsg = ref<string | null>(null)
const successMsg = ref<string | null>(null)

const previewOpen = ref(false)
const previewIncludeDrafts = ref(true)
const previewValues = ref<Record<string, unknown>>({})

const draggingId = ref<string | null>(null)

const fieldsQuery = useQuery<PaginatedCustomFieldDefinitions>({
  queryKey: ['admin-custom-fields', selectedEntity, () => appStore.activeCompanyId],
  queryFn: async () => {
    const { data, error } = await api.GET('/api/v1/admin/custom-fields', {
      params: {
        query: {
          entity_type: selectedEntity.value,
          tab: 'all',
          pageSize: 100,
          sortBy: 'sort_order',
          sortDir: 'asc',
        },
      },
    })
    if (error || !data) {
      throw new Error(extractApiError(error, t('table.error')).message)
    }
    return data
  },
})

const orderedFields = computed<CustomFieldDefinition[]>(() =>
  [...(fieldsQuery.data.value?.data ?? [])].sort((a, b) => a.sort_order - b.sort_order),
)

const previewFields = computed<CustomFieldDefinition[]>(() =>
  previewIncludeDrafts.value
    ? orderedFields.value
    : orderedFields.value.filter((f) => f.status === 'PUBLISHED'),
)

const newField = ref({
  field_key: '',
  label: '',
  field_type: 'TEXT' as CreateCustomFieldDefinitionRequest['field_type'],
  is_required: false,
  options_csv: '',
  status: 'DRAFT' as NonNullable<CreateCustomFieldDefinitionRequest['status']>,
})

async function handleCreateField(): Promise<void> {
  errorMsg.value = null
  successMsg.value = null
  if (!newField.value.field_key.trim() || !newField.value.label.trim()) {
    errorMsg.value = t('adminStudio.customFields.errors.required')
    return
  }

  const needsOptions =
    newField.value.field_type === 'SELECT' || newField.value.field_type === 'MULTI_SELECT'
  const optionsArray = needsOptions
    ? newField.value.options_csv
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s.length > 0)
    : undefined

  busy.value = true
  try {
    const { error } = await api.POST('/api/v1/admin/custom-fields', {
      body: {
        entity_type: selectedEntity.value,
        field_key: newField.value.field_key.trim().toLowerCase().replace(/\s+/g, '_'),
        label: newField.value.label.trim(),
        field_type: newField.value.field_type,
        is_required: newField.value.is_required,
        options_json: optionsArray,
        sort_order: orderedFields.value.length + 1,
        status: newField.value.status,
      },
    })
    if (error) {
      errorMsg.value = extractApiError(error, t('table.error')).message
      return
    }
    newField.value.field_key = ''
    newField.value.label = ''
    newField.value.options_csv = ''
    showCreate.value = false
    successMsg.value = t('adminStudio.customFields.messages.created')
    await fieldsQuery.refetch()
  } finally {
    busy.value = false
  }
}

async function persistOrder(nextIds: string[]): Promise<void> {
  busy.value = true
  errorMsg.value = null
  try {
    const { error } = await api.POST('/api/v1/admin/custom-fields/reorder', {
      body: {
        entity_type: selectedEntity.value,
        ordered_ids: nextIds,
      },
    })
    if (error) {
      errorMsg.value = extractApiError(error, t('table.error')).message
      return
    }
    successMsg.value = t('adminStudio.customFields.messages.reordered')
    await fieldsQuery.refetch()
  } finally {
    busy.value = false
  }
}

async function moveField(index: number, delta: -1 | 1): Promise<void> {
  const list = [...orderedFields.value]
  const targetIdx = index + delta
  if (targetIdx < 0 || targetIdx >= list.length) return
  const [moved] = list.splice(index, 1)
  if (!moved) return
  list.splice(targetIdx, 0, moved)
  await persistOrder(list.map((f) => f.id))
}

async function handleDrop(targetId: string): Promise<void> {
  if (!draggingId.value || draggingId.value === targetId) {
    draggingId.value = null
    return
  }
  const list = [...orderedFields.value]
  const fromIdx = list.findIndex((f) => f.id === draggingId.value)
  const toIdx = list.findIndex((f) => f.id === targetId)
  draggingId.value = null
  if (fromIdx < 0 || toIdx < 0) return
  const [moved] = list.splice(fromIdx, 1)
  if (!moved) return
  list.splice(toIdx, 0, moved)
  await persistOrder(list.map((f) => f.id))
}

async function togglePublish(field: CustomFieldDefinition): Promise<void> {
  busy.value = true
  errorMsg.value = null
  try {
    const endpoint =
      field.status === 'PUBLISHED'
        ? '/api/v1/admin/custom-fields/{id}/unpublish'
        : '/api/v1/admin/custom-fields/{id}/publish'
    const { error } = await api.POST(endpoint, {
      params: { path: { id: field.id } },
    })
    if (error) {
      errorMsg.value = extractApiError(error, t('table.error')).message
      return
    }
    await fieldsQuery.refetch()
  } finally {
    busy.value = false
  }
}

async function handleDeleteField(id: string): Promise<void> {
  busy.value = true
  errorMsg.value = null
  try {
    const { error } = await api.DELETE('/api/v1/admin/custom-fields/{id}', {
      params: { path: { id } },
    })
    if (error) {
      errorMsg.value = extractApiError(error, t('table.error')).message
      return
    }
    await fieldsQuery.refetch()
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section class="jl-card rounded-lg p-5 space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--jl-border)] pb-3">
      <div>
        <h2 class="text-sm font-semibold text-[var(--jl-text)]">
          {{ t('adminStudio.customFields.title') }}
        </h2>
        <p class="text-xs text-[var(--jl-text-subtle)]">
          {{ t('adminStudio.customFields.subtitle') }}
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <select
          v-model="selectedEntity"
          class="h-8 rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-2.5 text-xs font-medium"
        >
          <option v-for="ent in ENTITY_TYPES" :key="ent" :value="ent">
            {{ ent }}
          </option>
        </select>

        <UiButton size="sm" variant="outline" @click="previewOpen = true">
          <Eye class="h-3.5 w-3.5" />
          {{ t('adminStudio.customFields.livePreview') }}
        </UiButton>

        <UiButton size="sm" variant="default" @click="showCreate = !showCreate">
          <Plus class="h-3.5 w-3.5" />
          {{ t('adminStudio.customFields.addField') }}
        </UiButton>
      </div>
    </div>

    <div
      v-if="errorMsg"
      class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
    >
      {{ errorMsg }}
    </div>

    <div
      v-if="successMsg"
      class="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
    >
      <CheckCircle2 class="h-4 w-4 shrink-0" />
      <span>{{ successMsg }}</span>
    </div>

    <!-- Inline Create Field -->
    <form
      v-if="showCreate"
      class="rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] p-4 space-y-3"
      @submit.prevent="handleCreateField"
    >
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">
            {{ t('adminStudio.customFields.fieldKey') }}
          </label>
          <UiInput v-model="newField.field_key" placeholder="warranty_vendor_tier" class="font-mono" />
        </div>
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">
            {{ t('adminStudio.customFields.label') }}
          </label>
          <UiInput v-model="newField.label" placeholder="Vendor Support Tier" />
        </div>
        <div class="space-y-1">
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">
            {{ t('adminStudio.customFields.fieldType') }}
          </label>
          <select v-model="newField.field_type" class="flex h-9 w-full rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 text-sm">
            <option v-for="ft in FIELD_TYPES" :key="ft" :value="ft">{{ ft }}</option>
          </select>
        </div>
        <div
          v-if="newField.field_type === 'SELECT' || newField.field_type === 'MULTI_SELECT'"
          class="space-y-1 sm:col-span-2"
        >
          <label class="block text-xs font-medium text-[var(--jl-text-muted)]">
            {{ t('adminStudio.customFields.optionsCsv') }}
          </label>
          <UiInput v-model="newField.options_csv" placeholder="Gold, Silver, Bronze" />
        </div>
        <div class="flex items-center gap-4 pt-4">
          <label class="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
            <input v-model="newField.is_required" type="checkbox" class="h-4 w-4 accent-[var(--jl-accent)]" />
            <span>{{ t('adminStudio.customFields.required') }}</span>
          </label>
          <select v-model="newField.status" class="h-8 rounded border border-[var(--jl-border)] bg-[var(--jl-card)] px-2 text-xs">
            <option value="DRAFT">DRAFT</option>
            <option value="PUBLISHED">PUBLISHED</option>
          </select>
        </div>
      </div>

      <div class="flex justify-end gap-2">
        <UiButton type="button" size="sm" variant="outline" @click="showCreate = false">
          {{ t('common.cancel') }}
        </UiButton>
        <UiButton type="submit" size="sm" :disabled="busy">
          {{ t('adminStudio.customFields.saveField') }}
        </UiButton>
      </div>
    </form>

    <!-- Drag-to-Reorder Form Field List -->
    <div class="divide-y divide-[var(--jl-border)] rounded-md border border-[var(--jl-border)]">
      <div
        v-if="fieldsQuery.isLoading.value"
        class="px-4 py-6 text-center text-xs text-[var(--jl-text-subtle)]"
      >
        {{ t('table.loading') }}
      </div>
      <div
        v-else-if="orderedFields.length === 0"
        class="px-4 py-6 text-center text-xs text-[var(--jl-text-subtle)]"
      >
        {{ t('adminStudio.customFields.empty') }}
      </div>

      <div
        v-for="(field, idx) in orderedFields"
        v-else
        :key="field.id"
        draggable="true"
        class="flex flex-wrap items-center justify-between gap-3 bg-[var(--jl-card)] px-3.5 py-2.5 text-xs hover:bg-[var(--jl-surface)]/60"
        @dragstart="draggingId = field.id"
        @dragover.prevent
        @drop.prevent="handleDrop(field.id)"
      >
        <div class="flex items-center gap-3 min-w-0">
          <GripVertical class="h-4 w-4 shrink-0 text-[var(--jl-text-subtle)] cursor-grab" />
          <span class="w-6 font-mono text-[11px] text-[var(--jl-text-subtle)] tabular-nums">
            #{{ idx + 1 }}
          </span>
          <div class="min-w-0">
            <div class="flex items-center gap-2">
              <span class="font-semibold text-[var(--jl-text)]">{{ field.label }}</span>
              <span class="font-mono text-[11px] text-[var(--jl-text-subtle)]">{{ field.field_key }}</span>
              <UiBadge variant="default">{{ field.field_type }}</UiBadge>
              <UiBadge v-if="field.is_required" variant="accent">*</UiBadge>
            </div>
          </div>
        </div>

        <div class="flex items-center gap-1.5">
          <UiBadge :variant="field.status === 'PUBLISHED' ? 'success' : 'warning'">
            {{ field.status }} · v{{ field.version }}
          </UiBadge>

          <UiButton
            size="sm"
            variant="outline"
            :disabled="busy || idx === 0"
            @click="moveField(idx, -1)"
          >
            <ArrowUp class="h-3 w-3" />
          </UiButton>
          <UiButton
            size="sm"
            variant="outline"
            :disabled="busy || idx === orderedFields.length - 1"
            @click="moveField(idx, 1)"
          >
            <ArrowDown class="h-3 w-3" />
          </UiButton>
          <UiButton size="sm" variant="outline" :disabled="busy" @click="togglePublish(field)">
            <Upload class="h-3 w-3" />
            {{
              field.status === 'PUBLISHED'
                ? t('adminStudio.customFields.unpublish')
                : t('adminStudio.customFields.publish')
            }}
          </UiButton>
          <UiButton size="sm" variant="ghost" :disabled="busy" @click="handleDeleteField(field.id)">
            <Trash2 class="h-3.5 w-3.5 text-red-600" />
          </UiButton>
        </div>
      </div>
    </div>

    <!-- Live Form Preview Drawer -->
    <UiSlideOverDrawer
      :open="previewOpen"
      :title="`${t('adminStudio.customFields.livePreview')} — ${selectedEntity}`"
      @update:open="previewOpen = $event"
    >
      <template #metadata>
        <div class="flex items-center justify-between rounded-md border border-[var(--jl-border)] bg-[var(--jl-surface)] px-3 py-2 text-xs">
          <span>{{ t('adminStudio.customFields.previewModeHint') }}</span>
          <label class="inline-flex items-center gap-2 font-medium cursor-pointer">
            <input v-model="previewIncludeDrafts" type="checkbox" class="h-4 w-4 accent-[var(--jl-accent)]" />
            <span>{{ t('adminStudio.customFields.includeDrafts') }}</span>
          </label>
        </div>

        <div v-if="previewFields.length === 0" class="py-8 text-center text-xs text-[var(--jl-text-subtle)]">
          {{ t('adminStudio.customFields.empty') }}
        </div>

        <DynamicCustomFields
          v-else
          v-model="previewValues"
          :entity-type="selectedEntity"
          :override-fields="previewFields"
        />
      </template>
    </UiSlideOverDrawer>
  </section>
</template>
