import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { AddLinkModal } from './components/AddLinkModal'
import { AlternativesModal } from './components/AlternativesModal'
import { AssistantDrawer } from './components/AssistantDrawer'
import { BrandPage } from './components/BrandPage'
import { BrandManagementModal } from './components/BrandManagementModal'
import { DepartmentManagementModal } from './components/DepartmentManagementModal'
import { TagManagementModal } from './components/TagManagementModal'
import { MagazineSpreadView } from './components/MagazineSpreadView'
import { MagazineToolbar } from './components/MagazineToolbar'
import { OwnedItemsPage } from './components/OwnedItemsPage'
import { QuickInspectModal } from './components/QuickInspectModal'
import { SettingsModal } from './components/SettingsModal'
import { TableOfContentsDrawer, type SpreadEntry } from './components/TableOfContentsDrawer'
import { WeeklyFeedView } from './components/WeeklyFeedView'
import { CatalogProvider } from './context/CatalogProvider'
import { useCatalog } from './context/useCatalog'
import { editorialSpreads } from './data/editorialSpreads'
import { getRecommendations, getSameBrandItems } from './services/aiService'
import { normalizeTagName } from './services/tagSuggestionService'
import { defaultDepartments, type CatalogItem, type EditorialArticle, type ItemInteractionStatus } from './types/catalog'

interface SharedLink {
  url: string
  title: string
  text: string
}

