import { describe, expect, it } from 'vitest'
import {
  computeBaseAmount,
  formatMoney,
  parseDecimal,
  resolveDisplayMoney,
  sumManualTax,
} from '../app/composables/useCurrencyFormat'
import type { Currency } from '../app/composables/useApiClient'

const SAMPLE_CURRENCIES: Currency[] = [
  {
    id: 'usd',
    company_id: 'c1',
    code: 'USD',
    name: 'US Dollar',
    symbol: '$',
    decimal_places: 2,
    is_base: true,
    is_active: true,
    rate_to_base: '1.000000',
    created_at: '',
    updated_at: '',
  },
  {
    id: 'khr',
    company_id: 'c1',
    code: 'KHR',
    name: 'Cambodian Riel',
    symbol: '៛',
    decimal_places: 0,
    is_base: false,
    is_active: true,
    rate_to_base: '0.000250',
    created_at: '',
    updated_at: '',
  },
]

describe('currency formatting & FX conversion helpers', () => {
  it('parses decimal strings safely', () => {
    expect(parseDecimal('1,250.50')).toBe(1250.5)
    expect(parseDecimal('')).toBe(0)
    expect(parseDecimal(null)).toBe(0)
  })

  it('formats USD and KHR according to decimal_places and symbol', () => {
    expect(formatMoney('1234.5', 'USD', SAMPLE_CURRENCIES)).toBe('$1,234.50')
    expect(formatMoney('410000', 'KHR', SAMPLE_CURRENCIES)).toBe('410,000 ៛')
  })

  it('computes live base-currency preview and manual tax sum', () => {
    expect(computeBaseAmount('400000', '0.000250')).toBeCloseTo(100, 4)
    expect(sumManualTax('1000.00', '100.00')).toBe('1100.00')
  })

  it('preserves original vs converted display amounts for ledger rows', () => {
    const original = resolveDisplayMoney({
      originalAmount: '400000',
      originalCurrencyCode: 'KHR',
      baseAmount: '100.0000',
      baseCurrencyCode: 'USD',
      displayMode: 'ORIGINAL',
      currencies: SAMPLE_CURRENCIES,
    })
    expect(original).toEqual({
      amount: 400000,
      currencyCode: 'KHR',
      isOriginal: true,
    })

    const base = resolveDisplayMoney({
      originalAmount: '400000',
      originalCurrencyCode: 'KHR',
      baseAmount: '100.0000',
      baseCurrencyCode: 'USD',
      displayMode: 'USD',
      currencies: SAMPLE_CURRENCIES,
    })
    expect(base).toEqual({
      amount: 100,
      currencyCode: 'USD',
      isOriginal: false,
    })

    const khr = resolveDisplayMoney({
      originalAmount: '200.00',
      originalCurrencyCode: 'USD',
      baseAmount: '200.0000',
      baseCurrencyCode: 'USD',
      displayMode: 'KHR',
      currencies: SAMPLE_CURRENCIES,
    })
    expect(khr).toEqual({
      amount: 800000,
      currencyCode: 'KHR',
      isOriginal: false,
    })
  })
})
