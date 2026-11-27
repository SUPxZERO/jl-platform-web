import type { Currency } from '~/composables/useApiClient'

const DEFAULT_CURRENCY_SYMBOLS: Record<string, { symbol: string; decimals: number }> = {
  USD: { symbol: '$', decimals: 2 },
  KHR: { symbol: '៛', decimals: 0 },
  THB: { symbol: '฿', decimals: 2 },
  EUR: { symbol: '€', decimals: 2 },
  CNY: { symbol: '¥', decimals: 2 },
}

export function parseDecimal(value: string | number | null | undefined): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0
  }
  if (typeof value !== 'string') return 0
  const cleaned = value.replace(/,/g, '').trim()
  if (!cleaned) return 0
  const parsed = Number.parseFloat(cleaned)
  return Number.isFinite(parsed) ? parsed : 0
}

export function resolveCurrencyMeta(
  currencyCode: string,
  currencies: Currency[] = [],
): { symbol: string; decimals: number } {
  const normalized = currencyCode.toUpperCase()
  const match = currencies.find((c) => c.code.toUpperCase() === normalized)
  if (match) {
    return {
      symbol: match.symbol,
      decimals: match.decimal_places,
    }
  }
  return DEFAULT_CURRENCY_SYMBOLS[normalized] ?? { symbol: `${normalized} `, decimals: 2 }
}

export function formatMoney(
  value: string | number | null | undefined,
  currencyCode = 'USD',
  currencies: Currency[] = [],
  overrideDecimals?: number,
): string {
  const num = parseDecimal(value)
  const meta = resolveCurrencyMeta(currencyCode, currencies)
  const decimals = overrideDecimals ?? meta.decimals
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(num)

  if (currencyCode.toUpperCase() === 'KHR') {
    return `${formatted} ${meta.symbol}`
  }
  if (meta.symbol.length === 1) {
    return `${meta.symbol}${formatted}`
  }
  return `${formatted} ${meta.symbol.trim()}`
}

/**
 * Computes base-currency equivalent from an original input amount and currency rate_to_base.
 * Convention: 1 unit of original currency = rate_to_base units of base currency.
 */
export function computeBaseAmount(
  amount: string | number,
  rateToBase: string | number,
): number {
  const amt = parseDecimal(amount)
  const rate = parseDecimal(rateToBase)
  if (amt <= 0 || rate <= 0) return 0
  return amt * rate
}

/**
 * Resolves the display amount & currency code for a ledger row given the active display mode.
 */
export function resolveDisplayMoney(params: {
  originalAmount: string | number
  originalCurrencyCode: string
  baseAmount: string | number
  baseCurrencyCode: string
  displayMode: string
  currencies: Currency[]
}): { amount: number; currencyCode: string; isOriginal: boolean } {
  const {
    originalAmount,
    originalCurrencyCode,
    baseAmount,
    baseCurrencyCode,
    displayMode,
    currencies,
  } = params

  if (displayMode === 'ORIGINAL') {
    return {
      amount: parseDecimal(originalAmount),
      currencyCode: originalCurrencyCode,
      isOriginal: true,
    }
  }

  const baseVal = parseDecimal(baseAmount)
  const target = currencies.find(
    (c) => c.code.toUpperCase() === displayMode.toUpperCase(),
  )

  if (!target || target.is_base || target.code.toUpperCase() === baseCurrencyCode.toUpperCase()) {
    return {
      amount: baseVal,
      currencyCode: baseCurrencyCode,
      isOriginal: false,
    }
  }

  if (target.code.toUpperCase() === originalCurrencyCode.toUpperCase()) {
    return {
      amount: parseDecimal(originalAmount),
      currencyCode: target.code,
      isOriginal: false,
    }
  }

  const rate = parseDecimal(target.rate_to_base)
  if (rate <= 0) {
    return {
      amount: baseVal,
      currencyCode: baseCurrencyCode,
      isOriginal: false,
    }
  }

  return {
    amount: baseVal / rate,
    currencyCode: target.code,
    isOriginal: false,
  }
}

export function sumManualTax(subtotal: string | number, tax: string | number): string {
  const total = parseDecimal(subtotal) + parseDecimal(tax)
  return total.toFixed(2)
}
