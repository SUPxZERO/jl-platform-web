import { describe, expect, it } from 'vitest'
import { parseTableQuery, serializeTableQuery } from '../app/composables/useServerTableQuery'

describe('useServerTableQuery URL serialization', () => {
  it('parses default query parameters cleanly', () => {
    const parsed = parseTableQuery({})
    expect(parsed).toEqual({
      tab: 'all',
      dept: 'all',
      q: '',
      page: 1,
      pageSize: 20,
      sortBy: 'code',
      sortDir: 'asc',
    })
  })

  it('parses and clamps explicit URL query parameters', () => {
    const parsed = parseTableQuery({
      tab: 'pending',
      dept: 'finance',
      q: 'payroll',
      page: '3',
      pageSize: '250',
      sortBy: 'name',
      sortDir: 'desc',
    })

    expect(parsed).toEqual({
      tab: 'pending',
      dept: 'finance',
      q: 'payroll',
      page: 3,
      pageSize: 100,
      sortBy: 'name',
      sortDir: 'desc',
    })
  })

  it('falls back safely on invalid numeric or sortDir values', () => {
    const parsed = parseTableQuery({
      page: '-5',
      pageSize: 'abc',
      sortDir: 'invalid',
    })

    expect(parsed.page).toBe(1)
    expect(parsed.pageSize).toBe(20)
    expect(parsed.sortDir).toBe('asc')
  })

  it('serializes state back to flat URL query strings', () => {
    const serialized = serializeTableQuery({
      tab: 'approved',
      dept: 'hr',
      q: 'សិប្បកម្ម',
      page: 2,
      pageSize: 50,
      sortBy: 'updatedAt',
      sortDir: 'desc',
    })

    expect(serialized).toEqual({
      tab: 'approved',
      dept: 'hr',
      q: 'សិប្បកម្ម',
      page: '2',
      pageSize: '50',
      sortBy: 'updatedAt',
      sortDir: 'desc',
    })
  })
})
