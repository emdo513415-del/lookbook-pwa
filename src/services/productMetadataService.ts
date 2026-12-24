import { detectCurrency, parseCurrencyAmount } from './exchangeRateService'

export interface ProductMetadata {
  title?: string
  brand?: string
  imageURL?: string
  category?: string
  price?: number
  priceCurrency?: string
  description?: string
  tags?: string[]
  pageText?: string
}

interface MetadataProxyResponse {
  title?: unknown
  brand?: unknown
  imageURL?: unknown
  category?: unknown
  price?: unknown
  priceCurrency?: unknown
  description?: unknown
  tags?: unknown
  pageText?: unknown
}

const metadataProxyURL = import.meta.env.VITE_PRODUCT_METADATA_PROXY_URL?.trim()

function firstString(...values: unknown[]): string | undefined {
  return values.find((value): value is string => typeof value === 'string' && value.trim().length > 0)?.trim()
}

function parsePrice(value: unknown): number | undefined {
  if (typeof value !== 'number' && typeof value !== 'string') return undefined
  return parseCurrencyAmount(String(value))?.amount
}

function productFromJsonLd(value: unknown): Record<string, unknown> | undefined {
  if (Array.isArray(value)) {
    for (const entry of value) {
      const product = productFromJsonLd(entry)
      if (product) return product
    }
    return undefined
  }
  if (!value || typeof value !== 'object') return undefined

  const object = value as Record<string, unknown>
  const type = object['@type']
  const types = Array.isArray(type) ? type : [type]
  if (types.some((entry) => typeof entry === 'string' && (entry === 'Product' || entry.endsWith('/Product') || entry.endsWith('#Product')))) return object

  if (Array.isArray(object['@graph'])) return productFromJsonLd(object['@graph'])
  return undefined
}

function parseOffers(offers: unknown): { price?: number; currency?: string } {
  const offer = Array.isArray(offers) ? offers[0] : offers
  if (!offer || typeof offer !== 'object') return {}
  const record = offer as Record<string, unknown>
  const priceValue = record.price ?? record.lowPrice
  const parsedPrice = typeof priceValue === 'number' || typeof priceValue === 'string'
    ? parseCurrencyAmount(String(priceValue))
    : null
  return {
    price: parsedPrice?.amount,
    currency: firstString(record.priceCurrency)?.toUpperCase() ??
      (typeof priceValue === 'string' ? detectCurrency(priceValue) : undefined)
  }
}

function getMeta(document: Document, ...names: string[]): string | undefined {
  for (const name of names) {
    const element = document.querySelector(`meta[property="${name}"], meta[name="${name}"]`)
    const content = element?.getAttribute('content')?.trim()
    if (content) return content
  }
  return undefined
}

function currencyFromLocale(locale: string): string | undefined {
  const normalized = locale.toLowerCase().replace('_', '-')
  const region = normalized.split('-').find((part) => /^[a-z]{2}$/i.test(part))?.toUpperCase()
  const currencyByRegion: Record<string, string> = {
    AU: 'AUD',
    BR: 'BRL',
    CA: 'CAD',
    CH: 'CHF',
    CN: 'CNY',
    GB: 'GBP',
    HK: 'HKD',
    IN: 'INR',
    JP: 'JPY',
    KR: 'KRW',
    MX: 'MXN',
    NZ: 'NZD',
    SG: 'SGD',
    US: 'USD'
  }
  if (region && currencyByRegion[region]) return currencyByRegion[region]
  const language = normalized.split('-')[0]
  if (['de', 'es', 'fr', 'it', 'nl', 'pt', 'fi', 'el'].includes(language)) return 'EUR'
  return undefined
}

function absoluteImageURL(value: unknown, baseURL: string): string | undefined {
  const candidate = typeof value === 'string'
    ? value
    : Array.isArray(value) && typeof value[0] === 'string'
      ? value[0]
      : value && typeof value === 'object' && typeof (value as Record<string, unknown>).url === 'string'
        ? (value as Record<string, string>).url
        : undefined
  if (!candidate) return undefined
  try {
    const parsed = new URL(candidate, baseURL)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : undefined
  } catch {
    return undefined
  }
}

