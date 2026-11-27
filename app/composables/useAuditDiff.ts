export type JsonDiffKind = 'added' | 'removed' | 'changed' | 'unchanged'

export interface JsonDiffEntry {
  path: string
  kind: JsonDiffKind
  beforeValue: string | null
  afterValue: string | null
  isHighlightedField: boolean
}

export interface JsonDiffSummary {
  added: number
  removed: number
  changed: number
  unchanged: number
}

export interface JsonDiffResult {
  entries: JsonDiffEntry[]
  summary: JsonDiffSummary
}

const HIGHLIGHT_FIELD_PATTERN =
  /(amount|tax|total|subtotal|rate|budget|status|approv|limit|guardrail|currency|role|policy|totp|salary|retention|config|rule|fx|exchange)/i

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export function parseJsonPayload(value: unknown): unknown {
  if (value === null || value === undefined) return null
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!trimmed) return null
    try {
      return JSON.parse(trimmed) as unknown
    } catch {
      return value
    }
  }
  return value
}

export function formatDiffValue(value: unknown): string {
  if (value === null) return 'null'
  if (value === undefined) return ''
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  return JSON.stringify(value)
}

function flattenJsonLeaves(
  value: unknown,
  prefix = '',
  out: Map<string, unknown> = new Map(),
): Map<string, unknown> {
  if (value === null || value === undefined) {
    if (prefix) out.set(prefix, value)
    return out
  }

  if (Array.isArray(value)) {
    if (value.length === 0 && prefix) {
      out.set(prefix, [])
      return out
    }
    for (let i = 0; i < value.length; i += 1) {
      const nextPath = prefix ? `${prefix}[${i}]` : `[${i}]`
      flattenJsonLeaves(value[i], nextPath, out)
    }
    return out
  }

  if (isPlainObject(value)) {
    const keys = Object.keys(value).sort((a, b) => a.localeCompare(b))
    if (keys.length === 0 && prefix) {
      out.set(prefix, {})
      return out
    }
    for (const key of keys) {
      const nextPath = prefix ? `${prefix}.${key}` : key
      flattenJsonLeaves(value[key], nextPath, out)
    }
    return out
  }

  out.set(prefix || 'value', value)
  return out
}

export function computeJsonDiff(beforeInput: unknown, afterInput: unknown): JsonDiffResult {
  const beforeParsed = parseJsonPayload(beforeInput)
  const afterParsed = parseJsonPayload(afterInput)

  const beforeMap = beforeParsed === null ? new Map<string, unknown>() : flattenJsonLeaves(beforeParsed)
  const afterMap = afterParsed === null ? new Map<string, unknown>() : flattenJsonLeaves(afterParsed)

  const allPaths = Array.from(new Set([...beforeMap.keys(), ...afterMap.keys()])).sort((a, b) =>
    a.localeCompare(b),
  )

  const entries: JsonDiffEntry[] = []
  const summary: JsonDiffSummary = {
    added: 0,
    removed: 0,
    changed: 0,
    unchanged: 0,
  }

  for (const path of allPaths) {
    const hasBefore = beforeMap.has(path)
    const hasAfter = afterMap.has(path)
    const beforeRaw = hasBefore ? beforeMap.get(path) : undefined
    const afterRaw = hasAfter ? afterMap.get(path) : undefined
    const beforeFormatted = hasBefore ? formatDiffValue(beforeRaw) : null
    const afterFormatted = hasAfter ? formatDiffValue(afterRaw) : null
    const isHighlightedField = HIGHLIGHT_FIELD_PATTERN.test(path)

    if (!hasBefore && hasAfter) {
      summary.added += 1
      entries.push({
        path,
        kind: 'added',
        beforeValue: null,
        afterValue: afterFormatted,
        isHighlightedField,
      })
      continue
    }

    if (hasBefore && !hasAfter) {
      summary.removed += 1
      entries.push({
        path,
        kind: 'removed',
        beforeValue: beforeFormatted,
        afterValue: null,
        isHighlightedField,
      })
      continue
    }

    const isSame = Object.is(beforeRaw, afterRaw) || beforeFormatted === afterFormatted
    if (isSame) {
      summary.unchanged += 1
      entries.push({
        path,
        kind: 'unchanged',
        beforeValue: beforeFormatted,
        afterValue: afterFormatted,
        isHighlightedField,
      })
    } else {
      summary.changed += 1
      entries.push({
        path,
        kind: 'changed',
        beforeValue: beforeFormatted,
        afterValue: afterFormatted,
        isHighlightedField,
      })
    }
  }

  return { entries, summary }
}

export interface ApiAuditDiffInput {
  path: string
  kind: 'ADDED' | 'REMOVED' | 'CHANGED'
  before?: unknown
  after?: unknown
}

export function normalizeApiDiffEntries(apiDiffs: ApiAuditDiffInput[]): JsonDiffResult {
  const entries: JsonDiffEntry[] = []
  const summary: JsonDiffSummary = {
    added: 0,
    removed: 0,
    changed: 0,
    unchanged: 0,
  }

  for (const item of apiDiffs) {
    const isHighlightedField = HIGHLIGHT_FIELD_PATTERN.test(item.path)
    if (item.kind === 'ADDED') {
      summary.added += 1
      entries.push({
        path: item.path,
        kind: 'added',
        beforeValue: null,
        afterValue: formatDiffValue(item.after ?? null),
        isHighlightedField,
      })
    } else if (item.kind === 'REMOVED') {
      summary.removed += 1
      entries.push({
        path: item.path,
        kind: 'removed',
        beforeValue: formatDiffValue(item.before ?? null),
        afterValue: null,
        isHighlightedField,
      })
    } else {
      summary.changed += 1
      entries.push({
        path: item.path,
        kind: 'changed',
        beforeValue: formatDiffValue(item.before ?? null),
        afterValue: formatDiffValue(item.after ?? null),
        isHighlightedField,
      })
    }
  }

  return { entries, summary }
}
