import Dexie, { type EntityTable } from 'dexie'
import type {
  AppSettings,
  BrandMeta,
  CatalogItem,
  DepartmentRecord,
  EditorialArticle,
  NotionLink,
  RecommendationHistory,
  RelatedArticleCache,
  SettingsRecord,
  TagRecord,
  WeeklyFeedRecord
} from '../types/catalog'
import { defaultSettings } from '../types/catalog'

class LookbookDatabase extends Dexie {
  catalogItems!: EntityTable<CatalogItem, 'id'>
  brandMeta!: EntityTable<BrandMeta, 'brandName'>
  articles!: EntityTable<EditorialArticle, 'id'>
  settings!: EntityTable<SettingsRecord, 'key'>
  notionLinks!: EntityTable<NotionLink, 'catalogItemId'>
  recommendationHistory!: EntityTable<RecommendationHistory, 'id'>
  relatedArticleCache!: EntityTable<RelatedArticleCache, 'department'>
  weeklyFeed!: EntityTable<WeeklyFeedRecord, 'key'>
  departments!: EntityTable<DepartmentRecord, 'name'>
  tags!: EntityTable<TagRecord, 'name'>

  constructor() {
    super('forme-lookbook')
    this.version(2).stores({
      catalogItems: 'id, department, brand, status, addedDate, url, *tags',
      brandMeta: 'brandName, lastSeenAt',
      articles: 'id, department, addedDate',
      settings: 'key',
      notionLinks: 'catalogItemId, notionPageId',
      recommendationHistory: 'id, createdAt'
    })
    this.version(3).stores({
      catalogItems: 'id, department, brand, status, addedDate, url, *tags',
      brandMeta: 'brandName, lastSeenAt',
      articles: 'id, department, addedDate',
      settings: 'key',
      notionLinks: 'catalogItemId, notionPageId',
      recommendationHistory: 'id, createdAt',
      weeklyFeed: 'key'
    })
    this.version(4).stores({
      catalogItems: 'id, department, brand, status, addedDate, url, *tags',
      brandMeta: 'brandName, lastSeenAt',
      articles: 'id, department, addedDate',
      settings: 'key',
      notionLinks: 'catalogItemId, notionPageId',
      recommendationHistory: 'id, createdAt',
      weeklyFeed: 'key',
      relatedArticleCache: 'department'
    })
    this.version(5).stores({
      catalogItems: 'id, department, brand, status, addedDate, url, *tags',
      brandMeta: 'brandName, lastSeenAt',
      articles: 'id, department, addedDate',
      settings: 'key',
      notionLinks: 'catalogItemId, notionPageId',
      recommendationHistory: 'id, createdAt',
      weeklyFeed: 'key',
      relatedArticleCache: 'department',
      departments: 'name'
    })
    this.version(6).stores({
      catalogItems: 'id, department, brand, status, addedDate, url, *tags',
      brandMeta: 'brandName, lastSeenAt',
      articles: 'id, department, addedDate',
      settings: 'key',
      notionLinks: 'catalogItemId, notionPageId',
      recommendationHistory: 'id, createdAt',
      weeklyFeed: 'key',
      relatedArticleCache: 'department',
      departments: 'name',
      tags: 'name'
    })
  }
}

export const catalogDb = new LookbookDatabase()

export async function readAppSettings(): Promise<AppSettings> {
  const record = await catalogDb.settings.get('app')
  return record ? { ...defaultSettings, ...record.value } : { ...defaultSettings }
}

export async function writeAppSettings(value: AppSettings): Promise<void> {
  await catalogDb.settings.put({ key: 'app', value })
}
