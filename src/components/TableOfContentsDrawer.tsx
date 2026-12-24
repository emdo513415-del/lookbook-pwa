import { House, PackageOpen, Settings2, X } from 'lucide-react'
import type { BrandMeta, EditorialArticle, MagazineSpread } from '../types/catalog'

export interface SpreadEntry extends MagazineSpread {
  article?: EditorialArticle
}

interface TableOfContentsDrawerProps {
  open: boolean
  entries: SpreadEntry[]
  brands: BrandMeta[]
  activeEntryId: string
  weeklyFeedActive: boolean
  ownedItemsActive: boolean
  ownedItemCount: number
  onClose: () => void
  onSelectWeeklyFeed: () => void
  onSelectOwnedItems: () => void
  onManageBrands: () => void
  onManageDepartments: () => void
  onManageTags: () => void
  onSelectSpread: (index: number) => void
  onSelectBrand: (brandName: string) => void
}

export function TableOfContentsDrawer({
  open, entries, brands, activeEntryId, weeklyFeedActive, ownedItemsActive, ownedItemCount,
  onClose, onSelectWeeklyFeed, onSelectOwnedItems, onManageBrands, onManageDepartments, onManageTags, onSelectSpread, onSelectBrand
}: TableOfContentsDrawerProps) {
  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex justify-start">
      <button onClick={onClose} aria-label="Close table of contents" className="absolute inset-0 bg-ink/25" />
      <aside className="relative flex h-full w-[min(90vw,440px)] flex-col border-r border-line bg-paper">
        <div className="flex items-center justify-between border-b border-line px-5 py-5 sm:px-7">
          <div>
            <p className="text-[9px] uppercase tracking-[0.17em] text-muted">Issue 01</p>
            <h2 className="mt-1 font-editorial text-3xl">Contents</h2>
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-full p-2 hover:bg-surface"><X size={19} /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-7">
          <button
            onClick={onSelectWeeklyFeed}
            className={`mb-7 flex w-full items-center gap-3 border-b border-line py-3 text-left transition hover:bg-surface/40 ${weeklyFeedActive ? 'bg-surface/50' : ''}`}
          >
            <House size={16} />
            <span>
              <span className="block font-editorial text-[21px] leading-tight">This week’s edit</span>
              <span className="mt-1 block text-[9px] uppercase tracking-[0.12em] text-muted">New & returning finds · up to 20</span>
            </span>
          </button>
          <button
            onClick={onSelectOwnedItems}
            className={`mb-7 flex w-full items-center gap-3 border-b border-line py-3 text-left transition hover:bg-surface/40 ${ownedItemsActive ? 'bg-surface/50' : ''}`}
          >
            <PackageOpen size={16} />
            <span>
              <span className="block font-editorial text-[21px] leading-tight">Owned items</span>
              <span className="mt-1 block text-[9px] uppercase tracking-[0.12em] text-muted">Your collection · {ownedItemCount}</span>
            </span>
          </button>
          <div className="mb-3 flex items-center justify-between gap-2">
            <p className="text-[9px] font-semibold uppercase tracking-[0.17em] text-muted">Spreads & stories</p>
            <div className="flex gap-3">
              <button onClick={onManageDepartments} className="inline-flex items-center gap-1 text-[9px] uppercase tracking-[0.1em] text-muted hover:text-ink">
                <Settings2 size={12} /> Departments
              </button>
              <button onClick={onManageTags} className="inline-flex items-center gap-1 text-[9px] uppercase tracking-[0.1em] text-muted hover:text-ink">
                <Settings2 size={12} /> Tags
              </button>
            </div>
          </div>
          <nav className="space-y-1">
            {entries.map((entry, index) => (
              <button
                key={entry.id}
                onClick={() => onSelectSpread(index)}
                className={`flex w-full items-start justify-between gap-3 border-b border-line py-3 text-left transition hover:bg-surface/40 ${entry.id === activeEntryId ? 'bg-surface/50' : ''}`}
              >
                <span>
                  <span className="block font-editorial text-[21px] leading-tight">{entry.title}</span>
                  <span className="mt-1 block text-[9px] uppercase tracking-[0.12em] text-muted">{entry.article ? 'Article' : entry.department}</span>
                </span>
                <span className="pt-1 font-editorial text-lg text-muted">{String(index + 1).padStart(2, '0')}</span>
              </button>
            ))}
          </nav>
          <div className="mt-8">
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="text-[9px] font-semibold uppercase tracking-[0.17em] text-muted">Featured brands · least recently seen</p>
              <button onClick={onManageBrands} className="inline-flex items-center gap-1 text-[9px] uppercase tracking-[0.1em] text-muted hover:text-ink">
                <Settings2 size={12} /> Manage
              </button>
            </div>
            {brands.length ? brands.map((brand, index) => (
              <button key={brand.brandName} onClick={() => onSelectBrand(brand.brandName)} className="flex w-full items-center justify-between border-b border-line py-3 text-left hover:bg-surface/40">
                <span className="font-editorial text-xl">{brand.brandName}</span>
                <span className="text-[9px] uppercase tracking-[0.12em] text-muted">Priority {index + 1}</span>
              </button>
            )) : <p className="text-sm leading-6 text-muted">Brands will appear here as you add catalog items.</p>}
          </div>
        </div>
      </aside>
    </div>
  )
}
