import { catalogDb } from '../db/catalogDb'
import { createUUID } from '../utils/createUUID'
import { catalogItemToNotionProperties, notionPageToCatalogItem, type NotionPage } from './notionMapper'
import type { AppSettings, BrandMeta, CatalogItem, NotionLink } from '../types/catalog'

const notionVersion = '2022-06-28'
const directApiRoot = 'https://api.notion.com/v1'

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds))
}

function apiRoot(): string {
  const proxy = import.meta.env.VITE_NOTION_PROXY_URL?.trim().replace(/\/+$/, '')
  return proxy ? `${proxy}/v1` : directApiRoot
}

function isNotionPage(value: unknown): value is NotionPage {
  if (!value || typeof value !== 'object') return false
  const page = value as Record<string, unknown>
  return typeof page.id === 'string' && !!page.properties && typeof page.properties === 'object'
}

async function notionRequest<T>(
  settings: AppSettings,
  path: string,
  method: 'GET' | 'POST' | 'PATCH',
  body?: unknown
): Promise<T> {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const response = await fetch(`${apiRoot()}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${settings.notionApiKey}`,
        'Notion-Version': notionVersion,
        'Content-Type': 'application/json'
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    })

    if (response.ok) return response.json() as Promise<T>

    const detail = await response.text()
    const retryable = response.status === 429 || response.status >= 500
    if (!retryable || attempt === 3) {
      throw new Error(`Notion sync failed (${response.status}): ${detail || response.statusText}`)
    }

    const retryAfter = Number(response.headers.get('Retry-After'))
    await wait(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 500 * (2 ** attempt))
  }
  throw new Error('Notion sync stopped after repeated retryable errors.')
}

async function fetchDatabasePages(settings: AppSettings): Promise<NotionPage[]> {
  const pages: NotionPage[] = []
  let cursor: string | undefined

  do {
    const result = await notionRequest<{
      results: unknown[]
      has_more: boolean
      next_cursor: string | null
    }>(settings, `/databases/${encodeURIComponent(settings.notionDatabaseId)}/query`, 'POST', {
      page_size: 100,
      ...(cursor ? { start_cursor: cursor } : {})
    })
    for (const resultPage of result.results) {
      if (!isNotionPage(resultPage)) throw new Error('Notion returned a database result with an invalid page shape.')
      pages.push(resultPage)
    }
    cursor = result.has_more ? result.next_cursor ?? undefined : undefined
  } while (cursor)

  return pages
}

async function upsertBrandMetadata(items: CatalogItem[]): Promise<void> {
  const existing = await catalogDb.brandMeta.toArray()
  const metadata = new Map<string, BrandMeta>(existing.map((brand) => [brand.brandName, brand]))
  for (const item of items) {
    if (!metadata.has(item.brand)) metadata.set(item.brand, { brandName: item.brand, lastSeenAt: null })
  }
  await catalogDb.brandMeta.bulkPut([...metadata.values()])
}

export async function syncNotion(settings: AppSettings): Promise<{ pulled: number; pushed: number }> {
  if (!settings.notionApiKey.trim() || !settings.notionDatabaseId.trim()) {
    throw new Error('Enter both a Notion integration key and database ID before syncing.')
  }

  const remotePages = await fetchDatabasePages(settings)
  const pageLinks: NotionLink[] = []
  const pulledItems: CatalogItem[] = []
  const locallyPreferredItems: CatalogItem[] = []

  for (const page of remotePages) {
    const link = await catalogDb.notionLinks.where('notionPageId').equals(page.id).first()
    const remoteItem = notionPageToCatalogItem(page, link?.catalogItemId ?? createUUID())
    let existingLocalItem = link
      ? await catalogDb.catalogItems.get(link.catalogItemId)
      : remoteItem.url
        ? await catalogDb.catalogItems.where('url').equals(remoteItem.url).first()
        : undefined

    if (!link && existingLocalItem) {
      const existingLink = await catalogDb.notionLinks.get(existingLocalItem.id)
      if (existingLink && existingLink.notionPageId !== page.id) existingLocalItem = undefined
    }

    const remoteEditedAt = page.last_edited_time ?? new Date().toISOString()
    const localEditedAt = link?.localUpdatedAt ?? (!link && existingLocalItem ? new Date().toISOString() : '')
    const localWins = Boolean(
      existingLocalItem &&
      localEditedAt &&
      Date.parse(localEditedAt) > Date.parse(remoteEditedAt)
    ) || Boolean(!link && existingLocalItem)
    const localId = link?.catalogItemId ?? existingLocalItem?.id ?? remoteItem.id
    const syncedAt = new Date().toISOString()

    if (localWins && existingLocalItem) {
      locallyPreferredItems.push(existingLocalItem)
    } else {
      pulledItems.push({ ...remoteItem, id: localId })
    }
    pageLinks.push({
      catalogItemId: localId,
      notionPageId: page.id,
      lastSyncedAt: syncedAt,
      localUpdatedAt: localWins ? localEditedAt || syncedAt : null,
      remoteEditedAt
    })
  }

  await catalogDb.transaction('rw', catalogDb.catalogItems, catalogDb.notionLinks, async () => {
    if (pulledItems.length) await catalogDb.catalogItems.bulkPut(pulledItems)
    if (pageLinks.length) await catalogDb.notionLinks.bulkPut(pageLinks)
  })
  await upsertBrandMetadata([...pulledItems, ...locallyPreferredItems])

  let pushed = 0
  const localItems = await catalogDb.catalogItems.toArray()
  for (const item of localItems) {
    if (pushed > 0) await wait(350)
    const link = await catalogDb.notionLinks.get(item.id)
    const page = link
      ? await notionRequest<{ id: string; last_edited_time?: string }>(settings, `/pages/${encodeURIComponent(link.notionPageId)}`, 'PATCH', {
          properties: catalogItemToNotionProperties(item)
        })
      : await notionRequest<{ id: string; last_edited_time?: string }>(settings, '/pages', 'POST', {
          parent: { database_id: settings.notionDatabaseId },
          properties: catalogItemToNotionProperties(item)
        })

    const syncedAt = new Date().toISOString()
    await catalogDb.notionLinks.put({
      catalogItemId: item.id,
      notionPageId: page.id,
      lastSyncedAt: syncedAt,
      localUpdatedAt: null,
      remoteEditedAt: page.last_edited_time ?? syncedAt
    })
    pushed += 1
  }

  return { pulled: pulledItems.length, pushed }
}
