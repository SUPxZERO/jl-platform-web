import { describe, expect, it } from 'vitest'
import {
  computeBarPercent,
  computeGanttBounds,
  computeRiskExposure,
  computeSlippageDays,
} from '../app/composables/useProjectMetrics'

describe('useProjectMetrics', () => {
  it('computes risk exposure scores and severity bands', () => {
    expect(computeRiskExposure('LOW', 'LOW')).toEqual({
      score: 1,
      level: 'LOW',
      badgeVariant: 'default',
    })
    expect(computeRiskExposure('MEDIUM', 'MEDIUM')).toEqual({
      score: 4,
      level: 'MEDIUM',
      badgeVariant: 'gold',
    })
    expect(computeRiskExposure('HIGH', 'HIGH')).toEqual({
      score: 9,
      level: 'HIGH',
      badgeVariant: 'warning',
    })
    expect(computeRiskExposure('CRITICAL', 'HIGH')).toEqual({
      score: 12,
      level: 'CRITICAL',
      badgeVariant: 'destructive',
    })
  })

  it('computes Gantt bounds and percentage bar spans', () => {
    const bounds = computeGanttBounds([
      { baseline_start: '2026-05-01', baseline_end: '2026-05-11' },
      { baseline_start: '2026-05-11', baseline_end: '2026-05-21' },
    ])
    expect(bounds.totalDays).toBe(20)

    const bar1 = computeBarPercent('2026-05-01', '2026-05-11', bounds.minMs, bounds.maxMs)
    const bar2 = computeBarPercent('2026-05-11', '2026-05-21', bounds.minMs, bounds.maxMs)
    expect(bar1).toEqual({ leftPct: 0, widthPct: 50 })
    expect(bar2).toEqual({ leftPct: 50, widthPct: 50 })
  })

  it('computes slippage days accurately for active and completed tasks', () => {
    const refDate = new Date('2026-05-15T00:00:00Z')
    expect(computeSlippageDays('2026-05-10', null, 'IN_PROGRESS', refDate)).toBe(5)
    expect(computeSlippageDays('2026-05-10', '2026-05-13', 'DONE', refDate)).toBe(3)
    expect(computeSlippageDays('2026-05-20', null, 'TODO', refDate)).toBe(0)
    expect(computeSlippageDays('2026-05-10', null, 'DONE', refDate)).toBe(0)
  })
})
