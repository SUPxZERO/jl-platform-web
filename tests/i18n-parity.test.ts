import { describe, expect, it } from 'vitest'
import en from '../i18n/en.json'
import km from '../i18n/km.json'

function collectEntries(
  obj: Record<string, unknown>,
  prefix = '',
): Array<[string, unknown]> {
  const entries: Array<[string, unknown]> = []
  for (const [key, value] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      entries.push(...collectEntries(value as Record<string, unknown>, path))
    } else {
      entries.push([path, value])
    }
  }
  return entries.sort(([a], [b]) => a.localeCompare(b))
}

describe('i18n translation parity', () => {
  const enEntries = collectEntries(en)
  const kmEntries = collectEntries(km)
  const enKeys = enEntries.map(([key]) => key)
  const kmKeys = kmEntries.map(([key]) => key)

  it('has 100% key parity between en.json and km.json', () => {
    const missingInKm = enKeys.filter((k) => !kmKeys.includes(k))
    const missingInEn = kmKeys.filter((k) => !enKeys.includes(k))

    expect(missingInKm).toEqual([])
    expect(missingInEn).toEqual([])
    expect(enKeys.length).toBeGreaterThan(100)
  })

  it('verifies every leaf value in both en.json and km.json is a non-empty string', () => {
    const invalidEn = enEntries
      .filter(([, value]) => typeof value !== 'string' || value.trim().length === 0)
      .map(([key]) => key)
    const invalidKm = kmEntries
      .filter(([, value]) => typeof value !== 'string' || value.trim().length === 0)
      .map(([key]) => key)

    expect(invalidEn).toEqual([])
    expect(invalidKm).toEqual([])
  })

  it('escapes literal @ characters for vue-i18n compatibility', () => {
    const rawAtPattern = /(^|[^{'])\@/
    const invalidEn = enEntries
      .filter(([, value]) => typeof value === 'string' && rawAtPattern.test(value.replace(/\{'@'\}/g, '')))
      .map(([key]) => key)
    const invalidKm = kmEntries
      .filter(([, value]) => typeof value === 'string' && rawAtPattern.test(value.replace(/\{'@'\}/g, '')))
      .map(([key]) => key)

    expect(invalidEn).toEqual([])
    expect(invalidKm).toEqual([])
  })

  it('includes all required M0 workspace, table, and creation keys', () => {
    const requiredPrefixes = [
      'table.tabs.',
      'table.presets.',
      'overview.newDepartment.',
      'workspaces.adminStudio.columns.',
      'workspaces.adminStudio.drawer.',
      'workspaces.securityBackups.columns.',
      'workspaces.securityBackups.drawer.',
      'dashboard.kpi.',
      'dashboard.charts.',
      'dashboard.actionQueue.',
      'budget.columns.',
      'expenses.fields.',
      'expenses.actions.',
      'payments.columns.',
      'payments.installments.',
      'plan.actions.',
      'payees.actions.',
      'receipts.',
      'hr.tabs.',
      'hr.employees.',
      'hr.payroll.',
      'schedule.categories.',
      'schedule.icsModal.',
      'schedule.holidaysModal.',
      'it.tabs.',
      'it.severity.',
      'it.hardware.',
      'projects.gantt.',
      'projects.risks.',
      'adminStudio.customFields.',
      'adminStudio.approvalRules.',
      'adminStudio.numbering.',
      'adminStudio.roles.',
      'adminStudio.companyWizard.',
      'imports.',
      'reconciliation.',
      'forecast.',
      'changeOrders.',
      'telegram.',
      'workspaces.securityBackups.archive.',
      'workspaces.securityBackups.backups.',
      'workspaces.securityBackups.sessions.',
      'workspaces.securityBackups.filters.',
      'workspaces.securityBackups.diff.',
    ]

    for (const prefix of requiredPrefixes) {
      expect(enKeys.some((key) => key.startsWith(prefix))).toBe(true)
      expect(kmKeys.some((key) => key.startsWith(prefix))).toBe(true)
    }
  })
})
