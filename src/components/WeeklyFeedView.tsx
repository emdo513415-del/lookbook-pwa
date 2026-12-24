import { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { loadWeeklyFeed, type WeeklyFeedSelection } from '../services/weeklyFeedService'
import type { CatalogItem, ItemInteractionStatus, ProductDepartment } from '../types/catalog'
import { RelatedArticlesSection } from './RelatedArticlesSection'

interface WeeklyFeedViewProps {
  items: CatalogItem[]
  department: ProductDepartment
  gestureMode: boolean
  onStatus: (item: CatalogItem, status: ItemInteractionStatus) => boolean | void
  onInspect: (item: CatalogItem) => void
  onAddLink: () => void
}

export function WeeklyFeedView({ items, department, gestureMode, onStatus, onInspect, onAddLink }: WeeklyFeedViewProps) {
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
            A collage of new finds, returning favorites, and stories chosen for your current department.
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

      {selection && (
        <>
          <div className="mt-8 flex justify-end text-[9px] uppercase tracking-[0.12em] text-muted sm:mt-12">
            {selection.remainingSlots} {selection.remainingSlots === 1 ? 'product place' : 'product places'} left this week
          </div>
          <RelatedArticlesSection
            department={department}
            items={selection.items}
            gestureMode={gestureMode}
            onStatus={onStatus}
            onInspect={onInspect}
          />
          {!selection.items.length && selection.totalItems > 0 && (
            <section className="mt-5">
              <p className="border border-line bg-surface/35 px-5 py-6 text-sm leading-6 text-muted">
                Everything in your catalog has had its turn this week. New finds appear right away; previous picks return after 15–30 days.
              </p>
            </section>
          )}
          {!selection.totalItems && (
            <section className="mt-5">
              <button onClick={onAddLink} className="flex min-h-48 w-full flex-col items-center justify-center gap-3 border border-dashed border-line text-center transition hover:bg-surface/40">
                <Plus size={19} />
                <span className="font-editorial text-2xl">Add the first piece</span>
                <span className="text-[9px] uppercase tracking-[0.14em] text-muted">Paste a product link</span>
              </button>
            </section>
          )}
        </>
      )}
    </main>
  )
}
