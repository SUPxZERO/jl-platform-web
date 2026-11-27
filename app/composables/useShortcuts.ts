export interface ShortcutHandlers {
  onCommandPalette?: () => void
  onToggleLocale?: () => void
  onNewRequest?: () => void
  onApprove?: () => void
  onReject?: () => void
}

export function isEditableElement(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false
  const candidate = target as { tagName?: unknown; isContentEditable?: unknown }
  const tag = typeof candidate.tagName === 'string' ? candidate.tagName.toUpperCase() : ''
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true
  return candidate.isContentEditable === true
}

export type ShortcutAction =
  | 'command-palette'
  | 'toggle-locale'
  | 'new-request'
  | 'approve'
  | 'reject'
  | null

export function resolveGlobalShortcut(
  event: Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'target'>,
  options: { modalOrPaletteOpen?: boolean } = {},
): ShortcutAction {
  const key = event.key.toLowerCase()

  if ((event.metaKey || event.ctrlKey) && key === 'k') {
    return 'command-palette'
  }

  if (event.altKey && !event.metaKey && !event.ctrlKey && key === 'l') {
    return 'toggle-locale'
  }

  if (options.modalOrPaletteOpen || isEditableElement(event.target)) {
    return null
  }

  if (event.metaKey || event.ctrlKey || event.altKey) {
    return null
  }

  if (key === 'n') return 'new-request'
  if (key === 'a') return 'approve'
  if (key === 'r') return 'reject'

  return null
}

export function dispatchShortcutEvent(
  event: KeyboardEvent,
  handlers: ShortcutHandlers,
  options: { modalOrPaletteOpen?: boolean } = {},
): ShortcutAction {
  const action = resolveGlobalShortcut(event, options)
  if (!action) return null

  if (action === 'command-palette' && handlers.onCommandPalette) {
    event.preventDefault()
    handlers.onCommandPalette()
    return action
  }
  if (action === 'toggle-locale' && handlers.onToggleLocale) {
    event.preventDefault()
    handlers.onToggleLocale()
    return action
  }
  if (action === 'new-request' && handlers.onNewRequest) {
    event.preventDefault()
    handlers.onNewRequest()
    return action
  }
  if (action === 'approve' && handlers.onApprove) {
    event.preventDefault()
    handlers.onApprove()
    return action
  }
  if (action === 'reject' && handlers.onReject) {
    event.preventDefault()
    handlers.onReject()
    return action
  }

  return null
}
