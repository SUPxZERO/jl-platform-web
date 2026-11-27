import { describe, expect, it } from 'vitest'
import en from '../i18n/en.json'
import km from '../i18n/km.json'

function collectKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = []
  for (const [key, value] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      keys.push(...collectKeys(value as Record<string, unknown>, path))
    } else {
      keys.push(path)
    }
  }
  return keys.sort()
}

describe('i18n translation parity', () => {
  it('has 100% key parity between en.json and km.json', () => {
    const enKeys = collectKeys(en)
    const kmKeys = collectKeys(km)

    const missingInKm = enKeys.filter((k) => !kmKeys.includes(k))
    const missingInEn = kmKeys.filter((k) => !enKeys.includes(k))

    expect(missingInKm).toEqual([])
    expect(missingInEn).toEqual([])
    expect(enKeys.length).toBeGreaterThan(50)
  })
})
