import { useState, type FormEvent } from 'react'
import { Pencil, Trash2, X } from 'lucide-react'
import type { BrandMeta, CatalogItem } from '../types/catalog'

interface BrandManagementModalProps {
  brands: BrandMeta[]
  items: CatalogItem[]
  onClose: () => void
  onCreate: (brandName: string) => Promise<void>
  onRename: (currentName: string, nextName: string) => Promise<void>
  onDelete: (brandName: string) => Promise<void>
}

export function BrandManagementModal({ brands, items, onClose, onCreate, onRename, onDelete }: BrandManagementModalProps) {
  const [newBrandName, setNewBrandName] = useState('')
  const [editingBrand, setEditingBrand] = useState<string | null>(null)
  const [nameDraft, setNameDraft] = useState('')
  const [busyBrand, setBusyBrand] = useState<string | null>(null)
  const [error, setError] = useState('')

  async function submitCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setBusyBrand('__new__')
    try {
      await onCreate(newBrandName)
      setNewBrandName('')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The brand could not be added.')
    } finally {
      setBusyBrand(null)
    }
  }

  async function submitRename(event: FormEvent<HTMLFormElement>, currentName: string) {
    event.preventDefault()
    setError('')
    setBusyBrand(currentName)
    try {
      await onRename(currentName, nameDraft)
      setEditingBrand(null)
      setNameDraft('')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The brand could not be renamed.')
    } finally {
      setBusyBrand(null)
    }
  }

  async function confirmDelete(brandName: string) {
    const products = items.filter((item) => item.brand === brandName)
    const productList = products.length
      ? `${products.slice(0, 8).map((item) => `• ${item.name}`).join('\n')}${products.length > 8 ? `\n• and ${products.length - 8} more` : ''}`
      : 'No products are currently assigned to this brand.'
    const confirmed = window.confirm(
      `Delete “${brandName}” and all ${products.length} associated ${products.length === 1 ? 'product' : 'products'}?\n\n${productList}\n\nSynced Notion pages will be archived. This cannot be undone.`
    )
    if (!confirmed) return

    setError('')
    setBusyBrand(brandName)
    try {
      await onDelete(brandName)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The brand could not be deleted.')
    } finally {
      setBusyBrand(null)
    }
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-ink/25 sm:items-center sm:p-5" role="dialog" aria-modal="true" aria-labelledby="brand-management-title">
      <section className="max-h-[92vh] w-full max-w-2xl overflow-y-auto border border-line bg-paper p-5 safe-area-bottom sm:p-8">
        <div className="mb-6 flex items-start justify-between gap-5">
          <div>
            <p className="mb-2 text-[9px] uppercase tracking-[0.17em] text-muted">Brand index</p>
            <h2 id="brand-management-title" className="font-editorial text-4xl">Manage brands</h2>
            <p className="mt-2 text-xs leading-5 text-muted">Renaming updates associated products. Deleting a brand also deletes its products and archives linked Notion pages.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close brand manager" className="rounded-full p-2 hover:bg-surface"><X size={19} /></button>
        </div>

        {error && <p role="alert" className="mb-4 border border-line bg-surface px-4 py-3 text-sm">{error}</p>}

        <form onSubmit={(event) => void submitCreate(event)} className="mb-5 flex gap-2">
          <input
            required
            value={newBrandName}
            disabled={Boolean(busyBrand)}
            onChange={(event) => setNewBrandName(event.target.value)}
            aria-label="New brand name"
            placeholder="Add a brand"
            className="min-w-0 flex-1 border border-line bg-paper px-3 py-2 text-sm"
          />
          <button type="submit" disabled={Boolean(busyBrand)} className="bg-ink px-4 py-2 text-[9px] uppercase tracking-[0.12em] text-paper disabled:opacity-50">
            {busyBrand === '__new__' ? 'Adding…' : 'Add brand'}
          </button>
        </form>

        {brands.length ? (
          <ul className="divide-y divide-line border-y border-line">
            {brands.map((brand) => {
              const productCount = items.filter((item) => item.brand === brand.brandName).length
              const isEditing = editingBrand === brand.brandName
              const isBusy = busyBrand === brand.brandName
              return (
                <li key={brand.brandName} className="py-4">
                  {isEditing ? (
                    <form onSubmit={(event) => void submitRename(event, brand.brandName)} className="flex flex-wrap gap-2">
                      <input
                        autoFocus
                        required
                        value={nameDraft}
                        onChange={(event) => setNameDraft(event.target.value)}
                        aria-label={`New name for ${brand.brandName}`}
                        className="min-w-0 flex-1 border border-line bg-paper px-3 py-2 text-sm"
                      />
                      <button type="submit" disabled={isBusy} className="bg-ink px-3 py-2 text-[9px] uppercase tracking-[0.12em] text-paper disabled:opacity-50">{isBusy ? 'Saving…' : 'Save name'}</button>
                      <button type="button" onClick={() => { setEditingBrand(null); setNameDraft('') }} className="border border-line px-3 py-2 text-[9px] uppercase tracking-[0.12em]">Cancel</button>
                    </form>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="font-editorial text-2xl">{brand.brandName}</h3>
                        <p className="mt-1 text-[9px] uppercase tracking-[0.12em] text-muted">{productCount} {productCount === 1 ? 'product' : 'products'}</p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={Boolean(busyBrand)}
                          onClick={() => { setEditingBrand(brand.brandName); setNameDraft(brand.brandName); setError('') }}
                          className="inline-flex items-center gap-2 border border-line px-3 py-2 text-[9px] uppercase tracking-[0.12em] hover:bg-surface disabled:opacity-50"
                        >
                          <Pencil size={13} /> Rename
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(busyBrand)}
                          onClick={() => void confirmDelete(brand.brandName)}
                          className="inline-flex items-center gap-2 border border-line px-3 py-2 text-[9px] uppercase tracking-[0.12em] text-muted hover:bg-surface disabled:opacity-50"
                        >
                          <Trash2 size={13} /> Delete
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="border border-dashed border-line px-5 py-8 text-center text-sm text-muted">Brands will appear here after you add catalog products.</p>
        )}
      </section>
    </div>
  )
}
