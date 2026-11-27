import { reactive } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  extractPresetPatch,
  parseTableQuery,
  serializeTableQuery,
  useServerTableQuery,
} from '../app/composables/useServerTableQuery'

const mockRoute = reactive<{ query: Record<string, string> }>({
  query: {},
})

const mockReplace = vi.fn(
  async ({ query }: { query: Record<string, unknown> }) => {
    const next: Record<string, string> = {}
    for (const [key, value] of Object.entries(query)) {
      if (typeof value === 'string') {
        next[key] = value
      }
    }
    mockRoute.query = next
  },
)

vi.mock('vue-router', () => ({
  useRoute: () => mockRoute,
  useRouter: () => ({
    replace: mockReplace,
  }),
}))

describe('useServerTableQuery URL serialization', () => {
  beforeEach(() => {
    mockRoute.query = {}
    mockReplace.mockClear()
  })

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

  it('applies custom defaults when query parameters are absent or invalid', () => {
    const defaults = {
      tab: 'ACTIVE',
      dept: 'finance',
      q: 'budget',
      page: 2,
      pageSize: 50,
      sortBy: 'created_at',
      sortDir: 'desc' as const,
    }

    expect(parseTableQuery({}, defaults)).toEqual({
      tab: 'ACTIVE',
      dept: 'finance',
      q: 'budget',
      page: 2,
      pageSize: 50,
      sortBy: 'created_at',
      sortDir: 'desc',
    })

    expect(
      parseTableQuery(
        {
          tab: 'ARCHIVED',
          page: '0',
          pageSize: 'invalid',
          sortDir: 'sideways',
        },
        defaults,
      ),
    ).toEqual({
      tab: 'ARCHIVED',
      dept: 'finance',
      q: 'budget',
      page: 2,
      pageSize: 50,
      sortBy: 'created_at',
      sortDir: 'desc',
    })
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

  it('handles tab switches, preset patches, and resetFilters with page reset', async () => {
    mockRoute.query = { page: '4', sortBy: 'code', sortDir: 'asc' }
    const tableQuery = useServerTableQuery({
      tab: 'all',
      sortBy: 'created_at',
      sortDir: 'desc',
      pageSize: 25,
    })

    await tableQuery.setTab('ACTIVE')
    expect(tableQuery.state.value.tab).toBe('ACTIVE')
    expect(tableQuery.state.value.page).toBe(1)

    await tableQuery.setPage(3)
    expect(tableQuery.state.value.page).toBe(3)

    await tableQuery.updateQuery(
      { tab: 'ACTIVE', sortBy: 'name', sortDir: 'asc' },
      { resetPage: true },
    )
    expect(tableQuery.state.value).toMatchObject({
      tab: 'ACTIVE',
      sortBy: 'name',
      sortDir: 'asc',
      page: 1,
      pageSize: 25,
    })

    await tableQuery.resetFilters()
    expect(tableQuery.state.value).toEqual({
      tab: 'all',
      dept: 'all',
      q: '',
      page: 1,
      pageSize: 25,
      sortBy: 'created_at',
      sortDir: 'desc',
    })
  })

  it('extracts safe server preset patches and clamps pageSize', () => {
    expect(
      extractPresetPatch({
        tab: 'PENDING_APPROVAL',
        dept: 'FIN',
        q: 'generator',
        sortBy: 'base_amount',
        sortDir: 'desc',
        pageSize: 500,
      }),
    ).toEqual({
      tab: 'PENDING_APPROVAL',
      dept: 'FIN',
      q: 'generator',
      sortBy: 'base_amount',
      sortDir: 'desc',
      pageSize: 100,
    })

    expect(extractPresetPatch(null)).toEqual({})
  })
})
