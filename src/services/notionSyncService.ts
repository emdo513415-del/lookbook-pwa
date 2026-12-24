import { catalogDb } from '../db/catalogDb'
import { uniqueTags } from './tagSuggestionService'
import { createUUID } from '../utils/createUUID'
import { catalogItemToNotionProperties, notionPageToCatalogItem, type NotionPage } from './notionMapper'
import { defaultDepartments, NotionPropertyKey, type AppSettings, type BrandMeta, type CatalogItem, type ItemInteractionStatus, type NotionLink } from '../types/catalog'

const notionVersion = '2022-06-28'
const directApiRoot = 'https://api.notion.com/v1'
const defaultDatabaseName = 'FORME Lookbook'
const brandIndexPropertyName = 'Brand Index'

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

async function getStatusPropertyConfiguration(settings: AppSettings): Promise<{
  type: 'select' | 'status'
  statusNames: Map<ItemInteractionStatus, string>
}> {
  const database = await notionRequest<{
    properties?: Record<string, {
      type?: string
      select?: { options?: Array<{ name?: string }> }
      status?: { options?: Array<{ name?: string }> }
    }>
  }>(settings, `/databases/${encodeURIComponent(settings.notionDatabaseId)}`, 'GET')
  const statusProperty = database.properties?.[NotionPropertyKey.Status]
  const propertyType = statusProperty?.type
  if (propertyType === 'select') return { type: 'select', statusNames: new Map() }
  if (propertyType === 'status') {
    const expectedStatuses: ItemInteractionStatus[] = ['neutral', 'liked', 'disliked', 'shortlisted']
    const options = statusProperty?.status?.options ?? []
    const statusNames = new Map<ItemInteractionStatus, string>()
    const missingStatuses: string[] = []
    for (const status of expectedStatuses) {
      const optionName = options.find((option) => option.name?.toLowerCase() === status)?.name
      if (optionName) statusNames.set(status, optionName)
      else missingStatuses.push(status)
    }
    if (missingStatuses.length) {
      throw new Error(`Notion's native Status property is missing options: ${missingStatuses.join(', ')}. Add these options in Notion or change the property to Select.`)
    }
    return { type: 'status', statusNames }
  }
  throw new Error(`Notion database property "${NotionPropertyKey.Status}" must be a select or status property; found ${propertyType ?? 'no property'}.`)
}

async function ensureDepartmentOptions(
  settings: AppSettings,
  departmentNames: string[],
  removeUnused = false
): Promise<void> {
  const database = await notionRequest<{
    properties?: Record<string, {
      type?: string
      select?: { options?: Array<{ name?: string; color?: string }> }
    }>
  }>(settings, `/databases/${encodeURIComponent(settings.notionDatabaseId)}`, 'GET')
  const property = database.properties?.[NotionPropertyKey.Department]
  if (property?.type !== 'select') {
    throw new Error(`Notion database property "${NotionPropertyKey.Department}" must be a select property.`)
  }
  const options = property.select?.options ?? []
  const desiredNames = new Set(departmentNames)
  const retainedOptions = removeUnused
    ? options.filter((option) => option.name && desiredNames.has(option.name))
    : options
  const existingNames = new Set(retainedOptions.map((option) => option.name).filter((name): name is string => Boolean(name)))
  const missingNames = departmentNames.filter((name) => !existingNames.has(name))
  if (!missingNames.length && retainedOptions.length === options.length) return

  await notionRequest<unknown>(
    settings,
    `/databases/${encodeURIComponent(settings.notionDatabaseId)}`,
    'PATCH',
    {
      properties: {
        [NotionPropertyKey.Department]: {
          select: {
            options: [
              ...retainedOptions.map(({ name, color }) => ({ name, ...(color ? { color } : {}) })),
              ...missingNames.map((name) => ({ name }))
            ]
          }
        }
      }
    }
  )
}

