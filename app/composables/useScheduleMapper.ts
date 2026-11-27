import { Temporal } from 'temporal-polyfill'
import type { CalendarEventExternal } from '@schedule-x/calendar'
import type { ScheduleEvent } from '~/composables/useApiClient'

export type ScheduleCategory =
  | 'installment'
  | 'leave'
  | 'publicHoliday'
  | 'companyHoliday'
  | 'saasRenewal'
  | 'domainExpiry'
  | 'sslExpiry'

export function resolveScheduleCategory(event: ScheduleEvent): ScheduleCategory {
  if (event.event_type === 'INSTALLMENT_DUE') {
    return 'installment'
  }
  if (event.event_type === 'EMPLOYEE_LEAVE') {
    return 'leave'
  }
  if (event.event_type === 'SAAS_RENEWAL') {
    return 'saasRenewal'
  }
  if (event.event_type === 'DOMAIN_EXPIRY') {
    return 'domainExpiry'
  }
  if (event.event_type === 'SSL_EXPIRY') {
    return 'sslExpiry'
  }
  const meta = event.metadata as Record<string, unknown> | undefined
  if (meta && meta.is_custom === true && meta.is_public_holiday !== true) {
    return 'companyHoliday'
  }
  return 'publicHoliday'
}

export function extractDateOnly(raw: string): string {
  return raw.slice(0, 10)
}

export function toScheduleXEvents(
  events: ScheduleEvent[],
): CalendarEventExternal[] {
  return events.map((event) => {
    const startDate = extractDateOnly(event.start_date)
    const endDate = extractDateOnly(event.end_date) || startDate
    const category = resolveScheduleCategory(event)

    return {
      id: event.id,
      title: event.title,
      start: Temporal.PlainDate.from(startDate),
      end: Temporal.PlainDate.from(endDate),
      calendarId: category,
    }
  })
}

export function formatMonthRange(anchor: Date = new Date()): {
  start: string
  end: string
} {
  const year = anchor.getFullYear()
  const month = anchor.getMonth()
  const first = new Date(Date.UTC(year, month, 1))
  const last = new Date(Date.UTC(year, month + 1, 0))
  return {
    start: first.toISOString().slice(0, 10),
    end: last.toISOString().slice(0, 10),
  }
}