function parseHTMLMetadata(html: string, pageURL: string): ProductMetadata {
  const document = new DOMParser().parseFromString(html, 'text/html')
  let product: Record<string, unknown> | undefined
  for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      product = productFromJsonLd(JSON.parse(script.textContent ?? ''))
      if (product) break
    } catch {
      // Ignore malformed structured data and continue with other metadata.
    }
  }

  const brandValue = product?.brand
  const brand = typeof brandValue === 'string'
    ? brandValue
    : brandValue && typeof brandValue === 'object'
      ? firstString((brandValue as Record<string, unknown>).name)
      : undefined
  const offers = parseOffers(product?.offers)
  const priceCurrency = firstString(
    offers.currency,
    getMeta(document, 'product:price:currency', 'og:price:currency', 'priceCurrency', 'currency')
  )?.toUpperCase()
  const visiblePrice = document.querySelector('[itemprop="price"]')
  const priceText = firstString(
    visiblePrice?.getAttribute('content'),
    visiblePrice?.textContent,
    document.querySelector('[class*="price" i], [id*="price" i]')?.textContent,
    getMeta(document, 'product:price:amount', 'og:price:amount')
  ) ?? ''
  const siteCurrency = priceCurrency ?? detectCurrency(priceText) ??
    currencyFromLocale(getMeta(document, 'og:locale') ?? document.documentElement.lang ?? '')
  const parsedVisiblePrice = parseCurrencyAmount(priceText, siteCurrency ?? 'USD')
  const currency = siteCurrency ?? (offers.price !== undefined ? offers.currency : parsedVisiblePrice?.currency)
  const tags = [
    firstString(product?.category, getMeta(document, 'product:category')) ?? '',
    ...((getMeta(document, 'keywords') ?? '').split(','))
  ].map((tag) => tag.trim()).filter(Boolean)
  document.querySelectorAll('script, style, noscript, svg, iframe').forEach((element) => element.remove())
  const pageText = (document.body?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 12_000)

  return {
    title: firstString(product?.name, getMeta(document, 'og:title', 'twitter:title'), document.title),
    brand: firstString(brand, getMeta(document, 'product:brand')),
    imageURL: absoluteImageURL(product?.image, pageURL) ?? absoluteImageURL(getMeta(document, 'og:image', 'twitter:image'), pageURL),
    category: firstString(product?.category, getMeta(document, 'product:category')),
    price: offers.price ?? parsedVisiblePrice?.amount ?? parsePrice(getMeta(document, 'product:price:amount')),
    priceCurrency: currency,
    description: firstString(product?.description, getMeta(document, 'og:description', 'description')),
    tags: [...new Set(tags)].slice(0, 12),
    pageText
  }
}

function parseProxyResponse(value: MetadataProxyResponse, pageURL: string): ProductMetadata {
  const tags = Array.isArray(value.tags)
    ? value.tags.filter((tag): tag is string => typeof tag === 'string').map((tag) => tag.trim()).filter(Boolean)
    : []
  return {
    title: firstString(value.title),
    brand: firstString(value.brand),
    imageURL: absoluteImageURL(value.imageURL, pageURL),
    category: firstString(value.category),
    price: parsePrice(value.price),
    priceCurrency: firstString(value.priceCurrency, typeof value.price === 'string' ? parseCurrencyAmount(value.price)?.currency : undefined)?.toUpperCase(),
    description: firstString(value.description),
    tags,
    pageText: firstString(value.pageText)?.slice(0, 12_000)
  }
}

export async function fetchProductMetadata(pageURL: string, signal?: AbortSignal): Promise<ProductMetadata> {
  const parsedURL = new URL(pageURL)
  if (parsedURL.protocol !== 'https:' && parsedURL.protocol !== 'http:') {
    throw new Error('Only http and https product links can be inspected.')
  }

  if (metadataProxyURL) {
    const response = await fetch(metadataProxyURL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ url: parsedURL.toString() }),
      signal
    })
    if (!response.ok) throw new Error(`Metadata service returned ${response.status}.`)
    const result: unknown = await response.json()
    if (!result || typeof result !== 'object') throw new Error('Metadata service returned an invalid response.')
    return parseProxyResponse(result as MetadataProxyResponse, parsedURL.toString())
  }

  let response: Response
  try {
    response = await fetch(parsedURL, { headers: { Accept: 'text/html,application/xhtml+xml' }, signal })
  } catch (caught) {
    if (signal?.aborted) throw caught
    throw new Error('This site blocks direct metadata access. Configure a trusted metadata proxy and try again.')
  }
  if (!response.ok) throw new Error(`The product page returned ${response.status}.`)
  const contentType = response.headers.get('content-type') ?? ''
  if (!contentType.includes('text/html') && !contentType.includes('application/xhtml+xml')) {
    throw new Error('The link did not return an HTML product page.')
  }
  const html = (await response.text()).slice(0, 3_000_000)
  return parseHTMLMetadata(html, parsedURL.toString())
}
