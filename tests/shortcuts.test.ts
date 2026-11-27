import { describe, expect, it, vi } from 'vitest'
import {
  dispatchShortcutEvent,
  isEditableElement,
  resolveGlobalShortcut,
} from '../app/composables/useShortcuts'

describe('keyboard shortcuts composable', () => {
  it('resolves Cmd/Ctrl+K and Alt+L even inside editable elements', () => {
    const inputEl = { tagName: 'INPUT', isContentEditable: false } as unknown as EventTarget

    expect(
      resolveGlobalShortcut({
        key: 'k',
        metaKey: true,
        ctrlKey: false,
        altKey: false,
        shiftKey: false,
        target: inputEl,
      }),
    ).toBe('command-palette')

    expect(
      resolveGlobalShortcut({
        key: 'L',
        metaKey: false,
        ctrlKey: false,
        altKey: true,
        shiftKey: false,
        target: inputEl,
      }),
    ).toBe('toggle-locale')
  })

  it('ignores N, A, R when focus is inside an editable element or modal is open', () => {
    const textareaEl = { tagName: 'TEXTAREA', isContentEditable: false } as unknown as EventTarget
    const divEl = { tagName: 'DIV', isContentEditable: false } as unknown as EventTarget

    expect(isEditableElement(textareaEl)).toBe(true)
    expect(isEditableElement(divEl)).toBe(false)

    expect(
      resolveGlobalShortcut({
        key: 'n',
        metaKey: false,
        ctrlKey: false,
        altKey: false,
        shiftKey: false,
        target: textareaEl,
      }),
    ).toBeNull()

    expect(
      resolveGlobalShortcut(
        {
          key: 'a',
          metaKey: false,
          ctrlKey: false,
          altKey: false,
          shiftKey: false,
          target: divEl,
        },
        { modalOrPaletteOpen: true },
      ),
    ).toBeNull()
  })

  it('dispatches N, A, and R shortcuts when active and calls preventDefault', () => {
    const divEl = { tagName: 'DIV', isContentEditable: false } as unknown as EventTarget
    const onNewRequest = vi.fn()
    const onApprove = vi.fn()
    const onReject = vi.fn()

    const mkEvent = (key: string) =>
      ({
        key,
        metaKey: false,
        ctrlKey: false,
        altKey: false,
        shiftKey: false,
        target: divEl,
        preventDefault: vi.fn(),
      }) as unknown as KeyboardEvent

    const nEvt = mkEvent('N')
    expect(dispatchShortcutEvent(nEvt, { onNewRequest })).toBe('new-request')
    expect(onNewRequest).toHaveBeenCalledTimes(1)
    expect(nEvt.preventDefault).toHaveBeenCalledTimes(1)

    const aEvt = mkEvent('a')
    expect(dispatchShortcutEvent(aEvt, { onApprove })).toBe('approve')
    expect(onApprove).toHaveBeenCalledTimes(1)

    const rEvt = mkEvent('R')
    expect(dispatchShortcutEvent(rEvt, { onReject })).toBe('reject')
    expect(onReject).toHaveBeenCalledTimes(1)
  })
})
