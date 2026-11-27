<script setup lang="ts">
import { ref } from 'vue'
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
} from 'reka-ui'
import { FileText, Info, X } from 'lucide-vue-next'

interface Props {
  open: boolean
  title: string
  subtitle?: string
  pdfUrl?: string | null
  pdfLoading?: boolean
  pdfError?: string | null
  wide?: boolean
  sideBySide?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  subtitle: undefined,
  pdfUrl: null,
  pdfLoading: false,
  pdfError: null,
  wide: false,
  sideBySide: false,
})

const emit = defineEmits<{
  'update:open': [value: boolean]
  'preview-pdf': []
}>()

const { t } = useI18n()
const activeTab = ref<'metadata' | 'document'>('metadata')
</script>

<template>
  <DialogRoot :open="props.open" @update:open="emit('update:open', $event)">
    <DialogPortal>
      <DialogOverlay
        class="fixed inset-0 z-40 bg-slate-950/40 transition-opacity"
      />
      <DialogContent
        class="fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l border-[var(--jl-border)] bg-[var(--jl-card)] text-[var(--jl-text)] focus:outline-none"
        :class="props.wide || props.sideBySide ? 'max-w-5xl' : 'max-w-2xl'"
      >
        <div
          class="flex items-start justify-between gap-4 border-b border-[var(--jl-border)] px-6 py-4"
        >
          <div class="min-w-0">
            <DialogTitle class="truncate text-base font-semibold">
              {{ props.title }}
            </DialogTitle>
            <DialogDescription
              v-if="props.subtitle"
              class="mt-0.5 truncate text-xs text-[var(--jl-text-subtle)]"
            >
              {{ props.subtitle }}
            </DialogDescription>
          </div>
          <div class="flex items-center gap-2">
            <slot name="header-actions" />
            <DialogClose
              class="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--jl-border)] text-[var(--jl-text-muted)] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              :aria-label="t('drawer.close')"
            >
              <X class="h-4 w-4" />
            </DialogClose>
          </div>
        </div>

        <div
          v-if="!props.sideBySide"
          class="flex items-center gap-1 border-b border-[var(--jl-border)] px-6 py-2"
        >
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer"
            :class="
              activeTab === 'metadata'
                ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                : 'text-[var(--jl-text-muted)] hover:bg-slate-100 dark:hover:bg-slate-800'
            "
            @click="activeTab = 'metadata'"
          >
            <Info class="h-3.5 w-3.5" />
            {{ t('drawer.metadataTab') }}
          </button>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer"
            :class="
              activeTab === 'document'
                ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                : 'text-[var(--jl-text-muted)] hover:bg-slate-100 dark:hover:bg-slate-800'
            "
            @click="activeTab = 'document'"
          >
            <FileText class="h-3.5 w-3.5" />
            {{ t('drawer.documentTab') }}
          </button>
        </div>

        <div v-if="props.sideBySide" class="flex-1 overflow-y-auto p-6">
          <div class="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div class="space-y-4 lg:col-span-6">
              <slot name="metadata" />
            </div>
            <div class="flex flex-col gap-4 lg:col-span-6">
              <slot name="document">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs text-[var(--jl-text-subtle)]">
                    {{ props.pdfUrl ? t('drawer.pdfReady') : t('drawer.pdfEmpty') }}
                  </span>
                  <UiButton
                    size="sm"
                    variant="outline"
                    :disabled="props.pdfLoading"
                    @click="emit('preview-pdf')"
                  >
                    <FileText class="h-3.5 w-3.5" />
                    {{ props.pdfLoading ? t('drawer.generatingPdf') : t('drawer.previewPdf') }}
                  </UiButton>
                </div>
                <iframe
                  v-if="props.pdfUrl"
                  :src="props.pdfUrl"
                  title="Document Preview"
                  class="min-h-[480px] w-full flex-1 rounded-md border border-[var(--jl-border)] bg-white"
                />
              </slot>
            </div>
          </div>
        </div>

        <div v-else class="flex-1 overflow-y-auto p-6">
          <div v-if="activeTab === 'metadata'" class="space-y-4">
            <slot name="metadata" />
          </div>

          <div v-else class="flex h-full flex-col gap-4">
            <slot name="document">
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs text-[var(--jl-text-subtle)]">
                  {{
                    props.pdfUrl
                      ? t('drawer.pdfReady')
                      : t('drawer.pdfEmpty')
                  }}
                </span>
                <UiButton
                  size="sm"
                  variant="outline"
                  :disabled="props.pdfLoading"
                  @click="emit('preview-pdf')"
                >
                  <FileText class="h-3.5 w-3.5" />
                  {{
                    props.pdfLoading
                      ? t('drawer.generatingPdf')
                      : t('drawer.previewPdf')
                  }}
                </UiButton>
              </div>

              <div
                v-if="props.pdfError"
                class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
              >
                {{ props.pdfError }}
              </div>

              <iframe
                v-if="props.pdfUrl"
                :src="props.pdfUrl"
                title="Khmer PDF Preview"
                class="min-h-[460px] w-full flex-1 rounded-md border border-[var(--jl-border)] bg-white"
              />
              <div
                v-else
                class="flex min-h-[320px] flex-1 items-center justify-center rounded-md border border-dashed border-[var(--jl-border)] bg-[var(--jl-surface)] p-6 text-center text-xs text-[var(--jl-text-subtle)]"
              >
                {{ t('drawer.pdfEmpty') }}
              </div>
            </slot>
          </div>
        </div>

        <div
          v-if="$slots.footer"
          class="border-t border-[var(--jl-border)] bg-[var(--jl-surface)] px-6 py-3"
        >
          <slot name="footer" />
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
