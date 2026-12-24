import { ArrowLeft, PackageOpen } from 'lucide-react'
import { ProductCard } from './ProductCard'
import type { CatalogItem, ItemInteractionStatus } from '../types/catalog'

interface OwnedItemsPageProps {
  items: CatalogItem[]
  gestureMode: boolean
  onBack: () => void
  onStatus: (item: CatalogItem, status: ItemInteractionStatus) => boolean | void
  onInspect: (item: CatalogItem) => void
}

export function OwnedItemsPage({ items, gestureMode, onBack, onStatus, onInspect }: OwnedItemsPageProps) {
  return (
    <main className="mx-auto min-h-[calc(100vh-64px)] max-w-[1500px] px-5 pb-20 pt-8 sm:px-8 sm:pt-12 lg:px-14">
      <button onClick={onBack} className="mb-8 inline-flex items-center gap-2 text-[9px] uppercase tracking-[0.16em] text-muted hover:text-ink"><ArrowLeft size={15} /> Return to the edit</button>
      <div className="mb-8 border-b border-line pb-7 sm:mb-10 sm:pb-10">
        <p className="mb-2 text-[9px] uppercase tracking-[0.19em] text-muted">Your collection</p>
        <h1 className="font-editorial text-6xl leading-none sm:text-8xl">Owned objects</h1>
        <p className="mt-4 max-w-xl text-sm leading-7 text-muted">Kept separate from editorial picks. Your owned pieces still inform recommendations for what might complement them.</p>
      </div>
      {items.length ? (
        <div className="columns-2 gap-3 sm:columns-3 sm:gap-4 lg:columns-4 2xl:columns-5">
          {items.map((item) => <ProductCard key={item.id} item={item} gestureMode={gestureMode} onStatus={onStatus} onInspect={onInspect} />)}
        </div>
      ) : (
        <div className="flex min-h-48 flex-col items-center justify-center gap-3 border border-dashed border-line text-center text-muted">
          <PackageOpen size={22} strokeWidth={1.4} />
          <p className="font-editorial text-2xl text-ink">Nothing in your collection yet</p>
          <p className="text-sm">Edit an item and mark it as owned to keep it here.</p>
        </div>
      )}
    </main>
  )
}
