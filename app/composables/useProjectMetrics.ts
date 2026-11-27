import type { RiskItem } from '~/composables/useApiClient'

export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'

const RISK_SCORE_MAP: Record<RiskLevel, number> = {
  LOW: 1,
  MEDIUM: 2,
  HIGH: 3,
  CRITICAL: 4,
}

export function computeRiskExposure(
  likelihood: RiskItem['likelihood'],
  impact: RiskItem['impact'],
): {
  score: number
  level: RiskLevel
  badgeVariant: 'default' | 'warning' | 'gold' | 'destructive'
} {
  const score = (RISK_SCORE_MAP[likelihood] ?? 1) * (RISK_SCORE_MAP[impact] ?? 1)
  if (score >= 12) {
    return { score, level: 'CRITICAL', badgeVariant: 'destructive' }
  }
  if (score >= 8) {
    return { score, level: 'HIGH', badgeVariant: 'warning' }
  }
  if (score >= 4) {
    return { score, level: 'MEDIUM', badgeVariant: 'gold' }
  }
  return { score, level: 'LOW', badgeVariant: 'default' }
}

export interface TimelineSpanInput {
  baseline_start?: string | null
  baseline_end?: string | null
  actual_start?: string | null
  actual_end?: string | null
}

export function computeGanttBounds(
  items: TimelineSpanInput[],
  fallbackStart?: string | null,
  fallbackEnd?: string | null,
): { minMs: number; maxMs: number; totalDays: number } {
  const timestamps: number[] = []
  const pushIso = (iso: string | null | undefined): void => {
    if (!iso) return
    const ms = new Date(`${iso.slice(0, 10)}T00:00:00Z`).getTime()
    if (Number.isFinite(ms)) timestamps.push(ms)
  }

  pushIso(fallbackStart)
  pushIso(fallbackEnd)
  for (const item of items) {
    pushIso(item.baseline_start)
    pushIso(item.baseline_end)
    pushIso(item.actual_start)
    pushIso(item.actual_end)
  }

  if (timestamps.length === 0) {
    const now = new Date()
    const startMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)
    const endMs = startMs + 30 * 86_400_000
    return { minMs: startMs, maxMs: endMs, totalDays: 30 }
  }

  const minMs = Math.min(...timestamps)
  const rawMax = Math.max(...timestamps)
  const maxMs = rawMax > minMs ? rawMax : minMs + 14 * 86_400_000
  const totalDays = Math.max(1, Math.round((maxMs - minMs) / 86_400_000))
  return { minMs, maxMs, totalDays }
}

export function computeBarPercent(
  startIso: string | null | undefined,
  endIso: string | null | undefined,
  minMs: number,
  maxMs: number,
): { leftPct: number; widthPct: number } | null {
  if (!startIso && !endIso) return null
  const sMs = startIso
    ? new Date(`${startIso.slice(0, 10)}T00:00:00Z`).getTime()
    : new Date(`${(endIso ?? '').slice(0, 10)}T00:00:00Z`).getTime()
  const eMs = endIso
    ? new Date(`${endIso.slice(0, 10)}T00:00:00Z`).getTime()
    : sMs + 86_400_000

  if (!Number.isFinite(sMs) || !Number.isFinite(eMs) || maxMs <= minMs) return null
  const span = maxMs - minMs
  const left = Math.max(0, Math.min(100, ((sMs - minMs) / span) * 100))
  const right = Math.max(left + 2, Math.min(100, ((eMs - minMs) / span) * 100))
  return {
    leftPct: Math.round(left * 100) / 100,
    widthPct: Math.max(2, Math.round((right - left) * 100) / 100),
  }
}

export function computeSlippageDays(
  baselineEnd: string | null | undefined,
  actualEnd: string | null | undefined,
  status: string,
  referenceDate: Date = new Date(),
): number {
  if (!baselineEnd) return 0
  const baseMs = new Date(`${baselineEnd.slice(0, 10)}T00:00:00Z`).getTime()
  if (!Number.isFinite(baseMs)) return 0

  if (actualEnd) {
    const actMs = new Date(`${actualEnd.slice(0, 10)}T00:00:00Z`).getTime()
    if (!Number.isFinite(actMs)) return 0
    return Math.round((actMs - baseMs) / 86_400_000)
  }

  if (status === 'DONE') return 0
  const refMs = Date.UTC(
    referenceDate.getUTCFullYear(),
    referenceDate.getUTCMonth(),
    referenceDate.getUTCDate(),
  )
  const diff = Math.round((refMs - baseMs) / 86_400_000)
  return diff > 0 ? diff : 0
}
