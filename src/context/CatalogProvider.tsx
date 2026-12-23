import { useCallback, useEffect, useMemo, useState, type PropsWithChildren } from 'react'
import { CatalogContext, type CatalogContextValue } from './catalogContext'
import { catalogDb, readAppSettings, writeAppSettings } from '../db/catalogDb'
import { syncNotion } from '../services/notionSyncService'
import { createUUID } from '../utils/createUUID'
import { defaultSettings, type AppSettings, type BrandMeta, type CatalogItem, type EditorialArticle } from '../types/catalog'

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong while accessing the catalog.'
}

export function CatalogProvider({ children }: PropsWithChildren) {
  const [items, setItems] = useState<CatalogItem[]>([])
  const [brands, setBrands] = useState<BrandMeta[]>([])
  const [articles, setArticles] = useState<EditorialArticle[]>([])
  const [settings, setSettings] = useState<AppSettings>(defaultSettings)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeSpreadIndex, setActiveSpreadIndex] = useState(0)
  const [gestureMode, setGestureMode] = useState(false)

  const refresh = useCallback(async () => {
    try {
      const [nextItems, nextBrands, nextArticles, nextSettings] = await Promise.all([
        catalogDb.catalogItems.toArray(),
        catalogDb.brandMeta.toArray(),
        catalogDb.articles.toArray(),
        readAppSettings()
      ])
      setItems(nextItems)
      setBrands(nextBrands)
      setArticles(nextArticles)
      setSettings(nextSettings)
      setError(null)
    } catch (caught) {
      const message = errorMessage(caught)
      setError(message)
      throw new Error(message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh().catch(() => undefined)
  }, [refresh])

  const saveSettings = useCallback(async (nextSettings: AppSettings) => {
    await writeAppSettings(nextSettings)
    setSettings(nextSettings)
  }, [])

  const saveItem = useCallback(async (item: CatalogItem) => {
    await catalogDb.transaction('rw', catalogDb.catalogItems, catalogDb.brandMeta, catalogDb.notionLinks, async () => {
      const existing = await catalogDb.catalogItems.get(item.id)
      await catalogDb.catalogItems.put({
        ...existing,
        ...item,
        featuredCount: item.featuredCount ?? existing?.featuredCount,
        lastFeaturedAt: item.lastFeaturedAt ?? existing?.lastFeaturedAt,
        nextFeaturedAt: item.nextFeaturedAt ?? existing?.nextFeaturedAt
      })
      const link = await catalogDb.notionLinks.get(item.id)
      if (link) {
        await catalogDb.notionLinks.put({ ...link, localUpdatedAt: new Date().toISOString() })
      }
      const knownBrand = await catalogDb.brandMeta.get(item.brand)
      if (!knownBrand) await catalogDb.brandMeta.put({ brandName: item.brand, lastSeenAt: null })
    })
    await refresh()
  }, [refresh])

  const saveArticle = useCallback(async (article: EditorialArticle) => {
    await catalogDb.articles.put(article)
    await refresh()
  }, [refresh])

  const markBrandSeen = useCallback(async (brandName: string) => {
    await catalogDb.brandMeta.put({ brandName, lastSeenAt: new Date().toISOString() })
    await refresh()
  }, [refresh])

  const syncWithNotion = useCallback(async () => {
    setError(null)
    try {
      const result = await syncNotion(settings)
      if (result.databaseId !== settings.notionDatabaseId) {
        await saveSettings({ ...settings, notionDatabaseId: result.databaseId })
      }
      await refresh()
      return result
    } catch (caught) {
      const message = errorMessage(caught)
      setError(message)
      throw new Error(message)
    }
  }, [refresh, saveSettings, settings])

  const resetRecommendationHistory = useCallback(async () => {
    await catalogDb.transaction('rw', catalogDb.catalogItems, catalogDb.brandMeta, catalogDb.recommendationHistory, catalogDb.notionLinks, async () => {
      const catalogItems = await catalogDb.catalogItems.toArray()
      await catalogDb.catalogItems.bulkPut(catalogItems.map((item) => ({ ...item, status: 'neutral' as const })))
      await catalogDb.recommendationHistory.clear()
      const allBrands = await catalogDb.brandMeta.toArray()
      await catalogDb.brandMeta.bulkPut(allBrands.map((brand) => ({ ...brand, lastSeenAt: null })))
      const resetAt = new Date().toISOString()
      const links = await catalogDb.notionLinks.toArray()
      await catalogDb.notionLinks.bulkPut(links.map((link) => ({ ...link, localUpdatedAt: resetAt })))
    })
    await refresh()
  }, [refresh])

  const recordRecommendations = useCallback(async (itemIds: string[]) => {
    await catalogDb.recommendationHistory.add({
      id: createUUID(),
      itemIds,
      createdAt: new Date().toISOString()
    })
  }, [])

  const seedSampleData = useCallback(async () => {
    if (!import.meta.env.DEV) throw new Error('Sample data seeding is available only in development builds.')
    const { SampleDataSeeder } = await import('../data/SampleDataSeeder')
    await new SampleDataSeeder().seed()
    await refresh()
  }, [refresh])

  const removeSampleData = useCallback(async () => {
    if (!import.meta.env.DEV) throw new Error('Sample data removal is available only in development builds.')
    const { SampleDataSeeder } = await import('../data/SampleDataSeeder')
    await new SampleDataSeeder().remove()
    await refresh()
  }, [refresh])

  const value = useMemo<CatalogContextValue>(() => ({
    items,
    brands,
    articles,
    settings,
    loading,
    error,
    clearError: () => setError(null),
    activeSpreadIndex,
    gestureMode,
    refresh,
    saveSettings,
    saveItem,
    saveArticle,
    markBrandSeen,
    setActiveSpreadIndex,
    setGestureMode,
    syncWithNotion,
    resetRecommendationHistory,
    recordRecommendations,
    seedSampleData,
    removeSampleData
  }), [
    items, brands, articles, settings, loading, error, activeSpreadIndex, gestureMode,
    refresh, saveSettings, saveItem, saveArticle, markBrandSeen, syncWithNotion,
    resetRecommendationHistory, recordRecommendations, seedSampleData, removeSampleData
  ])

  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>
}
