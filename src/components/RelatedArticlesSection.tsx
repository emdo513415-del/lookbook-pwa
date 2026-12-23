import { useEffect, useState } from 'react'
import { ExternalLink, Newspaper, RefreshCw, X } from 'lucide-react'
import { discoverRelatedArticles } from '../services/editorialDiscoveryService'
import { fetchProductMetadata } from '../services/productMetadataService'
import type { CatalogItem, RelatedArticle } from '../types/catalog'

interface RelatedArticlesSectionProps {
  items: CatalogItem[]
}

function publisherPreview(value: string | undefined): string {
  const words = value?.trim().replace(/\s+/g, ' ').split(' ').filter(Boolean) ?? []
  if (!words.length) return ''
  return words.length > 45 ? `${words.slice(0, 45).join(' ')}…` : words.join(' ')
}

function RelatedArticleCard({
  article,
  onSelect
}: {
  article: RelatedArticle
  onSelect: (article: RelatedArticle) => void
}) {
  const [imageUnavailable, setImageUnavailable] = useState(!article.imageURL)
  return (
    <button
      type="button"
      onClick={() => onSelect(article)}
      aria-label={`Open article: ${article.title}`}
      className="mb-5 block w-full break-inside-avoid text-left"
    >
      <div className="overflow-hidden bg-surface">
        {!imageUnavailable
          ? <img src={article.imageURL} alt="" loading="lazy" onError={() => setImageUnavailable(true)} className="w-full object-cover transition duration-500 hover:scale-[1.02]" />
          : <div className="flex aspect-[4/3] items-center justify-center text-muted"><Newspaper size={28} strokeWidth={1} /></div>}
      </div>
      <span className="mt-2 block font-editorial text-xl leading-tight">{article.title}</span>
      <span className="mt-1 block text-[10px] leading-5 text-muted">
        Recent coverage of {article.relatedTo} · {article.sourceDomain}
      </span>
    </button>
  )
}

function RelatedArticleModal({ article, onClose }: { article: RelatedArticle; onClose: () => void }) {
  const [summary, setSummary] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    void fetchProductMetadata(article.sourceURL, controller.signal)
      .then((metadata) => {
        setSummary(publisherPreview(metadata.description))
        setError('')
      })
      .catch((caught: unknown) => {
        if (controller.signal.aborted) return
        setError(caught instanceof Error ? caught.message : 'The publisher preview could not be loaded.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [article])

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
              {article.sourceDomain}{article.publishedAt ? ` · ${new Date(article.publishedAt).toLocaleDateString()}` : ''}
            </p>
            <h2 id="related-article-title" className="font-editorial text-3xl leading-tight sm:text-4xl">{article.title}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close article preview" className="rounded-full p-2 hover:bg-surface"><X size={19} /></button>
        </div>
        {article.imageURL && <img src={article.imageURL} alt="" className="mb-5 max-h-[45vh] w-full bg-surface object-cover" />}
        <p className="mb-4 text-[9px] uppercase tracking-[0.16em] text-muted">Publisher preview · related to {article.relatedTo}</p>
        {loading ? (
          <p role="status" className="border border-line bg-surface/35 px-4 py-4 text-sm text-muted">Loading the publisher’s short description…</p>
        ) : summary ? (
          <p className="font-editorial text-xl leading-relaxed">{summary}</p>
        ) : (
          <p role={error ? 'status' : undefined} className="text-sm leading-6 text-muted">
            {error ? 'A publisher preview is unavailable in this browser. You can read the article at its original source.' : 'The publisher did not provide a short description. Open the source to read the article.'}
          </p>
        )}
        {error && <p className="mt-3 text-xs leading-5 text-muted">{error}</p>}
        <p className="mt-5 border-t border-line pt-4 text-[10px] leading-5 text-muted">This preview shows only a brief publisher description; the full article remains on its original site.</p>
        <a href={article.sourceURL} target="_blank" rel="noopener noreferrer" className="mt-5 inline-flex items-center gap-2 bg-ink px-4 py-3 text-[9px] uppercase tracking-[0.15em] text-paper">
          Read at source <ExternalLink size={13} />
        </a>
      </section>
    </div>
  )
}

export function RelatedArticlesSection({ items }: RelatedArticlesSectionProps) {
  const [articles, setArticles] = useState<RelatedArticle[]>([])
  const [selectedArticle, setSelectedArticle] = useState<RelatedArticle | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const searchKey = items
    .map((item) => `${item.brand.trim().toLocaleLowerCase()}:${item.name.trim().toLocaleLowerCase()}`)
    .join('|')

  useEffect(() => {
    if (!items.length) {
      setArticles([])
      setError('')
      return
    }

    const controller = new AbortController()
    setLoading(true)
    setArticles([])
    setSelectedArticle(null)
    setError('')
    void discoverRelatedArticles(items, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setArticles(result)
      })
      .catch((caught: unknown) => {
        if (controller.signal.aborted) return
        setArticles([])
        setError(caught instanceof Error ? caught.message : 'Related article search failed.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [items, retry, searchKey])

  if (!items.length) return null

  return (
    <>
      <section className="mt-12 border-t border-line pt-7 sm:mt-16 sm:pt-9">
        <div className="mb-5 flex items-end justify-between border-b border-line pb-3">
          <div>
            <p className="text-[9px] uppercase tracking-[0.18em] text-muted">Recent coverage · GDELT</p>
            <h2 className="mt-1 font-editorial text-3xl sm:text-4xl">Around this edit</h2>
            <p className="mt-2 text-[10px] leading-5 text-muted">Searches send up to four visible brand/item names to GDELT via the configured proxy. Results are not saved to your catalog.</p>
          </div>
          {loading && <span className="text-[9px] uppercase tracking-[0.12em] text-muted">Searching…</span>}
        </div>
        {error ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border border-line bg-surface/35 px-4 py-4">
            <p role="alert" className="text-sm text-muted">{error}</p>
            <button type="button" onClick={() => setRetry((current) => current + 1)} className="inline-flex items-center gap-2 text-[9px] uppercase tracking-[0.12em]"><RefreshCw size={13} /> Try again</button>
          </div>
        ) : articles.length ? (
          <div className="columns-2 gap-3 sm:columns-3 sm:gap-4 lg:columns-4">
            {articles.map((article) => <RelatedArticleCard key={article.id} article={article} onSelect={setSelectedArticle} />)}
          </div>
        ) : !loading ? (
          <p className="border border-line bg-surface/35 px-5 py-5 text-sm leading-6 text-muted">No recent English-language coverage matched the products visible on this page.</p>
        ) : null}
      </section>
      {selectedArticle && <RelatedArticleModal article={selectedArticle} onClose={() => setSelectedArticle(null)} />}
    </>
  )
}
