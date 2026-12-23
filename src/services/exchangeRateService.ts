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
