import { createContext } from 'react'
import type { AppSettings, BrandMeta, CatalogItem, EditorialArticle, ProductDepartment } from '../types/catalog'

export interface CatalogContextValue {
  items: CatalogItem[]
  brands: BrandMeta[]
  departments: ProductDepartment[]
  tags: string[]
  articles: EditorialArticle[]
  settings: AppSettings
  loading: boolean
  error: string | null
  clearError: () => void
  activeSpreadIndex: number
  gestureMode: boolean
  refresh: () => Promise<void>
  saveSettings: (settings: AppSettings) => Promise<void>
  saveItem: (item: CatalogItem) => Promise<void>
  deleteItem: (itemId: string) => Promise<void>
  saveArticle: (article: EditorialArticle) => Promise<void>
  markBrandSeen: (brandName: string) => Promise<void>
  createDepartment: (name: ProductDepartment) => Promise<void>
  renameDepartment: (currentName: ProductDepartment, nextName: ProductDepartment) => Promise<void>
  deleteDepartment: (name: ProductDepartment) => Promise<void>
  createTag: (name: string) => Promise<void>
  renameTag: (currentName: string, nextName: string) => Promise<void>
  deleteTag: (name: string) => Promise<void>
  createBrand: (brandName: string) => Promise<void>
  renameBrand: (currentName: string, nextName: string) => Promise<void>
  deleteBrand: (brandName: string) => Promise<void>
  setActiveSpreadIndex: (index: number) => void
  setGestureMode: (enabled: boolean) => void
  syncWithNotion: () => Promise<{ pulled: number; pushed: number; removed: number; databaseId: string; databaseCreated: boolean }>
  resetRecommendationHistory: () => Promise<void>
  recordRecommendations: (itemIds: string[]) => Promise<void>
  seedSampleData: () => Promise<void>
  removeSampleData: () => Promise<void>
}

export const CatalogContext = createContext<CatalogContextValue | null>(null)
