import { useState } from 'react'
import { Sparkles, X } from 'lucide-react'
import { findSmartAlternatives, type SmartTier } from '../services/aiService'
import type { AppSettings, CatalogItem } from '../types/catalog'

const tiers: SmartTier[] = ['Budget', 'Premium', 'Alternative']

interface AlternativesModalProps {
  item: CatalogItem
  items: CatalogItem[]
  settings: AppSettings
  onClose: () => void
  onInspect: (item: CatalogItem) => void
}

export function AlternativesModal({ item, items, settings, onClose, onInspect }: AlternativesModalProps) {
  const [tier, setTier] = useState<SmartTier>('Budget')
  const [results, setResults] = useState<CatalogItem[]>([])
  const [note, setNote] = useState('')
  const [loading, setLoading] = useState(false)

  async function search(nextTier: SmartTier) {
    setTier(nextTier)
    setLoading(true)
    setNote('')
    try {
      const result = await findSmartAlternatives(settings, item, items, nextTier)
      setResults(result.value)
      setNote(result.note ?? (result.source === 'local' ? 'Matched against items already in your local catalog.' : 'Ranked from items in your local catalog.'))
    } catch (error) {
      setNote(error instanceof Error ? error.message : 'Could not find alternatives.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-ink/25 sm:items-center sm:p-5" role="dialog" aria-modal="true" aria-labelledby="alternatives-title">
      <section className="max-h-[90vh] w-full max-w-xl overflow-y-auto border border-line bg-paper p-5 safe-area-bottom sm:p-8">
        <div className="flex items-start justify-between">
          <div>
            <p className="mb-2 flex items-center gap-2 text-[9px] uppercase tracking-[0.16em] text-muted"><Sparkles size={14} /> Smart alternatives</p>
            <h2 id="alternatives-title" className="font-editorial text-3xl">{item.name}</h2>
            <p className="mt-1 text-xs text-muted">Search similar {item.department} pieces saved locally.</p>
          </div>
          <button onClick={onClose} aria-label="Close alternatives" className="rounded-full p-2 hover:bg-surface"><X size={19} /></button>
        </div>
        <div className="mt-5 grid grid-cols-3 gap-2">
          {tiers.map((option) => <button key={option} onClick={() => void search(option)} className={`border px-2 py-2 text-[9px] uppercase tracking-[0.12em] ${tier === option ? 'border-ink bg-surface' : 'border-line hover:bg-surface/50'}`}>{option}</button>)}
        </div>
        {loading ? <p className="py-9 text-center text-sm text-muted">Looking through your catalog…</p> : (
          <div className="mt-5">
            {note && <p className="mb-3 text-xs leading-5 text-muted">{note}</p>}
            {results.length ? results.map((candidate) => (
              <button key={candidate.id} onClick={() => onInspect(candidate)} className="flex w-full items-center gap-3 border-t border-line py-3 text-left hover:bg-surface/40">
                {candidate.imageURL ? <img src={candidate.imageURL} alt="" className="h-14 w-14 object-cover" /> : <span className="h-14 w-14 bg-surface" />}
                <span className="min-w-0 flex-1">
                  <span className="block font-editorial text-xl leading-tight">{candidate.name}</span>
                  <span className="mt-1 block text-[9px] uppercase tracking-[0.1em] text-muted">{candidate.brand} · {candidate.price === null ? 'Price not listed' : new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' }).format(candidate.price)}</span>
                </span>
              </button>
            )) : <p className="border-t border-line py-5 text-sm text-muted">No {tier.toLowerCase()} matches in this local catalog yet. Add more items to broaden the edit.</p>}
          </div>
        )}
      </section>
    </div>
  )
}
