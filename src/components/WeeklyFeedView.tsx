import { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { loadWeeklyFeed, type WeeklyFeedSelection } from '../services/weeklyFeedService'
import type { CatalogItem, ItemInteractionStatus } from '../types/catalog'
import { ProductCard } from './ProductCard'
import { RelatedArticlesSection } from './RelatedArticlesSection'

interface WeeklyFeedViewProps {
  items: CatalogItem[]
  gestureMode: boolean
  onStatus: (item: CatalogItem, status: ItemInteractionStatus) => boolean | void
  onInspect: (item: CatalogItem) => void
  onAddLink: () => void
}

export function WeeklyFeedView({ items, gestureMode, onStatus, onInspect, onAddLink }: WeeklyFeedViewProps) {
  const [selection, setSelection] = useState<WeeklyFeedSelection | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    void loadWeeklyFeed()
      .then((result) => {
        if (active) {
          setSelection(result)
          setError('')
        }
      })
      .catch((caught: unknown) => {
        if (active) setError(caught instanceof Error ? caught.message : 'This week’s edit could not be loaded.')
      })
    return () => { active = false }
  }, [items])

  const weekLabel = selection
    ? new Date(`${selection.weekKey}T12:00:00Z`).toLocaleDateString(undefined, { month: 'long', day: 'numeric', timeZone: 'UTC' })
    : ''

  return (
    <main className="mx-auto w-full max-w-[1500px] px-5 pb-24 pt-7 sm:px-8 sm:pt-12 lg:px-14 lg:pb-16">
      <div className="mb-5 flex items-center justify-between text-[9px] uppercase tracking-[0.15em] text-muted sm:mb-8 sm:text-[10px]">
        <span>Independent shopping journal</span>
        <span>FORME <span className="mx-1">/</span> Issue 01</span>
      </div>

      <section className="flex flex-col justify-between gap-6 border-y border-line py-8 sm:flex-row sm:items-end sm:py-12">
        <div>
          <p className="mb-4 text-[10px] uppercase tracking-[0.2em] text-muted">The weekly edit{weekLabel ? ` · Week of ${weekLabel}` : ''}</p>
          <h1 className="font-editorial text-[clamp(3.2rem,8vw,7.5rem)] leading-[0.83] tracking-[-0.045em]">Worth a closer look.</h1>
          <p className="mt-6 max-w-xl text-sm leading-7 text-ink/85 sm:mt-8 sm:text-base sm:leading-8">
            New finds and returning favorites from your catalog, gathered into one small edit.
          </p>
        </div>
        <p className="shrink-0 text-[10px] uppercase tracking-[0.14em] text-muted">
          {selection ? `${selection.items.length} of 20 this week` : 'Preparing this week’s edit'}
        </p>
      </section>

      {error && <p role="alert" className="mt-6 border border-line bg-surface/50 px-4 py-3 text-sm">{error}</p>}

      {!selection && !error && (
        <p role="status" className="mt-8 border border-line bg-surface/35 px-5 py-6 text-sm text-muted sm:mt-12">
          Gathering this week’s edit…
        </p>
      )}

      {selection?.items.length ? (
        <section className="mt-8 sm:mt-12">
          <div className="mb-5 flex items-end justify-between border-b border-line pb-3 sm:mb-7">
            <div>
              <p className="text-[9px] uppercase tracking-[0.18em] text-muted">New finds & familiar favorites</p>
              <h2 className="mt-1 font-editorial text-3xl sm:text-4xl">Your lookbook</h2>
            </div>
            <span className="text-[9px] uppercase tracking-[0.12em] text-muted">
              {selection.remainingSlots} {selection.remainingSlots === 1 ? 'place' : 'places'} left
            </span>
          </div>
          <div className="columns-2 gap-3 sm:columns-3 sm:gap-4 lg:columns-4 2xl:columns-5">
            {selection.items.map((item) => (
              <ProductCard key={item.id} item={item} gestureMode={gestureMode} onStatus={onStatus} onInspect={onInspect} />
            ))}
          </div>
        </section>
      ) : selection && (
        <section className="mt-8 sm:mt-12">
          {selection.totalItems ? (
            <p className="border border-line bg-surface/35 px-5 py-6 text-sm leading-6 text-muted">
              Everything in your catalog has had its turn this week. New finds appear right away; previous picks return after 15–30 days.
            </p>
          ) : (
            <button onClick={onAddLink} className="flex min-h-48 w-full flex-col items-center justify-center gap-3 border border-dashed border-line text-center transition hover:bg-surface/40">
              <Plus size={19} />
              <span className="font-editorial text-2xl">Add the first piece</span>
              <span className="text-[9px] uppercase tracking-[0.14em] text-muted">Paste a product link</span>
            </button>
          )}
        </section>
      )}
      {selection?.items.length ? <RelatedArticlesSection items={selection.items} /> : null}
    </main>
  )
}
