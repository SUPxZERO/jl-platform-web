export type RenewalSeverity =
  | 'EXPIRED'
  | 'CRITICAL'
  | 'URGENT'
  | 'WARNING'
  | 'UPCOMING'
  | 'HEALTHY'

export interface RenewalSeverityResult {
  daysRemaining: number
  severity: RenewalSeverity
  badgeVariant: 'destructive' | 'warning' | 'gold' | 'success' | 'default'
}

export function computeDaysUntil(
  targetIso: string | null | undefined,
  referenceDate: Date = new Date(),
): number | null {
  if (!targetIso) return null
  const dateOnly = targetIso.slice(0, 10)
  const parsed = new Date(`${dateOnly}T00:00:00Z`)
  if (Number.isNaN(parsed.getTime())) return null

  const refUtc = Date.UTC(
    referenceDate.getUTCFullYear(),
    referenceDate.getUTCMonth(),
    referenceDate.getUTCDate(),
  )
  return Math.ceil((parsed.getTime() - refUtc) / 86_400_000)
}

export function evaluateRenewalSeverity(
  targetIso: string | null | undefined,
  referenceDate: Date = new Date(),
): RenewalSeverityResult | null {
  const days = computeDaysUntil(targetIso, referenceDate)
  if (days === null) return null

  if (days <= 0) {
    return { daysRemaining: days, severity: 'EXPIRED', badgeVariant: 'destructive' }
  }
  if (days <= 1) {
    return { daysRemaining: days, severity: 'CRITICAL', badgeVariant: 'destructive' }
  }
  if (days <= 7) {
    return { daysRemaining: days, severity: 'URGENT', badgeVariant: 'destructive' }
  }
  if (days <= 14) {
    return { daysRemaining: days, severity: 'WARNING', badgeVariant: 'warning' }
  }
  if (days <= 30) {
    return { daysRemaining: days, severity: 'UPCOMING', badgeVariant: 'gold' }
  }
  return { daysRemaining: days, severity: 'HEALTHY', badgeVariant: 'success' }
}
