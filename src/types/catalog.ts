export const ProductDepartment = {
  Wardrobe: 'Wardrobe',
  HomeAndLiving: 'Home & Living',
  Kitchen: 'Kitchen',
  HobbyAndCrafts: 'Hobby & Crafts',
  CosmeticsAndHygiene: 'Cosmetics & Hygiene',
  EDC: 'EDC',
  ArtAndMedia: 'Art & Media'
} as const

export type ProductDepartment = string
export const defaultDepartments: ProductDepartment[] = Object.values(ProductDepartment)
export const departments = defaultDepartments

export type ItemInteractionStatus = 'neutral' | 'liked' | 'disliked' | 'shortlisted'
export type ItemOwnership = 'owned' | 'unowned'

export interface CatalogItem {
  id: string
  name: string
  brand: string
  department: ProductDepartment
  imageURL: string
  price: number | null
  description?: string
  sourcePrice?: number
  sourceCurrency?: string
  exchangeRate?: number
  exchangeRateDate?: string
  featuredCount?: number
  lastFeaturedAt?: string
  nextFeaturedAt?: string
  tags: string[]
  status: ItemInteractionStatus
  ownership: ItemOwnership
  addedDate: string
  notesAndSpecs: string
  url: string
}

export interface BrandMeta {
  brandName: string
  lastSeenAt: string | null
}

export interface DepartmentRecord {
  name: ProductDepartment
}

export interface TagRecord {
  name: string
}

export interface EditorialArticle {
  id: string
  title: string
  department: ProductDepartment
  author: string
  sourceURL: string
  body: string
  keySummary: string
  addedDate: string
}

export interface RelatedArticle {
  id: string
  title: string
  url: string
  publishedAt: string | null
  summary: string
  imageUrl: string | null
  source: string
  department: ProductDepartment
}

export interface RelatedArticleCache {
  department: ProductDepartment
  fetchedAt: string
  articles: RelatedArticle[]
}

export interface MagazineSpread {
  id: string
  department: ProductDepartment
  title: string
  eyebrow: string
  introduction: string
  pullQuote: string
}

export interface AppSettings {
  onboardingComplete: boolean
  notionApiKey: string
  notionDatabaseId: string
  notionParentPageId: string
  aiEndpoint: string
  aiApiKey: string
  aiModel: string
}

export interface SettingsRecord {
  key: 'app'
  value: AppSettings
}

export interface NotionLink {
  catalogItemId: string
  notionPageId: string
  notionDatabaseId?: string
  lastSyncedAt: string
  localUpdatedAt?: string | null
  remoteEditedAt?: string | null
}

export interface RecommendationHistory {
  id: string
  itemIds: string[]
  createdAt: string
}

export interface WeeklyFeedRecord {
  key: 'main'
  weekKey: string
  itemIds: string[]
}

export enum NotionPropertyKey {
  Name = 'Name',
  Brand = 'Brand',
  Department = 'Department',
  ImageURL = 'Image URL',
  Price = 'Price',
  Tags = 'Tags',
  Status = 'Status',
  AddedDate = 'Added Date',
  NotesAndSpecs = 'Notes/Specs',
  URL = 'URL'
}

export const defaultSettings: AppSettings = {
  onboardingComplete: false,
  notionApiKey: '',
  notionDatabaseId: '',
  notionParentPageId: '',
  aiEndpoint: '',
  aiApiKey: '',
  aiModel: ''
}
