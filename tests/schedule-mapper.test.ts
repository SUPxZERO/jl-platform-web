import { describe, expect, it } from 'vitest'
import {
  extractDateOnly,
  formatMonthRange,
  resolveScheduleCategory,
  toScheduleXEvents,
} from '../app/composables/useScheduleMapper'
import type { ScheduleEvent } from '../app/composables/useApiClient'

describe('useScheduleMapper', () => {
  const sampleEvents: ScheduleEvent[] = [
    {
      id: 'inst-1',
      event_type: 'INSTALLMENT_DUE',
      title: 'PO-001 Delivery 50%',
      start_date: '2026-04-15T00:00:00.000Z',
      end_date: '2026-04-15T00:00:00.000Z',
      all_day: true,
      department_id: 'dept-fin',
      status: 'DUE',
      reference_id: 'inst-uuid-1',
      metadata: { amount: '1250.00' },
    },
    {
      id: 'leave-1',
      event_type: 'EMPLOYEE_LEAVE',
      title: 'Sokha — ANNUAL',
      start_date: '2026-04-18',
      end_date: '2026-04-20',
      all_day: true,
      department_id: 'dept-hr',
      status: 'APPROVED',
      reference_id: 'leave-uuid-1',
      metadata: { days_count: '3' },
    },
    {
      id: 'hol-pub',
      event_type: 'HOLIDAY',
      title: 'Khmer New Year',
      start_date: '2026-04-14',
      end_date: '2026-04-14',
      all_day: true,
      department_id: null,
      status: 'PUBLIC',
      reference_id: 'hol-uuid-1',
      metadata: { is_public_holiday: true, is_custom: false },
    },
    {
      id: 'hol-comp',
      event_type: 'HOLIDAY',
      title: 'JL Annual Stocktake Day',
      start_date: '2026-04-25',
      end_date: '2026-04-25',
      all_day: true,
      department_id: null,
      status: 'CUSTOM',
      reference_id: 'hol-uuid-2',
      metadata: { is_public_holiday: false, is_custom: true },
    },
    {
      id: 'saas-1',
      event_type: 'SAAS_RENEWAL',
      title: 'Google Workspace Renewal',
      start_date: '2026-04-28',
      end_date: '2026-04-28',
      all_day: true,
      department_id: null,
      status: 'ACTIVE',
      reference_id: 'saas-uuid-1',
      metadata: { vendor: 'Google' },
    },
    {
      id: 'dom-1',
      event_type: 'DOMAIN_EXPIRY',
      title: 'sepakamjl.com Domain',
      start_date: '2026-04-29',
      end_date: '2026-04-29',
      all_day: true,
      department_id: null,
      status: 'ACTIVE',
      reference_id: 'dom-uuid-1',
      metadata: {},
    },
    {
      id: 'ssl-1',
      event_type: 'SSL_EXPIRY',
      title: 'sepakamjl.com SSL',
      start_date: '2026-04-30',
      end_date: '2026-04-30',
      all_day: true,
      department_id: null,
      status: 'ACTIVE',
      reference_id: 'dom-uuid-1',
      metadata: {},
    },
  ]

  it('resolves categories cleanly across installments, leaves, holidays, and IT renewals', () => {
    expect(resolveScheduleCategory(sampleEvents[0]!)).toBe('installment')
    expect(resolveScheduleCategory(sampleEvents[1]!)).toBe('leave')
    expect(resolveScheduleCategory(sampleEvents[2]!)).toBe('publicHoliday')
    expect(resolveScheduleCategory(sampleEvents[3]!)).toBe('companyHoliday')
    expect(resolveScheduleCategory(sampleEvents[4]!)).toBe('saasRenewal')
    expect(resolveScheduleCategory(sampleEvents[5]!)).toBe('domainExpiry')
    expect(resolveScheduleCategory(sampleEvents[6]!)).toBe('sslExpiry')
  })

  it('maps API ScheduleEvents into Schedule-X Temporal.PlainDate events', () => {
    const mapped = toScheduleXEvents(sampleEvents)
    expect(mapped).toHaveLength(7)
    expect(mapped[0]?.id).toBe('inst-1')
    expect(mapped[0]?.calendarId).toBe('installment')
    expect(String(mapped[0]?.start)).toBe('2026-04-15')
    expect(String(mapped[1]?.end)).toBe('2026-04-20')
    expect(mapped[3]?.calendarId).toBe('companyHoliday')
    expect(mapped[4]?.calendarId).toBe('saasRenewal')
    expect(mapped[5]?.calendarId).toBe('domainExpiry')
    expect(mapped[6]?.calendarId).toBe('sslExpiry')
  })

  it('extracts YYYY-MM-DD and formats month date ranges', () => {
    expect(extractDateOnly('2026-11-27T15:30:00Z')).toBe('2026-11-27')
    expect(formatMonthRange(new Date(Date.UTC(2026, 3, 10)))).toEqual({
      start: '2026-04-01',
      end: '2026-04-30',
    })
  })
})
