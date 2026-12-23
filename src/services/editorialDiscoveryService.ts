import type { CatalogItem, RelatedArticle } from '../types/catalog'

const cacheDurationMs = 30 * 60 * 1000
const minimumRequestIntervalMs = 6000
const articleCache = new Map<string, { expiresAt: number; articles: RelatedArticle[] }>()
let lastRequestStartedAt = 0

interface SearchTerm {
  brand: string
  product: string
  label: string
}

function quoteTerm(value: string): string {
  return `"${value.replace(/["\\]/g, ' ').replace(/\s+/g, ' ').trim()}"`
}

function searchTermsFor(items: CatalogItem[]): SearchTerm[] {
  const terms: SearchTerm[] = []
  const seenBrands = new Set<string>()
  for (const item of items) {
    const brand = item.brand.trim()
    const product = item.name.trim()
    if (!product) continue
    const key = (brand || product).toLocaleLowerCase()
    if (seenBrands.has(key)) continue
    seenBrands.add(key)
    terms.push({ brand, product, label: brand || product })
    if (terms.length === 4) break
  }
  return terms
}

function parsePublishedDate(value: unknown): string {
  if (typeof value !== 'string') return ''
  const compact = value.match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/)
  const date = compact
    ? new Date(`${compact[1]}-${compact[2]}-${compact[3]}T${compact[4]}:${compact[5]}:${compact[6]}Z`)
    : new Date(value)
  return Number.isNaN(date.getTime()) ? '' : date.toISOString()
}

function isPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase()
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) return true
  if (host.startsWith('[::') || host.startsWith('[fc') || host.startsWith('[fd') || host.startsWith('[fe80')) return true
  const octets = host.split('.').map(Number)
  if (octets.length !== 4 || octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)) return false
  const [first, second] = octets
  return first === 0 || first === 10 || first === 127 || first >= 224 ||
    (first === 169 && second === 254) ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 168)
}

function safeHttpsURL(value: unknown): string {
  if (typeof value !== 'string') return ''
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && url.hostname && !isPrivateHost(url.hostname)
      ? url.toString()
      : ''
  } catch {
    return ''
  }
}

function relatedLabel(title: string, terms: SearchTerm[]): string {
  const normalizedTitle = title.toLocaleLowerCase()
  return terms.find((term) =>
    normalizedTitle.includes(term.brand.toLocaleLowerCase()) ||
    normalizedTitle.includes(term.product.toLocaleLowerCase())
  )?.label ?? terms[0]?.label ?? 'this lookbook'
}

function gdeltProxyEndpoint(): URL {
  const configuredURL = import.meta.env.VITE_GDELT_PROXY_URL?.trim()
  if (!configuredURL) {
    throw new Error('Related article search needs a trusted HTTPS GDELT proxy because the public API blocks browser requests. Configure VITE_GDELT_PROXY_URL.')
  }
  const endpoint = new URL(configuredURL)
  const isLocalDevelopment = import.meta.env.DEV && ['localhost', '127.0.0.1'].includes(endpoint.hostname)
  if (endpoint.protocol !== 'https:' && !isLocalDevelopment) {
    throw new Error('VITE_GDELT_PROXY_URL must use HTTPS.')
  }
  return endpoint
}

async function waitForSearchSlot(signal?: AbortSignal): Promise<void> {
  const delay = Math.max(0, lastRequestStartedAt + minimumRequestIntervalMs - Date.now())
  if (!delay) return
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', cancel)
      resolve()
    }, delay)
    const cancel = () => {
      clearTimeout(timer)
      reject(signal?.reason ?? new DOMException('Article search was cancelled.', 'AbortError'))
    }
    if (signal?.aborted) cancel()
    else signal?.addEventListener('abort', cancel, { once: true })
  })
}

function articleFromResult(value: unknown, terms: SearchTerm[]): RelatedArticle | null {
  if (!value || typeof value !== 'object') return null
  const result = value as Record<string, unknown>
  const sourceURL = safeHttpsURL(result.url)
  const title = typeof result.title === 'string' ? result.title.trim() : ''
  if (!sourceURL || !title) return null
  let sourceDomain = typeof result.domain === 'string' ? result.domain.trim() : ''
  if (!sourceDomain) sourceDomain = new URL(sourceURL).hostname.replace(/^www\./, '')
  return {
    id: sourceURL,
    title,
    sourceURL,
    imageURL: safeHttpsURL(result.socialimage),
    sourceDomain,
    publishedAt: parsePublishedDate(result.seendate),
    relatedTo: relatedLabel(title, terms)
  }
}

export async function discoverRelatedArticles(
  items: CatalogItem[],
  signal?: AbortSignal
): Promise<RelatedArticle[]> {
  const terms = searchTermsFor(items)
  if (!terms.length) return []

  const query = terms.map(({ brand, product }) =>
    brand && brand.toLocaleLowerCase() !== product.toLocaleLowerCase()
      ? `${quoteTerm(brand)} AND ${quoteTerm(product)}`
      : quoteTerm(product)
  ).join(' OR ')
  const cached = articleCache.get(query)
  if (cached && cached.expiresAt > Date.now()) return cached.articles

  const requestURL = gdeltProxyEndpoint()
  requestURL.search = new URLSearchParams({
    query,
    mode: 'ArtList',
    format: 'json',
    maxrecords: '12',
    sort: 'DateDesc',
    timespan: '3months',
    sourcelang: 'English'
  }).toString()
  await waitForSearchSlot(signal)
  if (signal?.aborted) throw signal.reason ?? new DOMException('Article search was cancelled.', 'AbortError')
  lastRequestStartedAt = Date.now()
  const response = await fetch(requestURL, { signal, headers: { Accept: 'application/json' } })
  const responseText = await response.text()
  let payload: unknown
  try {
    payload = JSON.parse(responseText)
  } catch {
    const message = responseText.trim().slice(0, 180)
    if (/limit requests/i.test(message)) {
      throw new Error('GDELT is temporarily rate-limiting article searches. Try again in a few seconds.')
    }
    throw new Error(message || 'Related article search returned invalid JSON.')
  }
  if (!response.ok) {
    const detail = payload && typeof payload === 'object' && 'error' in payload &&
      typeof payload.error === 'string'
      ? payload.error
      : `Related article search returned ${response.status}.`
    throw new Error(detail)
  }
  if (!payload || typeof payload !== 'object' || !Array.isArray((payload as { articles?: unknown }).articles)) {
    throw new Error('Related article search returned an invalid response.')
  }
  const articles = (payload as { articles: unknown[] }).articles
    .map((result) => articleFromResult(result, terms))
    .filter((article): article is RelatedArticle => article !== null)
    .filter((article, index, results) => results.findIndex((entry) => entry.sourceURL === article.sourceURL) === index)
    .slice(0, 8)

  articleCache.set(query, { expiresAt: Date.now() + cacheDurationMs, articles })
  return articles
}
