export interface USDConversion {
  amount: number
  rate: number
  date: string
}

interface FrankfurterResponse {
  base?: unknown
  date?: unknown
  rates?: Record<string, unknown>
}

const rates = new Map<string, USDConversion>()

const currencySymbols: Array<[RegExp, string]> = [
  [/^(?:C\$|CA\$)|\bCAD\b/i, 'CAD'],
  [/^(?:A\$|AU\$)|\bAUD\b/i, 'AUD'],
  [/^(?:NZ\$)|\bNZD\b/i, 'NZD'],
  [/^(?:S\$)|\bSGD\b/i, 'SGD'],
  [/^(?:HK\$)|\bHKD\b/i, 'HKD'],
  [/^(?:R\$)|\bBRL\b/i, 'BRL'],
  [/^(?:MX\$)|\bMXN\b/i, 'MXN'],
  [/€|\bEUR\b/i, 'EUR'],
  [/£|\bGBP\b/i, 'GBP'],
  [/₹|\bINR\b/i, 'INR'],
  [/₩|\bKRW\b/i, 'KRW'],
  [/₽|\bRUB\b/i, 'RUB'],
  [/₺|\bTRY\b/i, 'TRY'],
  [/₫|\bVND\b/i, 'VND'],
  [/₴|\bUAH\b/i, 'UAH'],
  [/CHF/i, 'CHF'],
  [/¥|\b(?:JPY|CNY|RMB)\b/i, 'JPY'],
  [/\$|\bUSD\b/i, 'USD']
]

export function detectCurrency(input: string): string | undefined {
  const currencyCode = input.match(/\b([A-Z]{3})\b/i)?.[1]?.toUpperCase()
  return currencyCode ?? currencySymbols.find(([pattern]) => pattern.test(input))?.[1]
}

export function parseCurrencyAmount(input: string, defaultCurrency = 'USD'): { amount: number; currency: string } | null {
  const value = input.trim()
  if (!value) return null

  const currency = detectCurrency(value) ?? defaultCurrency.trim().toUpperCase()
  const numeric = value
    .replace(/\b[A-Z]{3}\b/gi, '')
    .match(/[+-]?\d[\d\s.,'’]*/)?.[0]
    .replace(/[\s'’]/g, '')
  if (!numeric) return null
  if (!/\d/.test(numeric)) return null

  const lastSeparator = Math.max(numeric.lastIndexOf(','), numeric.lastIndexOf('.'))
  const decimalPart = numeric.slice(lastSeparator + 1)
  let normalized: string
  if (lastSeparator >= 0 && decimalPart.length > 0 && decimalPart.length <= 2) {
    normalized = `${numeric.slice(0, lastSeparator).replace(/[.,]/g, '')}.${decimalPart}`
  } else {
    normalized = numeric.replace(/[.,]/g, '')
  }
  const amount = Number(normalized)
  return Number.isFinite(amount) && amount >= 0 && /^[A-Z]{3}$/.test(currency)
    ? { amount, currency }
    : null
}

export async function convertToUSD(amount: number, currency: string): Promise<USDConversion> {
  const base = currency.trim().toUpperCase()
  if (!Number.isFinite(amount) || amount < 0) throw new Error('Enter a non-negative source price.')
  if (!/^[A-Z]{3}$/.test(base)) throw new Error('The source price currency is not a valid three-letter currency code.')

  if (base === 'USD') {
    return { amount: Math.round(amount * 100) / 100, rate: 1, date: new Date().toISOString().slice(0, 10) }
  }

  let conversion = rates.get(base)
  if (!conversion) {
    const query = new URLSearchParams({ base, symbols: 'USD' })
    const response = await fetch(`https://api.frankfurter.dev/v1/latest?${query}`, {
      headers: { Accept: 'application/json' }
    })
    if (!response.ok) throw new Error(`Exchange-rate service returned ${response.status}.`)
    const payload: unknown = await response.json()
    if (!payload || typeof payload !== 'object') throw new Error('Exchange-rate service returned invalid data.')
    const data = payload as FrankfurterResponse
    const rate = data.rates?.USD
    if (typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0 || typeof data.date !== 'string') {
      throw new Error(`No current USD exchange rate is available for ${base}.`)
    }
    conversion = { amount: 0, rate, date: data.date }
    rates.set(base, conversion)
  }

  return {
    amount: Math.round(amount * conversion.rate * 100) / 100,
    rate: conversion.rate,
    date: conversion.date
  }
}

export function formatCurrency(amount: number, currency: string): string {
  const normalized = currency.trim().toUpperCase()
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency: normalized }).format(amount)
  } catch {
    return `${normalized} ${amount.toFixed(2)}`
  }
}
