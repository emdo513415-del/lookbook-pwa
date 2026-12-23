import { ArrowDownRight, Pencil, Plus } from 'lucide-react'
import { ProductCard } from './ProductCard'
import { RelatedArticlesSection } from './RelatedArticlesSection'
import type { CatalogItem, EditorialArticle, MagazineSpread, ItemInteractionStatus } from '../types/catalog'

interface MagazineSpreadViewProps {
  spread: MagazineSpread
  article?: EditorialArticle
  items: CatalogItem[]
  recommendations: CatalogItem[]
  gestureMode: boolean
  onStatus: (item: CatalogItem, status: ItemInteractionStatus) => boolean | void
  onInspect: (item: CatalogItem) => void
  onAddLink: () => void
  onEditArticle: (article: EditorialArticle) => void
}

export function MagazineSpreadView({
  spread, article, items, recommendations, gestureMode, onStatus, onInspect, onAddLink, onEditArticle
}: MagazineSpreadViewProps) {
  return (
    <main className="mx-auto w-full max-w-[1500px] px-5 pb-24 pt-7 sm:px-8 sm:pt-12 lg:px-14 lg:pb-16">
      <div className="mb-5 flex items-center justify-between text-[9px] uppercase tracking-[0.15em] text-muted sm:mb-8 sm:text-[10px]">
        <span>Independent shopping journal</span>
        <span>FORME <span className="mx-1">/</span> Issue 01</span>
      </div>

      <section className="grid gap-8 border-y border-line py-7 sm:gap-10 sm:py-10 lg:grid-cols-[1.08fr_0.92fr] lg:gap-14 lg:py-14">
        <div className="flex flex-col justify-center">
          <p className="mb-4 text-[10px] uppercase tracking-[0.2em] text-muted">{spread.eyebrow}</p>
          <h1 className="max-w-3xl font-editorial text-[clamp(3.2rem,8vw,7.5rem)] leading-[0.83] tracking-[-0.045em]">{spread.title}</h1>
          <p className="mt-6 max-w-xl text-sm leading-7 text-ink/85 sm:mt-8 sm:text-base sm:leading-8">{spread.introduction}</p>
          {article && (
            <div className="mt-5 flex flex-wrap items-center gap-4">
              <p className="text-[10px] uppercase tracking-[0.13em] text-muted">Words by {article.author || 'FORME Editors'}</p>
              <button onClick={() => onEditArticle(article)} className="inline-flex items-center gap-2 text-[9px] uppercase tracking-[0.12em] underline underline-offset-4"><Pencil size={12} /> Edit article</button>
            </div>
          )}
          <div className="mt-8 flex items-center gap-3 text-[9px] uppercase tracking-[0.16em] text-muted">
            <ArrowDownRight size={17} /> An evolving edit · {spread.department}
          </div>
        </div>
        {article ? (
          <aside className="flex flex-col justify-center border-l border-line pl-6 sm:pl-10">
            <p className="mb-4 text-[9px] font-semibold uppercase tracking-[0.2em] text-muted">Key summary</p>
            <p className="font-editorial text-[28px] leading-[1.15] sm:text-[36px]">{article.keySummary || article.body}</p>
            <div className="mt-7 border-t border-line pt-5">
              <p className="mb-3 text-[9px] uppercase tracking-[0.17em] text-muted">From the article</p>
              <p className="text-sm leading-7 text-ink/85">{article.body}</p>
              {article.sourceURL && <a href={article.sourceURL} target="_blank" rel="noreferrer" className="mt-4 inline-block text-[9px] uppercase tracking-[0.13em] underline underline-offset-4">Read source</a>}
            </div>
          </aside>
        ) : (
          <aside className="relative flex min-h-[230px] flex-col justify-end overflow-hidden bg-surface px-6 py-7 sm:min-h-[320px] sm:px-9 sm:py-9 lg:min-h-[440px]">
            <span className="absolute right-5 top-2 font-editorial text-[110px] leading-none text-ink/10 sm:text-[160px]">“</span>
            <blockquote className="relative max-w-lg font-editorial text-[32px] italic leading-[1.08] sm:text-[43px]">{spread.pullQuote}</blockquote>
            <p className="mt-5 text-[9px] uppercase tracking-[0.16em] text-muted">A note on {spread.department}</p>
          </aside>
        )}
      </section>

      <section className="mt-8 sm:mt-12">
        <div className="mb-5 flex items-end justify-between border-b border-line pb-3 sm:mb-7">
          <div>
            <p className="text-[9px] uppercase tracking-[0.18em] text-muted">Curated for this spread</p>
            <h2 className="mt-1 font-editorial text-3xl sm:text-4xl">{article ? 'Alongside the story' : `The ${spread.department} edit`}</h2>
          </div>
          <span className="text-[9px] uppercase tracking-[0.12em] text-muted">{items.length} {items.length === 1 ? 'piece' : 'pieces'}</span>
        </div>
        {items.length ? (
          <div className="columns-2 gap-3 sm:columns-3 sm:gap-4 lg:columns-4 2xl:columns-5">
            {items.map((item) => (
              <ProductCard
                key={item.id}
                item={item}
                gestureMode={gestureMode}
                onStatus={onStatus}
                onInspect={onInspect}
              />
            ))}
          </div>
        ) : (
          <button onClick={onAddLink} className="flex min-h-40 w-full flex-col items-center justify-center gap-3 border border-dashed border-line text-center transition hover:bg-surface/40">
            <Plus size={19} />
            <span className="font-editorial text-2xl">Add the first piece to this spread</span>
            <span className="text-[9px] uppercase tracking-[0.14em] text-muted">Paste a product link</span>
          </button>
        )}
      </section>

      <section className="mt-12 border-t border-line pt-7 sm:mt-16 sm:pt-9">
        <div className="mb-5 flex items-end justify-between">
          <div>
            <p className="text-[9px] uppercase tracking-[0.18em] text-muted">Chosen around your taste</p>
            <h2 className="mt-1 font-editorial text-3xl sm:text-4xl">A few more to consider</h2>
          </div>
          <span className="hidden text-[9px] uppercase tracking-[0.12em] text-muted sm:block">From your saved catalog</span>
        </div>
        {recommendations.length ? (
          <div className="columns-2 gap-3 sm:columns-3 sm:gap-4 lg:columns-4 2xl:columns-5">
            {recommendations.slice(0, 3).map((item) => (
              <ProductCard
                key={item.id}
                item={item}
                gestureMode={gestureMode}
                onStatus={onStatus}
                onInspect={onInspect}
              />
            ))}
          </div>
        ) : (
          <p className="border border-line bg-surface/35 px-5 py-6 text-sm leading-6 text-muted">
            Add more pieces and save a few favourites to build recommendations from your own catalog.
          </p>
        )}
      </section>

      <RelatedArticlesSection department={spread.department} />
    </main>
  )
}
