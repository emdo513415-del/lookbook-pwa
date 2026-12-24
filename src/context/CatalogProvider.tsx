import { useCallback, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react'
import { CatalogContext, type CatalogContextValue } from './catalogContext'
import { catalogDb, readAppSettings, writeAppSettings } from '../db/catalogDb'
import { archiveNotionPage, syncNotion } from '../services/notionSyncService'
import { normalizeTagName, uniqueTags } from '../services/tagSuggestionService'
import { createUUID } from '../utils/createUUID'
import { defaultDepartments, defaultSettings, type AppSettings, type BrandMeta, type CatalogItem, type EditorialArticle, type ProductDepartment } from '../types/catalog'

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong while accessing the catalog.'
}

export function CatalogProvider({ children }: PropsWithChildren) {
  const [items, setItems] = useState<CatalogItem[]>([])
  const [brands, setBrands] = useState<BrandMeta[]>([])
  const [departments, setDepartments] = useState<ProductDepartment[]>([])
  const [tags, setTags] = useState<string[]>([])
  const [articles, setArticles] = useState<EditorialArticle[]>([])
  const [settings, setSettings] = useState<AppSettings>(defaultSettings)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeSpreadIndex, setActiveSpreadIndex] = useState(0)
  const [gestureMode, setGestureMode] = useState(false)
  const notionOperationInProgress = useRef(false)

  const refresh = useCallback(async () => {
    try {
      const [nextItems, nextBrands, nextArticles, nextSettings, savedDepartments, savedTags] = await Promise.all([
        catalogDb.catalogItems.toArray(),
        catalogDb.brandMeta.toArray(),
        catalogDb.articles.toArray(),
        readAppSettings(),
        catalogDb.departments.toArray(),
        catalogDb.tags.toArray()
      ])
      const departmentNames = new Set(savedDepartments.map((department) => department.name))
      if (!savedDepartments.length) {
        defaultDepartments.forEach((department) => departmentNames.add(department))
      }
      nextItems.forEach((item) => departmentNames.add(item.department))
      nextArticles.forEach((article) => departmentNames.add(article.department))
      if (departmentNames.size !== savedDepartments.length) {
        await catalogDb.departments.bulkPut([...departmentNames].map((name) => ({ name })))
      }
      const tagNames = new Map(savedTags.map((tag) => [normalizeTagName(tag.name), tag.name]))
      for (const item of nextItems) {
        for (const name of uniqueTags(item.tags)) {
          const normalized = normalizeTagName(name)
          if (!tagNames.has(normalized)) tagNames.set(normalized, name)
        }
      }
      const savedTagNames = new Set(savedTags.map((tag) => tag.name))
      const newTagNames = [...tagNames.values()].filter((name) => !savedTagNames.has(name))
      if (newTagNames.length) await catalogDb.tags.bulkPut(newTagNames.map((name) => ({ name })))
      setItems(nextItems)
      setBrands(nextBrands)
      setDepartments([
        ...defaultDepartments.filter((department) => departmentNames.has(department)),
        ...[...departmentNames]
          .filter((department) => !defaultDepartments.includes(department))
          .sort((a, b) => a.localeCompare(b))
      ])
      setTags([...tagNames.values()].sort((a, b) => a.localeCompare(b)))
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

  const deleteItem = useCallback(async (itemId: string) => {
    if (notionOperationInProgress.current) throw new Error('Wait for the current Notion operation to finish, then try again.')
    notionOperationInProgress.current = true
    try {
      const link = await catalogDb.notionLinks.get(itemId)
      if (link) {
        if (typeof navigator === 'undefined' || !navigator.onLine) {
          throw new Error('This item is synced to Notion. Reconnect before deleting it so both copies can be removed.')
        }
        await archiveNotionPage(settings, link.notionPageId)
      }

      await catalogDb.transaction('rw', catalogDb.catalogItems, catalogDb.notionLinks, catalogDb.weeklyFeed, async () => {
        await catalogDb.catalogItems.delete(itemId)
        await catalogDb.notionLinks.delete(itemId)
        const currentFeed = await catalogDb.weeklyFeed.get('main')
        if (currentFeed?.itemIds.includes(itemId)) {
          await catalogDb.weeklyFeed.put({
            ...currentFeed,
            itemIds: currentFeed.itemIds.filter((id) => id !== itemId)
          })
        }
      })
      await refresh()
    } finally {
      notionOperationInProgress.current = false
    }
  }, [refresh, settings])

  const saveArticle = useCallback(async (article: EditorialArticle) => {
    await catalogDb.articles.put(article)
    await refresh()
  }, [refresh])

  const markBrandSeen = useCallback(async (brandName: string) => {
    await catalogDb.brandMeta.put({ brandName, lastSeenAt: new Date().toISOString() })
    await refresh()
  }, [refresh])

  const createDepartment = useCallback(async (name: ProductDepartment) => {
    const trimmedName = name.trim()
    if (!trimmedName) throw new Error('Enter a department name.')
    const existing = await catalogDb.departments.toArray()
    if (existing.some((department) => department.name.toLocaleLowerCase() === trimmedName.toLocaleLowerCase())) {
      throw new Error(`“${trimmedName}” is already in your departments.`)
    }
    await catalogDb.departments.add({ name: trimmedName })
    await refresh()
  }, [refresh])

  const renameDepartment = useCallback(async (currentName: ProductDepartment, nextName: ProductDepartment) => {
    const trimmedName = nextName.trim()
    if (!trimmedName) throw new Error('Enter a department name.')
    if (trimmedName === currentName) return
    const existing = await catalogDb.departments.toArray()
    if (existing.some((department) =>
      department.name.toLocaleLowerCase() === trimmedName.toLocaleLowerCase() && department.name !== currentName
    )) {
      throw new Error(`“${trimmedName}” is already in your departments.`)
    }

    await catalogDb.transaction(
      'rw',
      catalogDb.departments,
      catalogDb.catalogItems,
      catalogDb.articles,
      catalogDb.notionLinks,
      catalogDb.relatedArticleCache,
      async () => {
        const [affectedItems, affectedArticles] = await Promise.all([
          catalogDb.catalogItems.where('department').equals(currentName).toArray(),
          catalogDb.articles.where('department').equals(currentName).toArray()
        ])
        const updatedAt = new Date().toISOString()
        for (const item of affectedItems) {
          await catalogDb.catalogItems.put({ ...item, department: trimmedName })
          const link = await catalogDb.notionLinks.get(item.id)
          if (link) await catalogDb.notionLinks.put({ ...link, localUpdatedAt: updatedAt })
        }
        await catalogDb.articles.bulkPut(affectedArticles.map((article) => ({ ...article, department: trimmedName })))
        await catalogDb.departments.delete(currentName)
        await catalogDb.departments.put({ name: trimmedName })
        await catalogDb.relatedArticleCache.delete(currentName)
      }
    )
    await refresh()
  }, [refresh])

  const deleteDepartment = useCallback(async (name: ProductDepartment) => {
    const [itemCount, articleCount, departmentCount] = await Promise.all([
      catalogDb.catalogItems.where('department').equals(name).count(),
      catalogDb.articles.where('department').equals(name).count(),
      catalogDb.departments.count()
    ])
    if (itemCount || articleCount) {
      throw new Error(`Cannot delete “${name}”: it still contains ${itemCount} ${itemCount === 1 ? 'product' : 'products'} and ${articleCount} ${articleCount === 1 ? 'saved article' : 'saved articles'}. Move or delete that content first.`)
    }
    if (departmentCount <= 1) throw new Error('At least one department must remain.')
    await catalogDb.transaction('rw', catalogDb.departments, catalogDb.relatedArticleCache, async () => {
      await catalogDb.departments.delete(name)
      await catalogDb.relatedArticleCache.delete(name)
    })
    await refresh()
  }, [refresh])

  const createTag = useCallback(async (name: string) => {
    const trimmedName = name.trim()
    if (!trimmedName) throw new Error('Enter a tag name.')
    const normalized = normalizeTagName(trimmedName)
    if (!normalized) throw new Error('Enter a tag with at least one letter or number.')
    const existing = await catalogDb.tags.toArray()
    if (existing.some((tag) => normalizeTagName(tag.name) === normalized)) {
      throw new Error(`“${trimmedName}” already exists.`)
    }
    await catalogDb.tags.add({ name: trimmedName })
    await refresh()
  }, [refresh])

  const renameTag = useCallback(async (currentName: string, nextName: string) => {
    const trimmedName = nextName.trim()
    if (!trimmedName) throw new Error('Enter a tag name.')
    const normalized = normalizeTagName(trimmedName)
    if (!normalized) throw new Error('Enter a tag with at least one letter or number.')
    if (trimmedName === currentName) return
    const existing = await catalogDb.tags.toArray()
    if (existing.some((tag) =>
      tag.name !== currentName && normalizeTagName(tag.name) === normalized
    )) {
      throw new Error(`“${trimmedName}” already exists.`)
    }

    await catalogDb.transaction('rw', catalogDb.tags, catalogDb.catalogItems, catalogDb.notionLinks, async () => {
      const record = await catalogDb.tags.get(currentName)
      if (!record) throw new Error(`“${currentName}” no longer exists.`)
      const affectedItems = (await catalogDb.catalogItems.toArray()).filter((item) =>
        item.tags.some((tag) => normalizeTagName(tag) === normalizeTagName(currentName))
      )
      const updatedAt = new Date().toISOString()
      for (const item of affectedItems) {
        const nextTags = uniqueTags(item.tags.map((tag) =>
          normalizeTagName(tag) === normalizeTagName(currentName) ? trimmedName : tag
        ))
        await catalogDb.catalogItems.put({ ...item, tags: nextTags })
        const link = await catalogDb.notionLinks.get(item.id)
        if (link) await catalogDb.notionLinks.put({ ...link, localUpdatedAt: updatedAt })
      }
      await catalogDb.tags.delete(currentName)
      await catalogDb.tags.put({ name: trimmedName })
    })
    await refresh()
  }, [refresh])

  const deleteTag = useCallback(async (name: string) => {
    const normalized = normalizeTagName(name)
    await catalogDb.transaction('rw', catalogDb.tags, catalogDb.catalogItems, catalogDb.notionLinks, async () => {
      const record = await catalogDb.tags.get(name)
      if (!record) throw new Error(`“${name}” no longer exists.`)
      const affectedItems = (await catalogDb.catalogItems.toArray()).filter((item) =>
        item.tags.some((tag) => normalizeTagName(tag) === normalized)
      )
      const updatedAt = new Date().toISOString()
      for (const item of affectedItems) {
        const nextTags = item.tags.filter((tag) => normalizeTagName(tag) !== normalized)
        await catalogDb.catalogItems.put({ ...item, tags: nextTags })
        const link = await catalogDb.notionLinks.get(item.id)
        if (link) await catalogDb.notionLinks.put({ ...link, localUpdatedAt: updatedAt })
      }
      await catalogDb.tags.delete(name)
    })
    await refresh()
  }, [refresh])

  const createBrand = useCallback(async (brandName: string) => {
    const trimmedName = brandName.trim()
    if (!trimmedName) throw new Error('Enter a brand name.')
    const existingBrands = await catalogDb.brandMeta.toArray()
    if (existingBrands.some((brand) => brand.brandName.toLowerCase() === trimmedName.toLowerCase())) {
      throw new Error(`“${trimmedName}” is already in your brand index.`)
    }
    await catalogDb.brandMeta.add({ brandName: trimmedName, lastSeenAt: null })
    await refresh()
  }, [refresh])

  const renameBrand = useCallback(async (currentName: string, nextName: string) => {
    const trimmedName = nextName.trim()
    if (!trimmedName) throw new Error('Enter a brand name.')
    if (trimmedName === currentName) return
    if (await catalogDb.brandMeta.get(trimmedName)) {
      throw new Error(`“${trimmedName}” is already in your brand index.`)
    }

    await catalogDb.transaction('rw', catalogDb.catalogItems, catalogDb.brandMeta, catalogDb.notionLinks, async () => {
      const affectedItems = await catalogDb.catalogItems.where('brand').equals(currentName).toArray()
      const updatedAt = new Date().toISOString()
      for (const item of affectedItems) {
        await catalogDb.catalogItems.put({ ...item, brand: trimmedName })
        const link = await catalogDb.notionLinks.get(item.id)
        if (link) await catalogDb.notionLinks.put({ ...link, localUpdatedAt: updatedAt })
      }
      const previousBrand = await catalogDb.brandMeta.get(currentName)
      await catalogDb.brandMeta.put({ brandName: trimmedName, lastSeenAt: previousBrand?.lastSeenAt ?? null })
      await catalogDb.brandMeta.delete(currentName)
    })
    await refresh()
  }, [refresh])

  const deleteBrand = useCallback(async (brandName: string) => {
    if (notionOperationInProgress.current) throw new Error('Wait for the current Notion operation to finish, then try again.')
    notionOperationInProgress.current = true
    try {
      const affectedItems = await catalogDb.catalogItems.where('brand').equals(brandName).toArray()
      const linkedItems = (await Promise.all(
        affectedItems.map(async (item) => ({ item, link: await catalogDb.notionLinks.get(item.id) }))
      )).filter((entry): entry is typeof entry & { link: NonNullable<typeof entry.link> } => Boolean(entry.link))
      if (linkedItems.length && (typeof navigator === 'undefined' || !navigator.onLine)) {
        throw new Error('This brand has items synced to Notion. Reconnect before deleting it so the linked pages can be archived too.')
      }

      for (const [index, { link }] of linkedItems.entries()) {
        try {
          await archiveNotionPage(settings, link.notionPageId)
        } catch (caught) {
          const reason = caught instanceof Error ? caught.message : 'Notion page archival failed.'
          throw new Error(`Brand deletion stopped after archiving ${index} of ${linkedItems.length} linked Notion pages. Local products were kept. ${reason}`)
        }
      }

      const itemIds = new Set(affectedItems.map((item) => item.id))
      await catalogDb.transaction(
        'rw',
        catalogDb.catalogItems,
        catalogDb.brandMeta,
        catalogDb.notionLinks,
        catalogDb.weeklyFeed,
        catalogDb.recommendationHistory,
        async () => {
          await catalogDb.catalogItems.bulkDelete([...itemIds])
          await catalogDb.notionLinks.bulkDelete([...itemIds])
          await catalogDb.brandMeta.delete(brandName)
          const feed = await catalogDb.weeklyFeed.get('main')
          if (feed) {
            await catalogDb.weeklyFeed.put({
              ...feed,
              itemIds: feed.itemIds.filter((itemId) => !itemIds.has(itemId))
            })
          }
          const history = await catalogDb.recommendationHistory.toArray()
          for (const entry of history) {
            const remainingIds = entry.itemIds.filter((itemId) => !itemIds.has(itemId))
            if (remainingIds.length) await catalogDb.recommendationHistory.put({ ...entry, itemIds: remainingIds })
            else await catalogDb.recommendationHistory.delete(entry.id)
          }
        }
      )
      await refresh()
    } finally {
      notionOperationInProgress.current = false
    }
  }, [refresh, settings])

  const syncWithNotion = useCallback(async () => {
    if (notionOperationInProgress.current) throw new Error('Wait for the current Notion operation to finish, then try again.')
    notionOperationInProgress.current = true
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
    } finally {
      notionOperationInProgress.current = false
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
    departments,
    tags,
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
    deleteItem,
    saveArticle,
    markBrandSeen,
    createDepartment,
    renameDepartment,
    deleteDepartment,
    createTag,
    renameTag,
    deleteTag,
    createBrand,
    renameBrand,
    deleteBrand,
    setActiveSpreadIndex,
    setGestureMode,
    syncWithNotion,
    resetRecommendationHistory,
    recordRecommendations,
    seedSampleData,
    removeSampleData
  }), [
    items, brands, departments, tags, articles, settings, loading, error, activeSpreadIndex, gestureMode,
    refresh, saveSettings, saveItem, deleteItem, saveArticle, markBrandSeen, syncWithNotion,
    createBrand, renameBrand, deleteBrand, createDepartment, renameDepartment, deleteDepartment,
    createTag, renameTag, deleteTag,
    resetRecommendationHistory, recordRecommendations, seedSampleData, removeSampleData
  ])

  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>
}
