<script setup lang="ts">
import { ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { Eye, FileText, ImageIcon, UploadCloud } from 'lucide-vue-next'
import {
  extractApiError,
  useApiClient,
  type DocumentAttachment,
  type PaginatedDocuments,
} from '~/composables/useApiClient'

interface Props {
  entityType: string
  entityId: string
  docType?: string
  compact?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  docType: 'RECEIPT',
  compact: false,
})

const emit = defineEmits<{
  uploaded: [attachment: DocumentAttachment]
  preview: [payload: { attachment: DocumentAttachment; downloadUrl: string }]
}>()

const { t } = useI18n()
const api = useApiClient()

const isDragging = ref(false)
const uploading = ref(false)
const uploadError = ref<string | null>(null)
const uploadSuccess = ref<string | null>(null)
const fileInputRef = ref<HTMLInputElement | null>(null)

const docsQuery = useQuery<PaginatedDocuments>({
  queryKey: ['documents', () => props.entityType, () => props.entityId],
  enabled: () => Boolean(props.entityId),
  queryFn: async () => {
    const { data, error } = await api.GET('/api/v1/documents', {
      params: {
        query: {
          entity_type: props.entityType,
          entity_id: props.entityId,
          pageSize: 50,
        },
      },
    })
    if (error || !data) {
      throw new Error(extractApiError(error, t('table.error')).message)
    }
    return data
  },
})

async function uploadFile(file: File): Promise<void> {
  if (!props.entityId) return
  uploading.value = true
  uploadError.value = null
  uploadSuccess.value = null

  try {
    const mimeType = file.type || 'application/octet-stream'
    const { data: presignRes, error: presignErr } = await api.POST('/api/v1/documents/presign', {
      body: {
        entity_type: props.entityType,
        entity_id: props.entityId,
        doc_type: props.docType,
        file_name: file.name,
        mime_type: mimeType,
        size_bytes: file.size,
        mark_uploaded: false,
      },
    })

    if (presignErr || !presignRes) {
      throw new Error(extractApiError(presignErr, t('receipts.uploadFailed')).message)
    }

    const attachment = presignRes.data.attachment as DocumentAttachment

    if (presignRes.data.storageProvider === 'R2') {
      const putRes = await fetch(presignRes.data.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': mimeType },
        body: file,
      })
      if (!putRes.ok) {
        throw new Error(t('receipts.uploadFailed'))
      }
    }

    const { data: confirmRes, error: confirmErr } = await api.POST(
      '/api/v1/documents/{id}/confirm',
      {
        params: { path: { id: attachment.id } },
      },
    )
    if (confirmErr || !confirmRes) {
      throw new Error(extractApiError(confirmErr, t('receipts.uploadFailed')).message)
    }

    uploadSuccess.value = `${file.name} (${presignRes.data.storageProvider})`
    emit('uploaded', confirmRes.data)
    await docsQuery.refetch()
  } catch (err) {
    uploadError.value = err instanceof Error ? err.message : t('receipts.uploadFailed')
  } finally {
    uploading.value = false
  }
}

function handleFileInput(event: Event): void {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (file) {
    void uploadFile(file)
  }
  input.value = ''
}

function handleDrop(event: DragEvent): void {
  isDragging.value = false
  const file = event.dataTransfer?.files?.[0]
  if (file) {
    void uploadFile(file)
  }
}

async function openPreview(doc: DocumentAttachment): Promise<void> {
  uploadError.value = null
  try {
    const { data, error } = await api.GET('/api/v1/documents/{id}/download', {
      params: { path: { id: doc.id } },
    })
    if (error || !data) {
      throw new Error(extractApiError(error, t('receipts.previewFailed')).message)
    }
    emit('preview', {
      attachment: doc,
      downloadUrl: data.data.downloadUrl,
    })
  } catch (err) {
    uploadError.value = err instanceof Error ? err.message : t('receipts.previewFailed')
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
</script>

<template>
  <div class="space-y-3">
    <div
      class="rounded-md border border-dashed p-4 text-center transition-colors cursor-pointer"
      :class="
        isDragging
          ? 'border-[var(--jl-accent)] bg-[#B3202F]/5'
          : 'border-[var(--jl-border-strong)] bg-[var(--jl-surface)] hover:border-[var(--jl-accent)]'
      "
      @dragover.prevent="isDragging = true"
      @dragleave.prevent="isDragging = false"
      @drop.prevent="handleDrop"
      @click="fileInputRef?.click()"
    >
      <input
        ref="fileInputRef"
        type="file"
        accept=".pdf,image/*"
        class="hidden"
        @change="handleFileInput"
      />
      <UploadCloud class="mx-auto h-5 w-5 text-[var(--jl-text-muted)]" />
      <p class="mt-1.5 text-xs font-medium text-[var(--jl-text)]">
        {{ uploading ? t('receipts.uploading') : t('receipts.dropzoneTitle') }}
      </p>
      <p class="mt-0.5 text-[11px] text-[var(--jl-text-subtle)]">
        {{ t('receipts.dropzoneHint') }}
      </p>
    </div>

    <div
      v-if="uploadError"
      class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
    >
      {{ uploadError }}
    </div>

    <div
      v-if="uploadSuccess"
      class="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
    >
      {{ t('receipts.uploadedPrefix') }} {{ uploadSuccess }}
    </div>

    <div v-if="(docsQuery.data.value?.data ?? []).length > 0" class="space-y-1.5">
      <div
        v-for="doc in docsQuery.data.value?.data ?? []"
        :key="doc.id"
        class="flex items-center justify-between gap-2 rounded-md border border-[var(--jl-border)] bg-[var(--jl-card)] px-3 py-2 text-xs"
      >
        <div class="flex min-w-0 items-center gap-2">
          <ImageIcon
            v-if="doc.mime_type.startsWith('image/')"
            class="h-4 w-4 shrink-0 text-[var(--jl-text-muted)]"
          />
          <FileText v-else class="h-4 w-4 shrink-0 text-[var(--jl-text-muted)]" />
          <div class="min-w-0">
            <div class="truncate font-medium text-[var(--jl-text)]">
              {{ doc.file_name }}
            </div>
            <div class="text-[10px] text-[var(--jl-text-subtle)] tabular-nums">
              {{ doc.doc_type }} · {{ formatBytes(doc.size_bytes) }} · {{ doc.storage_provider }}
            </div>
          </div>
        </div>

        <UiButton size="sm" variant="outline" @click="openPreview(doc)">
          <Eye class="h-3.5 w-3.5" />
          {{ t('receipts.preview') }}
        </UiButton>
      </div>
    </div>
    <div
      v-else-if="!props.compact && !docsQuery.isLoading.value"
      class="text-xs text-[var(--jl-text-subtle)]"
    >
      {{ t('receipts.empty') }}
    </div>
  </div>
</template>