async function ensureMultiSelectOptions(
  settings: AppSettings,
  propertyName: string,
  optionNames: string[],
  removeUnused = false
): Promise<void> {
  const database = await notionRequest<{
    properties?: Record<string, {
      type?: string
      multi_select?: { options?: Array<{ name?: string; color?: string }> }
    }>
  }>(settings, `/databases/${encodeURIComponent(settings.notionDatabaseId)}`, 'GET')
  const property = database.properties?.[propertyName]
  if (property?.type !== 'multi_select') {
    throw new Error(`Notion database property "${propertyName}" must be a multi-select property.`)
  }
  const options = property.multi_select?.options ?? []
  const desiredNames = new Set(optionNames)
  const retainedOptions = removeUnused
    ? options.filter((option) => option.name && desiredNames.has(option.name))
    : options
  const existingNames = new Set(retainedOptions.map((option) => option.name).filter((name): name is string => Boolean(name)))
  const missingNames = optionNames.filter((name) => !existingNames.has(name))
  if (!missingNames.length && retainedOptions.length === options.length) return

  await notionRequest<unknown>(
    settings,
    `/databases/${encodeURIComponent(settings.notionDatabaseId)}`,
    'PATCH',
    {
      properties: {
        [propertyName]: {
          multi_select: {
            options: [
              ...retainedOptions.map(({ name, color }) => ({ name, ...(color ? { color } : {}) })),
              ...missingNames.map((name) => ({ name }))
            ]
          }
        }
      }
    }
  )
}

async function ensureBrandIndexProperty(settings: AppSettings): Promise<void> {
  const database = await notionRequest<{
    properties?: Record<string, { type?: string }>
  }>(settings, `/databases/${encodeURIComponent(settings.notionDatabaseId)}`, 'GET')
  const property = database.properties?.[brandIndexPropertyName]
  if (property) {
    if (property.type !== 'multi_select') {
      throw new Error(`Notion database property "${brandIndexPropertyName}" must be a multi-select property.`)
    }
    return
  }
  await notionRequest<unknown>(
    settings,
    `/databases/${encodeURIComponent(settings.notionDatabaseId)}`,
    'PATCH',
    {
      properties: {
        [brandIndexPropertyName]: { multi_select: { options: [] } }
      }
    }
  )
}

function normalizeNotionId(value: string, label: string): string {
  const match = value.trim().match(/[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}/i)
  if (!match) throw new Error(`Enter a valid Notion ${label} or URL.`)
  return match[0].replaceAll('-', '')
}

interface NotionDatabaseSummary {
  id: string
  title?: Array<{ plain_text?: string; text?: { content?: string } }>
  parent?: { type?: string; page_id?: string }
}

async function findOrCreateDatabase(settings: AppSettings, departmentNames: string[]): Promise<{ databaseId: string; created: boolean }> {
  if (settings.notionDatabaseId.trim()) {
    return { databaseId: normalizeNotionId(settings.notionDatabaseId, 'database ID'), created: false }
  }
  if (!settings.notionParentPageId.trim()) {
    throw new Error('Add a Notion parent page ID to let FORME find or create its database automatically.')
  }

  const parentPageId = normalizeNotionId(settings.notionParentPageId, 'parent page ID')
  let cursor: string | undefined
  do {
    const search = await notionRequest<{
      results: NotionDatabaseSummary[]
      has_more: boolean
      next_cursor: string | null
    }>(settings, '/search', 'POST', {
      query: defaultDatabaseName,
      filter: { property: 'object', value: 'database' },
      page_size: 100,
      ...(cursor ? { start_cursor: cursor } : {})
    })
    const existing = search.results.find((database) => {
      const title = database.title?.map((part) => part.plain_text ?? part.text?.content ?? '').join('').trim()
      return title === defaultDatabaseName && database.parent?.page_id?.replaceAll('-', '').toLowerCase() === parentPageId.toLowerCase()
    })
    if (existing) return { databaseId: normalizeNotionId(existing.id, 'database ID'), created: false }
    cursor = search.has_more ? search.next_cursor ?? undefined : undefined
  } while (cursor)

  const properties = {
    [NotionPropertyKey.Name]: { title: {} },
    [NotionPropertyKey.Brand]: { rich_text: {} },
    [NotionPropertyKey.Department]: { select: { options: departmentNames.map((name) => ({ name })) } },
    [NotionPropertyKey.ImageURL]: { url: {} },
    [NotionPropertyKey.Price]: { number: { format: 'dollar' } },
    [NotionPropertyKey.Tags]: { multi_select: { options: [] } },
    [brandIndexPropertyName]: { multi_select: { options: [] } },
    [NotionPropertyKey.Status]: { select: { options: ['neutral', 'liked', 'disliked', 'shortlisted'].map((name) => ({ name })) } },
    [NotionPropertyKey.AddedDate]: { date: {} },
    [NotionPropertyKey.NotesAndSpecs]: { rich_text: {} },
    [NotionPropertyKey.URL]: { url: {} }
  }
  const created = await notionRequest<{ id: string }>(settings, '/databases', 'POST', {
    parent: { type: 'page_id', page_id: parentPageId },
    title: [{ type: 'text', text: { content: defaultDatabaseName } }],
    properties
  })
  return { databaseId: normalizeNotionId(created.id, 'database ID'), created: true }
}

