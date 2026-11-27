export type ImportEntityType = 'PAYEE' | 'BUDGET_LINE' | 'PAYMENT_REQUEST'
export type ImportSourceFormat = 'CSV' | 'JSON' | 'XLSX'

export interface ImportTargetField {
  key: string
  required: boolean
}

export const IMPORT_TARGET_FIELDS: Record<ImportEntityType, ImportTargetField[]> = {
  PAYEE: [
    { key: 'code', required: true },
    { key: 'name', required: true },
    { key: 'payee_type', required: false },
    { key: 'tax_id', required: false },
    { key: 'phone', required: false },
    { key: 'email', required: false },
    { key: 'bank_name', required: false },
    { key: 'bank_account_no', required: false },
    { key: 'bank_account_name', required: false },
  ],
  BUDGET_LINE: [
    { key: 'category_code', required: true },
    { key: 'name', required: true },
    { key: 'approved_amount', required: true },
    { key: 'department_code', required: false },
    { key: 'currency_code', required: false },
    { key: 'guardrail_mode', required: false },
  ],
  PAYMENT_REQUEST: [
    { key: 'title', required: true },
    { key: 'subtotal_amount', required: true },
    { key: 'department_code', required: false },
    { key: 'request_type_code', required: false },
    { key: 'budget_category_code', required: false },
    { key: 'payee_code', required: false },
    { key: 'currency_code', required: false },
    { key: 'tax_amount', required: false },
    { key: 'total_amount', required: false },
    { key: 'tax_invoice_no', required: false },
    { key: 'description', required: false },
    { key: 'over_budget_justification', required: false },
  ],
}

export function detectImportFormat(filename: string): ImportSourceFormat {
  const lower = filename.trim().toLowerCase()
  if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) return 'XLSX'
  if (lower.endsWith('.json')) return 'JSON'
  return 'CSV'
}

export function splitCsvLine(line: string): string[] {
  const result: string[] = []
  let current = ''
  let inQuotes = false

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"'
        i += 1
      } else {
        inQuotes = !inQuotes
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim())
      current = ''
    } else {
      current += ch
    }
  }
  result.push(current.trim())
  return result
}

export function extractHeadersFromCsv(csvText: string): string[] {
  const firstLine = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => l.length > 0)
  if (!firstLine) return []
  return splitCsvLine(firstLine).filter((h) => h.length > 0)
}

export function extractHeadersFromJson(jsonText: string): {
  headers: string[]
  rows: Array<Record<string, unknown>>
} {
  const parsed: unknown = JSON.parse(jsonText)
  const list = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && 'rows' in parsed && Array.isArray((parsed as { rows?: unknown }).rows)
      ? (parsed as { rows: unknown[] }).rows
      : []

  const rows: Array<Record<string, unknown>> = []
  const headerSet = new Set<string>()
  for (const item of list) {
    if (item && typeof item === 'object' && !Array.isArray(item)) {
      const record = item as Record<string, unknown>
      rows.push(record)
      for (const key of Object.keys(record)) {
        headerSet.add(key)
      }
    }
  }

  return { headers: Array.from(headerSet), rows }
}

function normalizeHeaderToken(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
}

export function buildAutoColumnMapping(
  sourceHeaders: string[],
  entityType: ImportEntityType,
): Record<string, string> {
  const targets = IMPORT_TARGET_FIELDS[entityType]
  const normalizedLookup = new Map<string, string>()
  for (const src of sourceHeaders) {
    normalizedLookup.set(normalizeHeaderToken(src), src)
  }

  const mapping: Record<string, string> = {}
  for (const target of targets) {
    const normTarget = normalizeHeaderToken(target.key)
    const direct = normalizedLookup.get(normTarget)
    if (direct) {
      mapping[target.key] = direct
    }
  }
  return mapping
}

export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  const chunkSize = 0x8000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize)
    binary += String.fromCharCode(...slice)
  }
  return btoa(binary)
}