function readSharedLink(): SharedLink {
  const params = new URLSearchParams(window.location.search)
  const text = params.get('text') ?? ''
  const sharedURL = text.match(/https?:\/\/[^\s<>"']+/)?.[0]?.replace(/[),.!?;:\]]+$/, '')
  const url = params.get('url') ?? sharedURL ?? ''
  const sharedText = text.replace(url, '').replace(/[),.!?;:]\s*$/, '').trim()
  const title = params.get('title')?.trim() || sharedText
  if (params.has('url') || params.has('text') || params.has('title')) {
    window.history.replaceState({}, '', import.meta.env.BASE_URL)
  }
  return { url, title, text: sharedText }
}

const initialSharedLink = typeof window === 'undefined' ? { url: '', title: '', text: '' } : readSharedLink()

function displayError(error: unknown): string {
  return error instanceof Error ? error.message : 'The requested change could not be saved.'
}

function getAutoSyncConnectionKey(apiKey: string, databaseId: string, parentPageId: string): string {
  const parent = parentPageId.trim()
  const database = databaseId.trim()
  const target = parent || database.match(/[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}/i)?.[0].replaceAll('-', '').toLowerCase() || database
  return `${apiKey.trim()}\u0000${target}`
}

function MagazineApp() {
  const {
    items, brands, departments, tags, articles, settings, loading, error, clearError, activeSpreadIndex, gestureMode,
    saveSettings, saveItem, deleteItem: deleteCatalogItem, saveArticle, markBrandSeen, createBrand, renameBrand, deleteBrand: deleteCatalogBrand,
    createDepartment, renameDepartment, deleteDepartment: deleteCatalogDepartment, createTag, renameTag, deleteTag,
    setActiveSpreadIndex, setGestureMode,
    syncWithNotion, resetRecommendationHistory, recordRecommendations, seedSampleData, removeSampleData
  } = useCatalog()

  const [sharedLink] = useState(initialSharedLink)
  const [contentsOpen, setContentsOpen] = useState(false)
  const [brandManagementOpen, setBrandManagementOpen] = useState(false)
  const [departmentManagementOpen, setDepartmentManagementOpen] = useState(false)
  const [tagManagementOpen, setTagManagementOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [addLinkOpen, setAddLinkOpen] = useState(Boolean(sharedLink.url || sharedLink.title || sharedLink.text))
  const [assistantOpen, setAssistantOpen] = useState(false)
  const [selectedItem, setSelectedItem] = useState<CatalogItem | null>(null)
  const [editingArticle, setEditingArticle] = useState<EditorialArticle | null>(null)
  const [alternativesItem, setAlternativesItem] = useState<CatalogItem | null>(null)
  const [activeBrand, setActiveBrand] = useState<string | null>(null)
  const [ownedItemsOpen, setOwnedItemsOpen] = useState(false)
  const [weeklyFeedOpen, setWeeklyFeedOpen] = useState(true)
  const [actionError, setActionError] = useState('')
  const [statusMessage, setStatusMessage] = useState('')
  const [syncing, setSyncing] = useState(false)
  const [sampleDataPresent, setSampleDataPresent] = useState(false)
  const [online, setOnline] = useState(() => typeof navigator !== 'undefined' && navigator.onLine)
  const [focusSequence, setFocusSequence] = useState(0)
  const lastRecommendationKey = useRef('')
  const processedFocusSequence = useRef(0)
  const autoSyncState = useRef({ connectionKey: '', online: false, lastSyncAt: 0 })
  const syncInProgress = useRef(false)
  const pendingSync = useRef(false)

  const entries = useMemo<SpreadEntry[]>(() => [
    ...departments.map((department): SpreadEntry => {
      const template = editorialSpreads.find((spread) => spread.department === department)
      return template ?? {
        id: `department-${department.toLocaleLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        department,
        title: `The ${department} edit`,
        eyebrow: `${department} · The journal`,
        introduction: `A considered selection from the ${department} department.`,
        pullQuote: `A closer look at ${department.toLocaleLowerCase()}.`
      }
    }),
    ...articles.map((article): SpreadEntry => ({
      id: `article-${article.id}`,
      department: article.department,
      title: article.title,
      eyebrow: `${article.department} · The journal`,
      introduction: `A journal note from the ${article.department} desk.`,
      pullQuote: article.keySummary,
      article
    }))
  ], [articles, departments])

  const selectedSpreadIndex = Math.min(activeSpreadIndex, Math.max(entries.length - 1, 0))
  const activeEntry: SpreadEntry = entries[selectedSpreadIndex] ?? { ...editorialSpreads[0], article: undefined }
  const activeArticle = activeEntry.article
  const spreadItems = useMemo(
    () => items.filter((item) => item.department === activeEntry.department && item.ownership !== 'owned'),
    [items, activeEntry.department]
  )
  const recommendations = useMemo(
    () => getRecommendations(items, spreadItems.map((item) => item.id)).slice(0, 3),
    [items, spreadItems]
  )
  const prioritizedBrands = useMemo(
    () => [...brands].sort((a, b) => {
      if (!a.lastSeenAt && b.lastSeenAt) return -1
      if (a.lastSeenAt && !b.lastSeenAt) return 1
      return (a.lastSeenAt ?? '').localeCompare(b.lastSeenAt ?? '') || a.brandName.localeCompare(b.brandName)
    }),
    [brands]
  )
  const existingTags = tags
  const currentBrand = activeBrand ? prioritizedBrands.find((brand) => brand.brandName === activeBrand) : undefined
  const brandItems = useMemo(
    () => activeBrand ? items.filter((item) => item.brand === activeBrand && item.ownership !== 'owned') : [],
    [activeBrand, items]
  )

  useEffect(() => {
    if (!loading && !settings.onboardingComplete && !addLinkOpen) setSettingsOpen(true)
  }, [addLinkOpen, loading, settings.onboardingComplete])

  useEffect(() => {
    if (!import.meta.env.DEV) return
    if (!items.length && !articles.length) {
      setSampleDataPresent(false)
      return
    }

    let active = true
    void import('./data/SampleDataSeeder')
      .then(({ hasSampleDataRecords }) => {
        if (active) setSampleDataPresent(hasSampleDataRecords(items, articles))
      })
      .catch((caught: unknown) => {
        if (active) setActionError(displayError(caught))
      })
    return () => { active = false }
  }, [articles, items])

  useEffect(() => {
    if (!activeBrand) return
    void markBrandSeen(activeBrand).catch((caught: unknown) => setActionError(displayError(caught)))
  }, [activeBrand, markBrandSeen])

  useEffect(() => {
    const handleOnline = () => setOnline(navigator.onLine)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOnline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOnline)
    }
  }, [])

  useEffect(() => {
    let lastSignalAt = 0
    const handleVisible = () => {
      if (document.visibilityState !== 'visible') return
      const now = Date.now()
      if (now - lastSignalAt < 1000) return
      lastSignalAt = now
      setFocusSequence((current) => current + 1)
    }
    window.addEventListener('focus', handleVisible)
    document.addEventListener('visibilitychange', handleVisible)
    return () => {
      window.removeEventListener('focus', handleVisible)
      document.removeEventListener('visibilitychange', handleVisible)
    }
  }, [])

  const handleSync = useCallback(async () => {
    if (!online) {
      const message = 'Notion sync is unavailable while offline. Your local catalog remains available.'
      setActionError(message)
      return { success: false as const, message }
    }
    if (syncInProgress.current) {
      return { success: false as const, message: 'A Notion sync is already running.' }
    }
    syncInProgress.current = true
    autoSyncState.current = {
      connectionKey: getAutoSyncConnectionKey(settings.notionApiKey, settings.notionDatabaseId, settings.notionParentPageId),
      online: true,
      lastSyncAt: Date.now()
    }
    setSyncing(true)
    setActionError('')
    setStatusMessage('')
    try {
      const result = await syncWithNotion()
      setStatusMessage(`${result.databaseCreated ? 'Notion database created · ' : ''}Notion sync complete · ${result.pulled} pulled · ${result.pushed} pushed · ${result.removed} removed`)
      return { success: true as const }
    } catch (caught) {
      const message = displayError(caught)
      setActionError(message)
      return { success: false as const, message }
    } finally {
      syncInProgress.current = false
      setSyncing(false)
    }
  }, [online, settings.notionApiKey, settings.notionDatabaseId, settings.notionParentPageId, syncWithNotion])

  useEffect(() => {
    if (syncing || !pendingSync.current) return
    pendingSync.current = false
    void handleSync()
  }, [handleSync, syncing])

  async function syncCatalogChanges() {
    const hasCredentials = Boolean(settings.notionApiKey.trim())
    const hasTarget = Boolean(settings.notionDatabaseId.trim() || settings.notionParentPageId.trim())
    if (!hasCredentials || !hasTarget) return
    if (!online) {
      setStatusMessage('Changes saved locally. Notion will sync when you reconnect.')
      return
    }
    if (syncInProgress.current) {
      pendingSync.current = true
      setStatusMessage('Changes saved locally. A Notion sync is queued.')
      return
    }
    const result = await handleSync()
    if (!result.success) throw new Error(`Changes were saved locally, but Notion sync failed: ${result.message}`)
  }

  async function saveCatalogItem(item: CatalogItem) {
    await saveItem(item)
    await syncCatalogChanges()
  }

  useEffect(() => {
    const focusRequested = processedFocusSequence.current !== focusSequence
    processedFocusSequence.current = focusSequence
    const hasCredentials = Boolean(settings.notionApiKey.trim())
    const hasTarget = Boolean(settings.notionDatabaseId.trim() || settings.notionParentPageId.trim())
    const connectionKey = getAutoSyncConnectionKey(settings.notionApiKey, settings.notionDatabaseId, settings.notionParentPageId)
    const previous = autoSyncState.current
    if (!online || !hasCredentials || !hasTarget) {
      autoSyncState.current = { ...previous, connectionKey, online: false }
      return
    }
    const isNewConnection = previous.connectionKey !== connectionKey
    const reconnected = !previous.online
    const focusSyncDue = focusRequested && Date.now() - previous.lastSyncAt >= 60_000
    if (!isNewConnection && !reconnected && !focusSyncDue) return
    autoSyncState.current = { connectionKey, online: true, lastSyncAt: Date.now() }
    void handleSync()
  }, [focusSequence, handleSync, online, settings.notionApiKey, settings.notionDatabaseId, settings.notionParentPageId])

  useEffect(() => {
    const ids = recommendations.map((item) => item.id)
    const key = `${activeEntry.id}:${ids.join(',')}`
    if (!ids.length || lastRecommendationKey.current === key) return
    lastRecommendationKey.current = key
    void recordRecommendations(ids).catch((caught: unknown) => setActionError(displayError(caught)))
  }, [activeEntry.id, recommendations, recordRecommendations])

  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
      if (event.target instanceof HTMLElement && (event.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName))) return
      if (contentsOpen || brandManagementOpen || departmentManagementOpen || tagManagementOpen || settingsOpen || addLinkOpen || assistantOpen || selectedItem || alternativesItem || activeBrand || ownedItemsOpen) return
      if (event.key === 'ArrowLeft' && !weeklyFeedOpen && selectedSpreadIndex === 0) {
        event.preventDefault()
        setWeeklyFeedOpen(true)
      } else if (event.key === 'ArrowLeft' && !weeklyFeedOpen && selectedSpreadIndex > 0) {
        event.preventDefault()
        setActiveSpreadIndex(selectedSpreadIndex - 1)
      } else if (event.key === 'ArrowRight' && weeklyFeedOpen && entries.length) {
        event.preventDefault()
        setWeeklyFeedOpen(false)
        setActiveSpreadIndex(0)
      } else if (event.key === 'ArrowRight' && !weeklyFeedOpen && selectedSpreadIndex < entries.length - 1) {
        event.preventDefault()
        setActiveSpreadIndex(selectedSpreadIndex + 1)
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [
    activeBrand, addLinkOpen, alternativesItem, assistantOpen, contentsOpen, brandManagementOpen, departmentManagementOpen, tagManagementOpen, entries.length, weeklyFeedOpen, ownedItemsOpen,
    selectedItem, selectedSpreadIndex, setActiveSpreadIndex, settingsOpen
  ])

  function handleStatus(item: CatalogItem, status: ItemInteractionStatus): boolean {
    if (status === 'disliked') {
      if (!window.confirm(`Dislike and delete “${item.name}” from your lookbook? If synced, its Notion page will also be archived. This cannot be undone.`)) return false
      void removeCatalogItem(item.id).catch((caught: unknown) => setActionError(displayError(caught)))
      return true
    }
    void saveCatalogItem({ ...item, status }).catch((caught: unknown) => setActionError(displayError(caught)))
    return true
  }

  async function removeCatalogItem(itemId: string) {
    await deleteCatalogItem(itemId)
    setSelectedItem((current) => current?.id === itemId ? null : current)
    setStatusMessage('Item deleted from your lookbook; its synced Notion page was archived if applicable.')
  }

  function selectSpread(index: number) {
    setActiveBrand(null)
    setOwnedItemsOpen(false)
    setWeeklyFeedOpen(false)
    setActiveSpreadIndex(index)
    setContentsOpen(false)
  }

  function selectWeeklyFeed() {
    setActiveBrand(null)
    setOwnedItemsOpen(false)
    setWeeklyFeedOpen(true)
    setContentsOpen(false)
  }

  function selectBrand(brandName: string) {
    setOwnedItemsOpen(false)
    setContentsOpen(false)
    setActiveBrand(brandName)
  }

  function openBrandManagement() {
    setContentsOpen(false)
    setBrandManagementOpen(true)
  }

  function openDepartmentManagement() {
    setContentsOpen(false)
    setDepartmentManagementOpen(true)
  }

  function openTagManagement() {
    setContentsOpen(false)
    setTagManagementOpen(true)
  }

  async function handleDeleteBrand(brandName: string) {
    await deleteCatalogBrand(brandName)
    if (activeBrand === brandName) setActiveBrand(null)
    setStatusMessage(`Brand “${brandName}” and its products were deleted.`)
    await syncCatalogChanges()
  }

  async function handleDeleteDepartment(department: string) {
    const activeDepartment = activeEntry.department
    const oldIndex = departments.indexOf(department)
    await deleteCatalogDepartment(department)
    const remaining = departments.filter((entry) => entry !== department)
    if (activeDepartment === department) {
      setActiveSpreadIndex(Math.min(oldIndex, remaining.length - 1))
    } else if (oldIndex >= 0 && selectedSpreadIndex > oldIndex) {
      setActiveSpreadIndex(selectedSpreadIndex - 1)
    }

    setStatusMessage(`Department “${department}” was deleted.`)
    await syncCatalogChanges()
  }

  async function handleDeleteTag(tag: string) {
    const affectedCount = items.filter((item) => item.tags.some((itemTag) => normalizeTagName(itemTag) === normalizeTagName(tag))).length
    await deleteTag(tag)
    setStatusMessage(`Tag “${tag}” was removed from ${affectedCount} ${affectedCount === 1 ? 'product' : 'products'}.`)
    await syncCatalogChanges()
  }

  function selectOwnedItems() {
    setActiveBrand(null)
    setOwnedItemsOpen(true)
    setWeeklyFeedOpen(false)
    setContentsOpen(false)
  }

  function saveImportedArticle(article: EditorialArticle) {
    return saveArticle(article)
  }

  function editArticle(article: EditorialArticle) {
    setEditingArticle(article)
    setAddLinkOpen(true)
  }

  function closeAddLink() {
    setAddLinkOpen(false)
    setEditingArticle(null)
  }

  function handleRemoveSampleData() {
    if (!window.confirm('Remove the development sample products and articles? Other catalog data will be kept. Synced Notion copies will not be deleted.')) return
    setActionError('')
    setStatusMessage('')
    void removeSampleData()
      .then(() => setStatusMessage('Development sample catalog removed from this device.'))
      .catch((caught: unknown) => setActionError(displayError(caught)))
  }

  if (loading) {
    return <div className="flex min-h-screen items-center justify-center bg-paper font-editorial text-3xl">Opening your issue…</div>
  }

  return (
    <div className="min-h-screen bg-paper text-ink">
      <MagazineToolbar
        issueMarker={activeBrand
          ? `Issue 01 · Brand index · ${activeBrand}`
          : ownedItemsOpen
            ? 'Issue 01 · Your owned collection'
            : weeklyFeedOpen
            ? 'Issue 01 · This week’s edit'
            : `Issue 01 · Spread ${String(selectedSpreadIndex + 1).padStart(2, '0')} / ${String(entries.length).padStart(2, '0')} · ${activeEntry.department}`}
        canGoBack={!activeBrand && !ownedItemsOpen && !weeklyFeedOpen}
        canGoForward={!activeBrand && !ownedItemsOpen && (weeklyFeedOpen || selectedSpreadIndex < entries.length - 1)}
        gestureMode={gestureMode}
        online={online}
        syncing={syncing}
        onPrevious={() => {
          if (selectedSpreadIndex === 0) setWeeklyFeedOpen(true)
          else setActiveSpreadIndex(selectedSpreadIndex - 1)
        }}
        onNext={() => {
          if (weeklyFeedOpen) {
            setWeeklyFeedOpen(false)
            setActiveSpreadIndex(0)
          } else setActiveSpreadIndex(Math.min(entries.length - 1, selectedSpreadIndex + 1))
        }}
        onContents={() => setContentsOpen(true)}
        onAddLink={() => setAddLinkOpen(true)}
        onAssistant={() => { setActiveBrand(null); setAssistantOpen(true) }}
        onToggleGesture={() => setGestureMode(!gestureMode)}
        onSettings={() => setSettingsOpen(true)}
        onSync={() => void handleSync()}
      />

      {(error || actionError || statusMessage) && (
        <div className={`mx-auto flex max-w-[1500px] items-center justify-between gap-4 px-5 py-3 text-xs sm:px-8 lg:px-14 ${error || actionError ? 'bg-surface' : 'bg-surface/50'}`} role={error || actionError ? 'alert' : 'status'}>
          <span>{actionError || error || statusMessage}</span>
          <button onClick={() => { setActionError(''); setStatusMessage(''); clearError() }} aria-label="Dismiss message" className="shrink-0 rounded-full p-1 hover:bg-paper"><X size={15} /></button>
        </div>
      )}

      {activeBrand && currentBrand ? (
        <BrandPage
          brand={currentBrand}
          items={brandItems}
          gestureMode={gestureMode}
          onBack={() => setActiveBrand(null)}
          onStatus={handleStatus}
          onInspect={setSelectedItem}
          onAddLink={() => setAddLinkOpen(true)}
        />
      ) : ownedItemsOpen ? (
        <OwnedItemsPage
          items={items.filter((item) => item.ownership === 'owned')}
          gestureMode={gestureMode}
          onBack={selectWeeklyFeed}
          onStatus={handleStatus}
          onInspect={setSelectedItem}
        />
      ) : (
        weeklyFeedOpen ? (
          <WeeklyFeedView items={items} department={activeEntry.department} gestureMode={gestureMode} onStatus={handleStatus} onInspect={setSelectedItem} onAddLink={() => setAddLinkOpen(true)} />
        ) : (
          <MagazineSpreadView
            spread={activeEntry}
            article={activeArticle}
            items={spreadItems}
            recommendations={recommendations}
            gestureMode={gestureMode}
            onStatus={handleStatus}
            onInspect={setSelectedItem}
            onAddLink={() => setAddLinkOpen(true)}
            onEditArticle={editArticle}
          />
        )
      )}

      {import.meta.env.DEV && (
        <div className="mx-auto flex max-w-[1500px] flex-wrap justify-center gap-3 px-5 pb-8 sm:px-8 lg:px-14">
          {!activeBrand && items.length === 0 && (
            <button onClick={() => void seedSampleData().catch((caught: unknown) => setActionError(displayError(caught)))} className="border border-line px-4 py-3 text-[9px] uppercase tracking-[0.14em] hover:bg-surface">Load development sample catalog</button>
          )}
          {sampleDataPresent && (
            <button onClick={handleRemoveSampleData} className="border border-line px-4 py-3 text-[9px] uppercase tracking-[0.14em] text-muted hover:bg-surface">Remove sample catalog preview</button>
          )}
        </div>
      )}

      <footer className="border-t border-line px-5 py-5 text-center text-[9px] uppercase tracking-[0.14em] text-muted sm:px-8">
        A personal index of things worth keeping <span className="mx-2">·</span> Catalog stored on this device
      </footer>

      <TableOfContentsDrawer
        open={contentsOpen}
        entries={entries}
        brands={prioritizedBrands}
        activeEntryId={activeEntry.id}
        weeklyFeedActive={weeklyFeedOpen}
        ownedItemsActive={ownedItemsOpen}
        ownedItemCount={items.filter((item) => item.ownership === 'owned').length}
        onClose={() => setContentsOpen(false)}
        onSelectSpread={selectSpread}
        onSelectWeeklyFeed={selectWeeklyFeed}
        onSelectOwnedItems={selectOwnedItems}
        onManageBrands={openBrandManagement}
        onManageDepartments={openDepartmentManagement}
        onManageTags={openTagManagement}
        onSelectBrand={selectBrand}
      />
      {brandManagementOpen && (
        <BrandManagementModal
          brands={prioritizedBrands}
          items={items}
          onClose={() => setBrandManagementOpen(false)}
          onCreate={async (name) => {
            await createBrand(name)
            await syncCatalogChanges()
          }}
          onRename={async (currentName, nextName) => {
            await renameBrand(currentName, nextName)
            if (activeBrand === currentName) setActiveBrand(nextName.trim())
            await syncCatalogChanges()
          }}
          onDelete={handleDeleteBrand}
        />
      )}
      {departmentManagementOpen && (
        <DepartmentManagementModal
          departments={departments}
          items={items}
          articles={articles}
          onClose={() => setDepartmentManagementOpen(false)}
          onCreate={async (name) => {
            await createDepartment(name)
            await syncCatalogChanges()
          }}
          onRename={async (currentName, nextName) => {
            const activeDepartment = activeEntry.department
            const newName = nextName.trim()
            await renameDepartment(currentName, newName)
            const names = departments.map((department) => department === currentName ? newName : department)
            const reordered = [
              ...defaultDepartments.filter((department) => names.includes(department)),
              ...names.filter((department) => !defaultDepartments.includes(department)).sort((a, b) => a.localeCompare(b))
            ]
            const activeName = activeDepartment === currentName ? newName : activeDepartment
            const nextIndex = reordered.indexOf(activeName)
            if (nextIndex >= 0 && selectedSpreadIndex < departments.length) setActiveSpreadIndex(nextIndex)
            await syncCatalogChanges()
          }}
          onDelete={handleDeleteDepartment}
        />
      )}
      {tagManagementOpen && (
        <TagManagementModal
          tags={tags}
          items={items}
          onClose={() => setTagManagementOpen(false)}
          onCreate={async (name) => {
            await createTag(name)
            await syncCatalogChanges()
          }}
          onRename={async (currentName, nextName) => {
            await renameTag(currentName, nextName)
            await syncCatalogChanges()
          }}
          onDelete={handleDeleteTag}
        />
      )}
      {settingsOpen && (
        <SettingsModal
          settings={settings}
          onboarding={!settings.onboardingComplete}
          onSave={saveSettings}
          onClose={() => setSettingsOpen(false)}
          onResetHistory={resetRecommendationHistory}
        />
      )}
      {addLinkOpen && (
        <AddLinkModal
          key={editingArticle?.id ?? 'new-entry'}
          settings={settings}
          existingBrands={prioritizedBrands.map((brand) => brand.brandName)}
          existingTags={existingTags}
          availableDepartments={departments}
          initialDepartment={activeEntry.department}
          initialUrl={editingArticle ? undefined : sharedLink.url}
          initialTitle={editingArticle ? undefined : sharedLink.title}
          initialText={editingArticle ? undefined : sharedLink.text}
          existingArticle={editingArticle ?? undefined}
          onClose={closeAddLink}
          onSaveItem={saveCatalogItem}
          onSaveArticle={saveImportedArticle}
        />
      )}
      {assistantOpen && (
        <AssistantDrawer
          spread={activeEntry}
          items={spreadItems}
          article={activeArticle}
          settings={settings}
          onClose={() => setAssistantOpen(false)}
        />
      )}
      {selectedItem && (
        <QuickInspectModal
          item={selectedItem}
          existingBrands={prioritizedBrands.map((brand) => brand.brandName)}
          existingTags={existingTags}
          availableDepartments={departments}
          sameBrandItems={getSameBrandItems(items, selectedItem)}
          onClose={() => setSelectedItem(null)}
          onSave={saveCatalogItem}
          onDelete={removeCatalogItem}
          onInspect={setSelectedItem}
          onBrand={(brandName) => { setSelectedItem(null); selectBrand(brandName) }}
          onAlternatives={(item) => { setSelectedItem(null); setAlternativesItem(item) }}
        />
      )}
      {alternativesItem && (
        <AlternativesModal
          item={alternativesItem}
          items={items}
          settings={settings}
          onClose={() => setAlternativesItem(null)}
          onInspect={(item) => { setAlternativesItem(null); setSelectedItem(item) }}
        />
      )}
      {syncing && <div className="sr-only" role="status">Synchronizing catalog with Notion</div>}
    </div>
  )
}

export default function App() {
  return (
    <CatalogProvider>
      <MagazineApp />
    </CatalogProvider>
  )
}