async function upsertBrandMetadata(items: CatalogItem[]): Promise<void> {
  const existing = await catalogDb.brandMeta.toArray()
  const metadata = new Map<string, BrandMeta>(existing.map((brand) => [brand.brandName, brand]))
  for (const item of items) {
    if (!metadata.has(item.brand)) metadata.set(item.brand, { brandName: item.brand, lastSeenAt: null })
  }
  await catalogDb.brandMeta.bulkPut([...metadata.values()])
}

export async function syncNotion(settings: AppSettings): Promise<{
  pulled: number
  pushed: number
  removed: number
  databaseId: string
  databaseCreated: boolean
}> {
  if (!settings.notionApiKey.trim()) throw new Error('Enter a Notion integration key before syncing.')
  const savedDepartments = await catalogDb.departments.toArray()
  const departmentNames = savedDepartments.length
    ? savedDepartments.map((department) => department.name)
    : defaultDepartments
  const savedTagNames = await catalogDb.tags.toArray()
  const savedBrands = await catalogDb.brandMeta.toArray()
  const localTagItems = await catalogDb.catalogItems.toArray()
  const tagNames = uniqueTags([
    ...savedTagNames.map((tag) => tag.name),
    ...localTagItems.flatMap((item) => item.tags)
  ])
  const brandNames = [...new Map(
    [...savedBrands.map((brand) => brand.brandName), ...localTagItems.map((item) => item.brand)]
      .map((name) => [name.trim().toLocaleLowerCase(), name.trim()])
  ).values()].sort((left, right) => left.localeCompare(right))
  const database = await findOrCreateDatabase(settings, departmentNames)
  const syncSettings = { ...settings, notionDatabaseId: database.databaseId }
  await ensureBrandIndexProperty(syncSettings)
  await ensureDepartmentOptions(syncSettings, departmentNames)
  await ensureMultiSelectOptions(syncSettings, NotionPropertyKey.Tags, tagNames)
  await ensureMultiSelectOptions(syncSettings, brandIndexPropertyName, brandNames)
  const statusProperty = await getStatusPropertyConfiguration(syncSettings)

  const remotePages = await fetchDatabasePages(syncSettings)
  const remotePageIds = new Set(remotePages.map((page) => page.id))
  const existingLinks = await catalogDb.notionLinks.toArray()
  const staleLinks = existingLinks.filter((link) =>
    (link.notionDatabaseId ?? database.databaseId) === database.databaseId &&
    !remotePageIds.has(link.notionPageId)
  )
  const pageLinks: NotionLink[] = []
  const pulledItems: CatalogItem[] = []
  const locallyPreferredItems: CatalogItem[] = []

  for (const page of remotePages) {
    const link = await catalogDb.notionLinks.where('notionPageId').equals(page.id).first()
    const remoteItem = notionPageToCatalogItem(page, link?.catalogItemId ?? createUUID(), departmentNames)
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
      pulledItems.push({
        ...remoteItem,
        id: localId,
        featuredCount: remoteItem.featuredCount ?? existingLocalItem?.featuredCount,
        lastFeaturedAt: remoteItem.lastFeaturedAt ?? existingLocalItem?.lastFeaturedAt,
        nextFeaturedAt: remoteItem.nextFeaturedAt ?? existingLocalItem?.nextFeaturedAt
      })
    }
    pageLinks.push({
      catalogItemId: localId,
      notionPageId: page.id,
      notionDatabaseId: database.databaseId,
      lastSyncedAt: syncedAt,
      localUpdatedAt: localWins ? localEditedAt || syncedAt : null,
      remoteEditedAt
    })
  }

  await catalogDb.transaction('rw', catalogDb.catalogItems, catalogDb.notionLinks, catalogDb.weeklyFeed, async () => {
    const removedItemIds = staleLinks.map((link) => link.catalogItemId)
    if (removedItemIds.length) {
      await catalogDb.catalogItems.bulkDelete(removedItemIds)
      await catalogDb.notionLinks.bulkDelete(removedItemIds)
      const currentFeed = await catalogDb.weeklyFeed.get('main')
      if (currentFeed) {
        await catalogDb.weeklyFeed.put({
          ...currentFeed,
          itemIds: currentFeed.itemIds.filter((id) => !removedItemIds.includes(id))
        })
      }
    }
    if (pulledItems.length) await catalogDb.catalogItems.bulkPut(pulledItems)
    if (pageLinks.length) await catalogDb.notionLinks.bulkPut(pageLinks)
  })
  await upsertBrandMetadata([...pulledItems, ...locallyPreferredItems])

  let pushed = 0
  const localItems = await catalogDb.catalogItems.toArray()
  for (const item of localItems) {
    if (pushed > 0) await wait(350)
    const storedLink = await catalogDb.notionLinks.get(item.id)
    const link = storedLink && (storedLink.notionDatabaseId ?? database.databaseId) === database.databaseId
      ? storedLink
      : undefined
    const page = link
      ? await notionRequest<{ id: string; last_edited_time?: string }>(syncSettings, `/pages/${encodeURIComponent(link.notionPageId)}`, 'PATCH', {
          properties: catalogItemToNotionProperties(item, statusProperty.type, statusProperty.statusNames.get(item.status) ?? item.status)
        })
      : await notionRequest<{ id: string; last_edited_time?: string }>(syncSettings, '/pages', 'POST', {
          parent: { database_id: database.databaseId },
          properties: catalogItemToNotionProperties(item, statusProperty.type, statusProperty.statusNames.get(item.status) ?? item.status)
        })

    const syncedAt = new Date().toISOString()
    await catalogDb.notionLinks.put({
      catalogItemId: item.id,
      notionPageId: page.id,
      notionDatabaseId: database.databaseId,
      lastSyncedAt: syncedAt,
      localUpdatedAt: null,
      remoteEditedAt: page.last_edited_time ?? syncedAt
    })
    pushed += 1
  }

  const finalItems = await catalogDb.catalogItems.toArray()
  const finalTags = await catalogDb.tags.toArray()
  const finalBrands = await catalogDb.brandMeta.toArray()
  await ensureDepartmentOptions(syncSettings, departmentNames, true)
  await ensureMultiSelectOptions(
    syncSettings,
    NotionPropertyKey.Tags,
    uniqueTags([...finalTags.map((tag) => tag.name), ...finalItems.flatMap((item) => item.tags)]),
    true
  )
  const finalBrandNames = [...new Map(
    [...finalBrands.map((brand) => brand.brandName), ...finalItems.map((item) => item.brand)]
      .map((name) => [name.trim().toLocaleLowerCase(), name.trim()])
  ).values()].sort((left, right) => left.localeCompare(right))
  await ensureMultiSelectOptions(syncSettings, brandIndexPropertyName, finalBrandNames, true)

  return {
    pulled: pulledItems.length,
    pushed,
    removed: staleLinks.length,
    databaseId: database.databaseId,
    databaseCreated: database.created
  }
}

export async function archiveNotionPage(settings: AppSettings, notionPageId: string): Promise<void> {
  if (!settings.notionApiKey.trim()) throw new Error('Enter a Notion integration key before deleting this synced item.')
  await notionRequest<unknown>(
    settings,
    `/pages/${encodeURIComponent(notionPageId)}`,
    'PATCH',
    { archived: true }
  )
}
