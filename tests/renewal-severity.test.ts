import { describe, expect, it } from 'vitest'
import { computeDaysUntil, evaluateRenewalSeverity } from '../app/composables/useRenewalSeverity'

describe('useRenewalSeverity', () => {
  const refDate = new Date('2026-05-01T00:00:00Z')

  it('computes UTC days remaining accurately', () => {
    expect(computeDaysUntil('2026-05-01T12:00:00Z', refDate)).toBe(0)
    expect(computeDaysUntil('2026-05-02', refDate)).toBe(1)
    expect(computeDaysUntil('2026-05-08', refDate)).toBe(7)
    expect(computeDaysUntil('2026-05-15', refDate)).toBe(14)
    expect(computeDaysUntil('2026-05-31', refDate)).toBe(30)
    expect(computeDaysUntil(null, refDate)).toBeNull()
  })

  it('maps 30/14/7/1-day expiry thresholds to severity badges', () => {
    expect(evaluateRenewalSeverity('2026-04-30', refDate)?.severity).toBe('EXPIRED')
    expect(evaluateRenewalSeverity('2026-05-02', refDate)).toEqual({
      daysRemaining: 1,
      severity: 'CRITICAL',
      badgeVariant: 'destructive',
    })
    expect(evaluateRenewalSeverity('2026-05-08', refDate)).toEqual({
      daysRemaining: 7,
      severity: 'URGENT',
      badgeVariant: 'destructive',
    })
    expect(evaluateRenewalSeverity('2026-05-15', refDate)).toEqual({
      daysRemaining: 14,
      severity: 'WARNING',
      badgeVariant: 'warning',
    })
    expect(evaluateRenewalSeverity('2026-05-31', refDate)).toEqual({
      daysRemaining: 30,
      severity: 'UPCOMING',
      badgeVariant: 'gold',
    })
    expect(evaluateRenewalSeverity('2026-07-10', refDate)?.severity).toBe('HEALTHY')
  })
})
