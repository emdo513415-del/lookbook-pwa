import { useEffect, useRef, useState } from 'react'
import { ExternalLink, Newspaper, RefreshCw, X } from 'lucide-react'
import { ProductCard } from './ProductCard'
import {
  cacheRelatedArticles,
  cleanRelatedArticle,
  fetchRelatedArticles,
  readCachedRelatedArticles,
  relatedArticlesCacheDurationMs
} from '../services/editorialDiscoveryService'
import type { CatalogItem, ItemInteractionStatus, ProductDepartment, RelatedArticle, RelatedArticleCache } from '../types/catalog'

interface RelatedArticlesSectionProps {
  department: ProductDepartment
  items: CatalogItem[]
  gestureMode: boolean
  onStatus: (item: CatalogItem, status: ItemInteractionStatus) => boolean | void
  onInspect: (item: CatalogItem) => void
}

type FeedPost = { kind: 'item'; item: CatalogItem } | { kind: 'article'; article: RelatedArticle }

function mixPosts(items: CatalogItem[], articles: RelatedArticle[]): FeedPost[] {
  const posts: FeedPost[] = []
  let itemIndex = 0
  let articleIndex = 0
  while (itemIndex < items.length || articleIndex < articles.length) {
    const itemProgress = itemIndex / Math.max(items.length, 1)
    const articleProgress = articleIndex / Math.max(articles.length, 1)
    if (articleIndex < articles.length && (itemIndex >= items.length || articleProgress <= itemProgress)) {
      posts.push({ kind: 'article', article: cleanRelatedArticle(articles[articleIndex]) })
      articleIndex += 1
    } else {
      posts.push({ kind: 'item', item: items[itemIndex] })
      itemIndex += 1
    }
  }
  return posts
}

function shortSummary(value: string, maximum = 36): string {
  const words = value.trim().replace(/\s+/g, ' ').split(' ').filter(Boolean)
  if (!words.length) return ''
  return words.length > maximum ? `${words.slice(0, maximum).join(' ')}…` : words.join(' ')
}

function RelatedArticleCard({
  article,
  onSelect
}: {
  article: RelatedArticle
  onSelect: (article: RelatedArticle) => void
}) {
  const [imageUnavailable, setImageUnavailable] = useState(!article.imageUrl)
  return (
    <button
      type="button"
      onClick={() => onSelect(article)}
      aria-label={`Open article: ${article.title}`}
      className="mb-5 block w-full break-inside-avoid text-left"
    >
      <div className="overflow-hidden bg-surface">
        {!imageUnavailable
          ? <img src={article.imageUrl ?? undefined} alt="" loading="lazy" onError={() => setImageUnavailable(true)} className="w-full object-cover transition duration-500 hover:scale-[1.02]" />
          : <div className="flex aspect-[4/3] items-center justify-center text-muted"><Newspaper size={28} strokeWidth={1} /></div>}
      </div>
      <span className="mt-2 block font-editorial text-xl leading-tight">{article.title}</span>
      <span className="mt-1 block text-[10px] leading-5 text-muted">
        {shortSummary(article.summary) || `Recent coverage from ${article.source || 'the editorial desk'}`}
      </span>
    </button>
  )
}

function RelatedArticleModal({ article, onClose }: { article: RelatedArticle; onClose: () => void }) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-ink/25 sm:items-center sm:p-5" role="dialog" aria-modal="true" aria-labelledby="related-article-title">
      <section className="max-h-[92vh] w-full max-w-2xl overflow-y-auto border border-line bg-paper p-5 safe-area-bottom sm:p-8">
        <div className="mb-5 flex items-start justify-between gap-5">
          <div>
            <p className="mb-2 text-[9px] uppercase tracking-[0.17em] text-muted">
              {article.source}{article.publishedAt ? ` · ${new Date(article.publishedAt).toLocaleDateString()}` : ''}
            </p>
            <h2 id="related-article-title" className="font-editorial text-3xl leading-tight sm:text-4xl">{article.title}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close article preview" className="rounded-full p-2 hover:bg-surface"><X size={19} /></button>
        </div>
        {article.imageUrl && <img src={article.imageUrl} alt="" className="mb-5 max-h-[45vh] w-full bg-surface object-cover" />}
        <p className="mb-4 text-[9px] uppercase tracking-[0.16em] text-muted">From the {article.department} desk</p>
        <p className="font-editorial text-xl leading-relaxed">{shortSummary(article.summary, 100) || 'No article summary is available.'}</p>
        <a href={article.url} target="_blank" rel="noopener noreferrer" className="mt-6 inline-flex items-center gap-2 bg-ink px-4 py-3 text-[9px] uppercase tracking-[0.15em] text-paper">
          Read at source <ExternalLink size={13} />
        </a>
      </section>
    </div>
  )
}

