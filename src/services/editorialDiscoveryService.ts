import { catalogDb } from '../db/catalogDb'
import { ProductDepartment, type RelatedArticle, type RelatedArticleCache } from '../types/catalog'

const rssEndpoint = 'https://lookbook-gdelt-proxy.emdo513415.workers.dev/rss'
export const relatedArticlesCacheDurationMs = 6 * 60 * 60 * 1000

const namedEntities: Record<string, string> = {
  amp: '&',
  apos: "'",
  gt: '>',
  lt: '<',
  nbsp: '\u00a0',
  quot: '"'
}

export function decodeHtmlEntities(value: string): string {
  return value.replace(/&(#(?:x[\da-f]+|\d+)|[a-z]+);/gi, (entity, reference: string) => {
    if (reference.startsWith('#')) {
      const codePoint = reference[1]?.toLowerCase() === 'x'
        ? Number.parseInt(reference.slice(2), 16)
        : Number.parseInt(reference.slice(1), 10)
      if (!Number.isInteger(codePoint) || codePoint < 0 || codePoint > 0x10ffff || (codePoint >= 0xd800 && codePoint <= 0xdfff)) {
        return entity
      }
      return String.fromCodePoint(codePoint)
    }
    return namedEntities[reference.toLowerCase()] ?? entity
  })
}

export function cleanRelatedArticle(article: RelatedArticle): RelatedArticle {
  return {
    ...article,
    title: decodeHtmlEntities(article.title),
    summary: decodeHtmlEntities(article.summary)
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object'
}

function httpURL(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null
  } catch {
    return null
  }
}

function validDate(value: string): string {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) throw new Error('The editorial feed returned an invalid fetchedAt timestamp.')
  return date.toISOString()
}

function parseArticle(value: unknown, department: ProductDepartment, index: number): RelatedArticle {
  if (!isRecord(value) || typeof value.title !== 'string' || !value.title.trim()) {
    throw new Error(`The editorial feed returned an invalid article at position ${index + 1}.`)
  }
  if (typeof value.summary !== 'string' || typeof value.source !== 'string') {
    throw new Error(`The editorial feed returned incomplete article details at position ${index + 1}.`)
  }
  if (value.imageUrl !== null && typeof value.imageUrl !== 'string') {
    throw new Error(`The editorial feed returned an invalid imageUrl value at position ${index + 1}.`)
  }
  const url = httpURL(value.url)
  if (!url) throw new Error(`The editorial feed returned an invalid article URL at position ${index + 1}.`)
  if (value.department !== department) {
    throw new Error(`The editorial feed returned an article for the wrong department at position ${index + 1}.`)
  }
  if (value.publishedAt !== null && typeof value.publishedAt !== 'string') {
    throw new Error(`The editorial feed returned an invalid publishedAt value at position ${index + 1}.`)
  }
  const publishedAt = typeof value.publishedAt === 'string'
    ? validDate(value.publishedAt)
    : null

  return {
    id: url,
    title: decodeHtmlEntities(value.title.trim()),
    url,
    publishedAt,
    summary: typeof value.summary === 'string' ? decodeHtmlEntities(value.summary.trim()) : '',
    imageUrl: value.imageUrl === null ? null : httpURL(value.imageUrl),
    source: typeof value.source === 'string' ? value.source.trim() : '',
    department
  }
}

function parseFeed(payload: unknown, department: ProductDepartment): RelatedArticleCache {
  if (!isRecord(payload) || payload.department !== department || typeof payload.fetchedAt !== 'string' || !Array.isArray(payload.articles)) {
    throw new Error(`The editorial feed returned an invalid response for ${department}.`)
  }
  return {
    department,
    fetchedAt: validDate(payload.fetchedAt),
    articles: payload.articles.map((article, index) => parseArticle(article, department, index))
  }
}

export async function readCachedRelatedArticles(
  department: ProductDepartment
): Promise<RelatedArticleCache | undefined> {
  return catalogDb.relatedArticleCache.get(department)
}

export async function cacheRelatedArticles(feed: RelatedArticleCache): Promise<void> {
  await catalogDb.relatedArticleCache.put(feed)
}

export async function fetchRelatedArticles(
  department: ProductDepartment,
  signal?: AbortSignal
): Promise<RelatedArticleCache> {
  const url = new URL(rssEndpoint)
  url.searchParams.set('department', department)
  let response: Response
  try {
    response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal
    })
  } catch (caught) {
    if (signal?.aborted) throw caught
    throw new Error('The editorial feed could not be reached. Check your connection or the Worker’s CORS settings, then try again.')
  }
  const responseText = await response.text()
  if (!response.ok) {
    let detail = `The editorial feed is temporarily unavailable (HTTP ${response.status}). Try again.`
    try {
      const errorPayload: unknown = JSON.parse(responseText)
      if (isRecord(errorPayload) && typeof errorPayload.error === 'string') detail = errorPayload.error
    } catch {
      // Keep non-JSON upstream failures generic.
    }
    throw new Error(detail || `Editorial feed returned ${response.status}.`)
  }

  let payload: unknown
  try {
    payload = JSON.parse(responseText)
  } catch {
    throw new Error('The editorial feed returned invalid JSON.')
  }
  return parseFeed(payload, department)
}
