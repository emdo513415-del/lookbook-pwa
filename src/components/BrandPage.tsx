import { ArrowLeft, Clock3 } from 'lucide-react'
import { ProductCard } from './ProductCard'
import { RelatedArticlesSection } from './RelatedArticlesSection'
import type { BrandMeta, CatalogItem, ItemInteractionStatus } from '../types/catalog'

interface BrandPageProps {
  brand: BrandMeta
  items: CatalogItem[]
  gestureMode: boolean
  onBack: () => void
  onStatus: (item: CatalogItem, status: ItemInteractionStatus) => boolean | void
  onInspect: (item: CatalogItem) => void
  onAddLink: () => void
}

export function BrandPage({ brand, items, gestureMode, onBack, onStatus, onInspect, onAddLink }: BrandPageProps) {
  return (
    <main className="mx-auto min-h-[calc(100vh-64px)] max-w-[1500px] px-5 pb-20 pt-8 sm:px-8 sm:pt-12 lg:px-14">
      <button onClick={onBack} className="mb-8 inline-flex items-center gap-2 text-[9px] uppercase tracking-[0.16em] text-muted hover:text-ink"><ArrowLeft size={15} /> Return to the spread</button>
      <div className="mb-8 border-b border-line pb-7 sm:mb-10 sm:pb-10">
        <p className="mb-2 text-[9px] uppercase tracking-[0.19em] text-muted">Brand index / Featured label</p>
        <h1 className="font-editorial text-6xl leading-none sm:text-8xl">{brand.brandName}</h1>
        <p className="mt-4 flex items-center gap-2 text-[10px] uppercase tracking-[0.12em] text-muted">
          <Clock3 size={14} /> {brand.lastSeenAt ? `Last visited ${new Date(brand.lastSeenAt).toLocaleString()}` : 'New to your reading list'}
        </p>
      </div>
      {items.length ? (
        <div className="columns-2 gap-3 sm:columns-3 sm:gap-4 lg:columns-4 2xl:columns-5">
          {items.map((item) => (
            <ProductCard key={item.id} item={item} gestureMode={gestureMode} onStatus={onStatus} onInspect={onInspect} />
          ))}
        </div>
      ) : (
        <div className="border border-line bg-surface/35 px-5 py-7">
          <p className="font-editorial text-2xl">No products saved for this brand yet.</p>
          <button onClick={onAddLink} className="mt-4 text-[9px] uppercase tracking-[0.15em] underline underline-offset-4">Add a link</button>
        </div>
      )}
      <RelatedArticlesSection items={items} />
    </main>
  )
}
