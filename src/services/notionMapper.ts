import {
  defaultDepartments,
  NotionPropertyKey,
  ProductDepartment,
  type ItemInteractionStatus,
  type CatalogItem
} from '../types/catalog'

type NotionRichText = { plain_text?: string; text?: { content?: string } }
type NotionProperty = {
  title?: NotionRichText[]
  rich_text?: NotionRichText[]
  select?: { name?: string } | null
  status?: { name?: string } | null
  multi_select?: { name?: string }[]
  number?: number | null
  url?: string | null
  date?: { start?: string } | null
}
export type NotionPage = { id: string; last_edited_time?: string; properties: Record<string, NotionProperty> }

function richText(value: NotionProperty | undefined): string {
  return (value?.title ?? value?.rich_text ?? [])
    .map((part) => part.plain_text ?? part.text?.content ?? '')
    .join('')
}

function selectName(value: NotionProperty | undefined): string {
  return value?.select?.name ?? value?.status?.name ?? ''
}

function notesForNotion(item: CatalogItem): string {
  const notes = item.notesAndSpecs.trimEnd()
  const metadata = {
    description: item.description,
    sourcePrice: item.sourcePrice,
    sourceCurrency: item.sourceCurrency,
    exchangeRate: item.exchangeRate,
    exchangeRateDate: item.exchangeRateDate,
    featuredCount: item.featuredCount,
    lastFeaturedAt: item.lastFeaturedAt,
    nextFeaturedAt: item.nextFeaturedAt,
    ownership: item.ownership ?? 'unowned'
  }
  if (Object.values(metadata).every((value) => value === undefined)) return notes
  return `${notes}${notes ? '\n' : ''}[FORME_META_V1:${JSON.stringify(metadata)}]`
}

function notesFromNotion(value: string): Pick<CatalogItem,
  'notesAndSpecs' | 'description' | 'sourcePrice' | 'sourceCurrency' | 'exchangeRate' | 'exchangeRateDate' |
  'featuredCount' | 'lastFeaturedAt' | 'nextFeaturedAt'
> & { ownership?: CatalogItem['ownership'] } {
  const match = value.match(/\n?\[FORME_(?:META|PRICE)_V1:(\{[^\n]*\})\]$/)
  if (!match || match.index === undefined) return { notesAndSpecs: value }
  try {
    const metadata: unknown = JSON.parse(match[1])
    if (!metadata || typeof metadata !== 'object') return { notesAndSpecs: value }
    const record = metadata as Record<string, unknown>
    return {
      notesAndSpecs: value.slice(0, match.index).trimEnd(),
      ...(typeof record.description === 'string' ? { description: record.description } : {}),
      ...(typeof record.sourcePrice === 'number' && record.sourcePrice >= 0 ? { sourcePrice: record.sourcePrice } : {}),
      ...(typeof record.sourceCurrency === 'string' && /^[A-Z]{3}$/.test(record.sourceCurrency) ? { sourceCurrency: record.sourceCurrency } : {}),
      ...(typeof record.exchangeRate === 'number' ? { exchangeRate: record.exchangeRate } : {}),
      ...(typeof record.exchangeRateDate === 'string' ? { exchangeRateDate: record.exchangeRateDate } : {}),
      ...(typeof record.featuredCount === 'number' && Number.isInteger(record.featuredCount) && record.featuredCount >= 0 ? { featuredCount: record.featuredCount } : {}),
      ...(typeof record.lastFeaturedAt === 'string' && Number.isFinite(Date.parse(record.lastFeaturedAt)) ? { lastFeaturedAt: record.lastFeaturedAt } : {}),
      ...(typeof record.nextFeaturedAt === 'string' && Number.isFinite(Date.parse(record.nextFeaturedAt)) ? { nextFeaturedAt: record.nextFeaturedAt } : {}),
      ...(record.ownership === 'owned' || record.ownership === 'unowned' ? { ownership: record.ownership } : {})
    }
  } catch {
    return { notesAndSpecs: value }
  }
}

export function catalogItemToNotionProperties(
  item: CatalogItem,
  statusType: 'select' | 'status' = 'select',
  statusName: string = item.status
): Record<NotionPropertyKey, unknown> {
  return {
    [NotionPropertyKey.Name]: { title: [{ text: { content: item.name } }] },
    [NotionPropertyKey.Brand]: { rich_text: [{ text: { content: item.brand } }] },
    [NotionPropertyKey.Department]: { select: { name: item.department } },
    [NotionPropertyKey.ImageURL]: { url: item.imageURL || null },
    [NotionPropertyKey.Price]: { number: item.price },
    [NotionPropertyKey.Tags]: { multi_select: item.tags.map((name) => ({ name })) },
    [NotionPropertyKey.Status]: statusType === 'status'
      ? { status: { name: statusName } }
      : { select: { name: statusName } },
    [NotionPropertyKey.AddedDate]: { date: { start: item.addedDate.slice(0, 10) } },
    [NotionPropertyKey.NotesAndSpecs]: { rich_text: [{ text: { content: notesForNotion(item) } }] },
    [NotionPropertyKey.URL]: { url: item.url || null }
  }
}

export function notionPageToCatalogItem(
  page: NotionPage,
  localId: string,
  availableDepartments: string[] = defaultDepartments
): CatalogItem {
  const properties = page.properties
  const department = selectName(properties[NotionPropertyKey.Department])
  const status = selectName(properties[NotionPropertyKey.Status]).toLowerCase() || 'neutral'
  const name = richText(properties[NotionPropertyKey.Name])

  if (!name) throw new Error(`Notion page ${page.id} has no Name value.`)
  if (!availableDepartments.includes(department)) {
    throw new Error(`Notion page "${name}" has an unsupported Department: "${department}".`)
  }
  if (!['neutral', 'liked', 'disliked', 'shortlisted'].includes(status)) {
    throw new Error(`Notion page "${name}" has an unsupported Status: "${status}".`)
  }

  const addedDate = properties[NotionPropertyKey.AddedDate]?.date?.start ?? new Date().toISOString()
  const priceNotes = notesFromNotion(richText(properties[NotionPropertyKey.NotesAndSpecs]))
  return {
    id: localId,
    name,
    brand: richText(properties[NotionPropertyKey.Brand]),
    department: department as ProductDepartment,
    imageURL: properties[NotionPropertyKey.ImageURL]?.url ?? '',
    price: properties[NotionPropertyKey.Price]?.number ?? null,
    tags: (properties[NotionPropertyKey.Tags]?.multi_select ?? []).map((tag) => tag.name ?? ''),
    status: status as ItemInteractionStatus,
    ownership: priceNotes.ownership ?? 'unowned',
    addedDate,
    ...priceNotes,
    url: properties[NotionPropertyKey.URL]?.url ?? ''
  }
}