export function RelatedArticlesSection({ department, items, gestureMode, onStatus, onInspect }: RelatedArticlesSectionProps) {
  const [articles, setArticles] = useState<RelatedArticle[]>([])
  const [selectedArticle, setSelectedArticle] = useState<RelatedArticle | null>(null)
  const [fetchedAt, setFetchedAt] = useState('')
  const [loading, setLoading] = useState(true)
  const [online, setOnline] = useState(() => typeof navigator === 'undefined' || navigator.onLine)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [retryVersion, setRetryVersion] = useState(0)
  const handledRetryVersion = useRef(0)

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
    const controller = new AbortController()
    let active = true
    const forceRefresh = retryVersion !== handledRetryVersion.current
    handledRetryVersion.current = retryVersion
    setLoading(true)
    setError('')
    setNotice('')
    setArticles([])
    setFetchedAt('')

    void (async () => {
      let cached: RelatedArticleCache | undefined
      let cacheReadError = ''
      try {
        cached = await readCachedRelatedArticles(department)
      } catch (caught) {
        cacheReadError = caught instanceof Error ? caught.message : 'The saved article cache could not be read.'
      }
      if (!active) return
      if (cached) {
        setArticles(cached.articles.map(cleanRelatedArticle))
        setFetchedAt(cached.fetchedAt)
      }

      if (!online) {
        if (cached?.articles.length) setNotice(`Offline · showing saved ${department} coverage.`)
        else if (cached) setNotice(`Offline · no articles were in the last saved ${department} feed.`)
        else setError(`No saved ${department} articles are available offline. Reconnect and try again.`)
        setLoading(false)
        return
      }

      const age = cached ? Date.now() - Date.parse(cached.fetchedAt) : Number.POSITIVE_INFINITY
      const cacheIsFresh = Boolean(cached && age >= 0 && age < relatedArticlesCacheDurationMs)
      if (cacheIsFresh && !forceRefresh) {
        if (cacheReadError) setNotice(cacheReadError)
        setLoading(false)
        return
      }
      if (cached) setNotice(`Refreshing saved ${department} coverage…`)

      try {
        const feed = await fetchRelatedArticles(department, controller.signal)
        if (!active) return
        setArticles(feed.articles)
        const keepPreviousOfflineCache = !feed.articles.length && Boolean(cached?.articles.length)
        setFetchedAt(keepPreviousOfflineCache ? cached?.fetchedAt ?? '' : feed.fetchedAt)
        setError('')
        setNotice(keepPreviousOfflineCache ? `No new ${department} coverage. Saved articles remain available offline.` : '')
        if (!keepPreviousOfflineCache) {
          try {
            await cacheRelatedArticles(feed)
          } catch (caught) {
            const reason = caught instanceof Error ? caught.message : 'IndexedDB could not save the article cache.'
            setNotice(`Articles loaded, but could not be saved for offline reading: ${reason}`)
          }
        }
      } catch (caught) {
        if (!active || controller.signal.aborted) return
        const reason = caught instanceof Error ? caught.message : 'The editorial feed could not be loaded.'
        if (cached?.articles.length) setNotice(`Showing saved ${department} coverage. Refresh failed: ${reason}`)
        else setError(reason)
      } finally {
        if (active) setLoading(false)
      }
    })()

    return () => {
      active = false
      controller.abort()
    }
  }, [department, online, retryVersion])

  const retrySearch = () => setRetryVersion((current) => current + 1)
  const posts = mixPosts(items, articles)

  return (
    <>
      <section className="mt-8 border-t border-line pt-7 sm:mt-12 sm:pt-9">
        <div className="mb-5 flex items-end justify-between border-b border-line pb-3">
          <div>
            <p className="text-[9px] uppercase tracking-[0.18em] text-muted">Weekly collage · {department}</p>
            <h2 className="mt-1 font-editorial text-3xl sm:text-4xl">Finds & stories</h2>
            {fetchedAt && <p className="mt-2 text-[10px] leading-5 text-muted">Saved {new Date(fetchedAt).toLocaleString()}</p>}
          </div>
          {loading && <span role="status" className="text-[9px] uppercase tracking-[0.12em] text-muted">{articles.length ? 'Refreshing…' : 'Loading…'}</span>}
        </div>
        {notice && <p role="status" className="mb-4 border border-line bg-surface/35 px-4 py-3 text-xs leading-5 text-muted">{notice}</p>}
        {error ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border border-line bg-surface/35 px-4 py-4">
            <p role="alert" className="text-sm text-muted">{error}</p>
            <button type="button" onClick={retrySearch} className="inline-flex items-center gap-2 text-[9px] uppercase tracking-[0.12em]"><RefreshCw size={13} /> Try again</button>
          </div>
        ) : posts.length ? (
          <>
            <div className="columns-2 gap-3 sm:columns-3 sm:gap-4 lg:columns-4">
              {posts.map((post) => post.kind === 'item'
                ? <ProductCard key={`item-${post.item.id}`} item={post.item} gestureMode={gestureMode} onStatus={onStatus} onInspect={onInspect} />
                : <RelatedArticleCard key={`article-${post.article.id}`} article={post.article} onSelect={(article) => setSelectedArticle(cleanRelatedArticle(article))} />)}
            </div>
            <button type="button" onClick={retrySearch} disabled={!online || loading} className="mt-2 inline-flex items-center gap-2 border border-line px-3 py-2 text-[9px] uppercase tracking-[0.12em] text-muted hover:bg-surface disabled:opacity-50">
              <RefreshCw size={13} /> Refresh articles
            </button>
          </>
        ) : !loading ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border border-line bg-surface/35 px-5 py-5">
            <p className="text-sm leading-6 text-muted">
              {online
                ? `No related articles are available for ${department} right now. Try again later.`
                : `No saved ${department} articles are available offline. Reconnect to load this department’s coverage.`}
            </p>
            <button type="button" onClick={retrySearch} disabled={!online} className="inline-flex items-center gap-2 text-[9px] uppercase tracking-[0.12em] disabled:opacity-50"><RefreshCw size={13} /> Retry</button>
          </div>
        ) : null}
      </section>
      {selectedArticle && <RelatedArticleModal article={selectedArticle} onClose={() => setSelectedArticle(null)} />}
    </>
  )
}
