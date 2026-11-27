import { describe, expect, it } from 'vitest'
import { computeJsonDiff, formatDiffValue, parseJsonPayload } from '../app/composables/useAuditDiff'

describe('useAuditDiff Before / After JSON diff formatter', () => {
  it('marks all fields as added when before_json is null', () => {
    const result = computeJsonDiff(null, {
      request_no: 'PR-2026-0001',
      total_amount: '1500.0000',
      currency_code: 'USD',
      status: 'DRAFT',
    })

    expect(result.summary).toEqual({
      added: 4,
      removed: 0,
      changed: 0,
      unchanged: 0,
    })
    expect(result.entries.every((e) => e.kind === 'added')).toBe(true)
    const totalEntry = result.entries.find((e) => e.path === 'total_amount')
    expect(totalEntry).toEqual({
      path: 'total_amount',
      kind: 'added',
      beforeValue: null,
      afterValue: '1500.0000',
      isHighlightedField: true,
    })
  })

  it('marks all fields as removed when after_json is null', () => {
    const result = computeJsonDiff(
      {
        id: 'sess-123',
        ip_address: '103.16.60.10',
      },
      null,
    )

    expect(result.summary).toEqual({
      added: 0,
      removed: 2,
      changed: 0,
      unchanged: 0,
    })
    expect(result.entries.every((e) => e.kind === 'removed')).toBe(true)
  })

  it('detects added, removed, changed, and unchanged nested fields accurately', () => {
    const before = JSON.stringify({
      status: 'PENDING_APPROVAL',
      total_amount: '1000.0000',
      deprecated_flag: true,
      approval: {
        limit_base: '500.0000',
        tier: 1,
      },
    })

    const after = {
      status: 'APPROVED',
      total_amount: '1250.0000',
      approved_by: 'user-owner-1',
      approval: {
        limit_base: '1500.0000',
        tier: 1,
      },
    }

    const result = computeJsonDiff(before, after)

    expect(result.summary).toEqual({
      added: 1,
      removed: 1,
      changed: 3,
      unchanged: 1,
    })

    expect(result.entries.find((e) => e.path === 'status')?.kind).toBe('changed')
    expect(result.entries.find((e) => e.path === 'total_amount')?.kind).toBe('changed')
    expect(result.entries.find((e) => e.path === 'approval.limit_base')).toEqual({
      path: 'approval.limit_base',
      kind: 'changed',
      beforeValue: '500.0000',
      afterValue: '1500.0000',
      isHighlightedField: true,
    })
    expect(result.entries.find((e) => e.path === 'approval.tier')?.kind).toBe('unchanged')
    expect(result.entries.find((e) => e.path === 'approved_by')?.kind).toBe('added')
    expect(result.entries.find((e) => e.path === 'deprecated_flag')?.kind).toBe('removed')
  })

  it('parses arrays and handles empty or malformed string payloads safely', () => {
    expect(parseJsonPayload('   ')).toBeNull()
    expect(parseJsonPayload('not-json')).toBe('not-json')
    expect(formatDiffValue(null)).toBe('null')
    expect(formatDiffValue(false)).toBe('false')

    const arrayDiff = computeJsonDiff(
      { steps: [{ role: 'DEPARTMENT_LEAD', min: 0 }] },
      { steps: [{ role: 'COMPANY_OWNER', min: 0 }, { role: 'FINANCE_OFFICER', min: 1000 }] },
    )

    expect(arrayDiff.summary.changed).toBe(1)
    expect(arrayDiff.summary.added).toBe(2)
    expect(arrayDiff.summary.unchanged).toBe(1)
  })
})
