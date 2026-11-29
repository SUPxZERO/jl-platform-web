import { readonly, ref } from 'vue'

export type ToastVariant = 'default' | 'accent' | 'destructive'

export interface ToastOptions {
  title: string
  description?: string
  variant?: ToastVariant
  duration?: number
}

export interface ToastItem {
  id: string
  title: string
  description?: string
  variant: ToastVariant
  duration: number
}

const toasts = ref<ToastItem[]>([])
const timers = new Map<string, ReturnType<typeof setTimeout>>()
let counter = 0

function createId(): string {
  counter += 1
  return `jl-toast-${Date.now()}-${counter}`
}

export function useToast() {
  function dismiss(id: string): void {
    const timer = timers.get(id)
    if (timer) {
      clearTimeout(timer)
      timers.delete(id)
    }
    toasts.value = toasts.value.filter((item) => item.id !== id)
  }

  function clear(): void {
    for (const timer of timers.values()) {
      clearTimeout(timer)
    }
    timers.clear()
    toasts.value = []
  }

  function toast(options: ToastOptions): string {
    const id = createId()
    const duration = options.duration ?? 4500
    const item: ToastItem = {
      id,
      title: options.title,
      description: options.description,
      variant: options.variant ?? 'default',
      duration,
    }

    toasts.value = [...toasts.value, item]

    if (duration > 0) {
      const timer = setTimeout(() => {
        dismiss(id)
      }, duration)
      timers.set(id, timer)
    }

    return id
  }

  function success(title: string, description?: string): string {
    return toast({ title, description, variant: 'default' })
  }

  function error(title: string, description?: string): string {
    return toast({ title, description, variant: 'destructive' })
  }

  function info(title: string, description?: string): string {
    return toast({ title, description, variant: 'accent' })
  }

  return {
    toasts: readonly(toasts),
    toast,
    dismiss,
    clear,
    success,
    error,
    info,
  }
}
