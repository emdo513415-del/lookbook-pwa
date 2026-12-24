import { useEffect, useState, type FormEvent } from 'react'
import { Bookmark, CircleSlash, ExternalLink, Heart, Sparkles, X } from 'lucide-react'
import { departments, ProductDepartment, type CatalogItem, type ItemInteractionStatus, type ItemOwnership } from '../types/catalog'
import { convertToUSD, formatCurrency, parseCurrencyAmount } from '../services/exchangeRateService'

interface QuickInspectModalProps {
  item: CatalogItem
  existingBrands: string[]
  sameBrandItems: CatalogItem[]
  onClose: () => void
  onSave: (item: CatalogItem) => Promise<void>
  onDelete: (itemId: string) => Promise<void>
  onInspect: (item: CatalogItem) => void
  onBrand: (brandName: string) => void
  onAlternatives: (item: CatalogItem) => void
}

function isHttpURL(value: string): URL | null {
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url : null
  } catch {
    return null
  }
}

function limitDescriptionInput(value: string): string {
  const words = value.trim().split(/\s+/)
  if (words.length <= 50) return value
  return `${words.slice(0, 50).join(' ')}${/\s$/.test(value) ? ' ' : ''}`
}

export function QuickInspectModal({ item, existingBrands, sameBrandItems, onClose, onSave, onDelete, onInspect, onBrand, onAlternatives }: QuickInspectModalProps) {
  const [name, setName] = useState(item.name)
  const [brand, setBrand] = useState(item.brand)
  const [department, setDepartment] = useState<ProductDepartment>(item.department)
  const [imageURL, setImageURL] = useState(item.imageURL)
  const [price, setPrice] = useState(item.price === null ? '' : String(item.price))
  const [listedPrice, setListedPrice] = useState(item.sourcePrice === undefined ? String(item.price ?? '') : String(item.sourcePrice))
  const [listedCurrency, setListedCurrency] = useState(item.sourceCurrency ?? 'USD')
  const [conversionRate, setConversionRate] = useState(item.exchangeRate)
  const [conversionDate, setConversionDate] = useState(item.exchangeRateDate ?? '')
  const [convertingPrice, setConvertingPrice] = useState(false)
  const [tags, setTags] = useState(item.tags.join(', '))
  const [description, setDescription] = useState(item.description ?? '')
  const [notes, setNotes] = useState(item.notesAndSpecs)
  const [url, setURL] = useState(item.url)
  const [addedDate, setAddedDate] = useState(item.addedDate.slice(0, 10))
  const [status, setStatus] = useState<ItemInteractionStatus>(item.status)
  const [ownership, setOwnership] = useState<ItemOwnership>(item.ownership ?? 'unowned')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setName(item.name)
    setBrand(item.brand)
    setDepartment(item.department)
    setImageURL(item.imageURL)
    setPrice(item.price === null ? '' : String(item.price))
    setListedPrice(item.sourcePrice === undefined ? String(item.price ?? '') : String(item.sourcePrice))
    setListedCurrency(item.sourceCurrency ?? 'USD')
    setConversionRate(item.exchangeRate)
    setConversionDate(item.exchangeRateDate ?? '')
    setTags(item.tags.join(', '))
    setDescription(item.description ?? '')
    setNotes(item.notesAndSpecs)
    setURL(item.url)
    setAddedDate(item.addedDate.slice(0, 10))
    setStatus(item.status)
    setOwnership(item.ownership ?? 'unowned')
    setError('')
  }, [item])

  useEffect(() => {
    const listed = parseCurrencyAmount(listedPrice, listedCurrency)
    if (!listed) {
      setPrice('')
      setConversionRate(undefined)
      setConversionDate('')
      setConvertingPrice(false)
      return
    }

    let active = true
    setConvertingPrice(true)
    setError('')
    const timeout = window.setTimeout(() => {
      void convertToUSD(listed.amount, listed.currency)
        .then((conversion) => {
          if (!active) return
          setPrice(String(conversion.amount))
          setConversionRate(listed.currency === 'USD' ? undefined : conversion.rate)
          setConversionDate(listed.currency === 'USD' ? '' : conversion.date)
        })
        .catch((caught: unknown) => {
          if (!active) return
          setPrice('')
          setError(caught instanceof Error ? caught.message : 'Could not convert this price to USD.')
        })
        .finally(() => {
          if (active) setConvertingPrice(false)
        })
    }, 350)

    return () => {
      active = false
      window.clearTimeout(timeout)
    }
  }, [listedCurrency, listedPrice])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    if (status === 'disliked') {
      setError('Disliked items are deleted instead of saved. Use “Dislike & delete” to remove this item.')
      return
    }
    const listed = parseCurrencyAmount(listedPrice, listedCurrency)
    const parsedImageURL = isHttpURL(imageURL.trim())
    const parsedURL = isHttpURL(url.trim())
    if (!name.trim() || !brand.trim() || !addedDate) {
      setError('Enter an item name, brand, and added date.')
      return
    }
    if (!listed) {
      setError('Enter a valid listed price. Add a currency code or symbol, or use the default USD.')
      return
    }
    if (!parsedImageURL || !parsedURL) {
      setError('Enter valid http or https links for the image and source page.')
      return
    }
    setSaving(true)
    try {
      const conversion = await convertToUSD(listed.amount, listed.currency)
      await onSave({
        ...item,
        name: name.trim(),
        brand: brand.trim(),
        department,
        imageURL: parsedImageURL.toString(),
        price: conversion.amount,
        ...(listed.currency !== 'USD' ? {
          sourcePrice: listed.amount,
          sourceCurrency: listed.currency,
          exchangeRate: conversion.rate,
          exchangeRateDate: conversion.date
        } : { sourcePrice: undefined, sourceCurrency: undefined, exchangeRate: undefined, exchangeRateDate: undefined }),
        tags: tags.split(',').map((tag) => tag.trim()).filter(Boolean),
        description: description.trim().split(/\s+/).slice(0, 50).join(' '),
        notesAndSpecs: notes.trim(),
        url: parsedURL.toString(),
        addedDate: `${addedDate}T00:00:00.000Z`,
        status,
        ownership
      })
      onClose()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save your changes.')
    } finally {
      setSaving(false)
    }
  }

  async function deleteItem(disliked = false) {
    const action = disliked ? 'Dislike and delete' : 'Delete'
    const confirmed = window.confirm(
      `${action} “${item.name}” from your lookbook? If synced, its Notion page will also be archived. This cannot be undone.`
    )
    if (!confirmed) return

    setSaving(true)
    setError('')
    try {
      await onDelete(item.id)
      onClose()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The item could not be deleted.')
    } finally {
      setSaving(false)
    }
  }

  const interactionActions: Array<{ status: ItemInteractionStatus; label: string; icon: typeof Heart }> = [
    { status: 'liked', label: 'Like', icon: Heart },
    { status: 'shortlisted', label: 'Save', icon: Bookmark }
  ]

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-ink/25 sm:items-center sm:p-5" role="dialog" aria-modal="true" aria-labelledby="inspect-title">
      <section className="max-h-[94vh] w-full max-w-4xl overflow-y-auto border border-line bg-paper p-5 safe-area-bottom sm:p-8">
        <div className="mb-6 flex items-start justify-between gap-5">
          <div>
            <button type="button" onClick={() => onBrand(brand)} className="mb-2 text-[9px] uppercase tracking-[0.17em] text-muted hover:text-ink">{brand}</button>
            <h2 id="inspect-title" className="font-editorial text-4xl leading-none sm:text-5xl">Item details</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close item details" className="rounded-full p-2 hover:bg-surface"><X size={19} /></button>
        </div>

        <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[0.8fr_1.2fr]">
          <div className="space-y-4">
            {imageURL
              ? <img src={imageURL} alt={name} className="aspect-square w-full bg-surface object-cover" />
              : <div className="flex aspect-square items-center justify-center bg-surface font-editorial text-2xl">Add an image URL</div>}
            <div>
              <label htmlFor="item-image-url" className="mb-2 block text-[9px] uppercase tracking-[0.14em] text-muted">Image URL · required</label>
              <input id="item-image-url" type="url" required value={imageURL} onChange={(event) => setImageURL(event.target.value)} className="w-full border border-line bg-paper px-3 py-3 text-sm" />
            </div>
            <div>
              <label htmlFor="item-source-url" className="mb-2 block text-[9px] uppercase tracking-[0.14em] text-muted">Source URL</label>
              <input id="item-source-url" type="url" required value={url} onChange={(event) => setURL(event.target.value)} className="w-full border border-line bg-paper px-3 py-3 text-sm" />
              {url && <a href={url} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-2 text-[9px] uppercase tracking-[0.14em] underline underline-offset-4">Visit source <ExternalLink size={13} /></a>}
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <label htmlFor="item-name" className="mb-2 block text-[9px] uppercase tracking-[0.14em] text-muted">Item name</label>
              <input id="item-name" required value={name} onChange={(event) => setName(event.target.value)} className="w-full border border-line bg-paper px-3 py-3 text-sm" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="item-brand" className="mb-2 block text-[9px] uppercase tracking-[0.14em] text-muted">Brand</label>
                <input id="item-brand" list="item-brand-options" required value={brand} onChange={(event) => setBrand(event.target.value)} placeholder="Choose an existing brand or enter a new one" autoComplete="off" className="w-full border border-line bg-paper px-3 py-3 text-sm" />
                <datalist id="item-brand-options">
                  {existingBrands.map((existingBrand) => <option key={existingBrand} value={existingBrand} />)}
                </datalist>
              </div>
              <div>
                <label htmlFor="item-department" className="mb-2 block text-[9px] uppercase tracking-[0.14em] text-muted">Department</label>
                <select id="item-department" value={department} onChange={(event) => setDepartment(event.target.value as ProductDepartment)} className="w-full border border-line bg-paper px-3 py-3 text-sm">
                  {departments.map((entry) => <option key={entry} value={entry}>{entry}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="item-added-date" className="mb-2 block text-[9px] uppercase tracking-[0.14em] text-muted">Added date</label>
              <input id="item-added-date" type="date" required value={addedDate} onChange={(event) => setAddedDate(event.target.value)} className="w-full border border-line bg-paper px-3 py-3 text-sm" />
            </div>
            <div>
              <label htmlFor="item-listed-price" className="mb-2 block text-[9px] uppercase tracking-[0.14em] text-muted">Listed price</label>
              <input id="item-listed-price" type="text" inputMode="decimal" required value={listedPrice} onChange={(event) => {
                setListedPrice(event.target.value)
                const parsed = parseCurrencyAmount(event.target.value, listedCurrency)
                if (parsed && parsed.currency !== listedCurrency) setListedCurrency(parsed.currency)
              }} placeholder="e.g. €89.00 or 89 EUR" className="w-full border border-line bg-paper px-3 py-3 text-sm" />
              <label htmlFor="item-listed-currency" className="sr-only">Currency code</label>
              <input id="item-listed-currency" maxLength={3} value={listedCurrency} onChange={(event) => setListedCurrency(event.target.value.toUpperCase())} placeholder="USD" aria-label="Price currency code" className="mt-2 w-24 border border-line bg-paper px-3 py-2 text-xs uppercase" />
              {convertingPrice && <p role="status" className="mt-2 text-[10px] text-muted">Converting to USD…</p>}
              {price && !convertingPrice && (
                <p className="mt-2 text-[10px] leading-5 text-muted">
                  Converted: {formatCurrency(Number(price), 'USD')}
                  {conversionRate !== undefined && conversionDate && ` · rate ${conversionRate.toFixed(4)} on ${conversionDate}`}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="item-tags" className="mb-2 block text-[9px] uppercase tracking-[0.14em] text-muted">Tags · comma separated</label>
              <input id="item-tags" value={tags} onChange={(event) => setTags(event.target.value)} className="w-full border border-line bg-paper px-3 py-3 text-sm" />
            </div>
            <div>
              <label htmlFor="item-description" className="mb-2 block text-[9px] uppercase tracking-[0.14em] text-muted">Description · 50 words max</label>
              <textarea id="item-description" rows={3} value={description} onChange={(event) => setDescription(limitDescriptionInput(event.target.value))} className="w-full border border-line bg-paper px-3 py-3 text-sm leading-6" />
              <p className="mt-1 text-right text-[9px] text-muted">{description.trim() ? description.trim().split(/\s+/).length : 0} / 50 words</p>
            </div>
            <div>
              <label htmlFor="item-notes" className="mb-2 block text-[9px] uppercase tracking-[0.14em] text-muted">Notes & specs</label>
              <textarea id="item-notes" value={notes} onChange={(event) => setNotes(event.target.value)} rows={3} className="w-full resize-y border border-line bg-paper p-3 text-sm leading-6" />
            </div>
            <div>
              <label htmlFor="item-ownership" className="mb-2 block text-[9px] uppercase tracking-[0.14em] text-muted">Collection</label>
              <select id="item-ownership" value={ownership} onChange={(event) => setOwnership(event.target.value as ItemOwnership)} className="w-full border border-line bg-paper px-3 py-3 text-sm">
                <option value="unowned">Unowned · editorial consideration</option>
                <option value="owned">Owned · my collection</option>
              </select>
            </div>
            <div>
              <p className="mb-2 text-[9px] uppercase tracking-[0.14em] text-muted">Your response</p>
              <div className="flex flex-wrap gap-2">
                {interactionActions.map(({ status: actionStatus, label, icon: Icon }) => (
                  <button
                    key={actionStatus}
                    type="button"
                    aria-pressed={status === actionStatus}
                    onClick={() => setStatus((current) => current === actionStatus ? 'neutral' : actionStatus)}
                    className={`inline-flex items-center gap-2 border border-line px-3 py-2 text-[9px] uppercase tracking-[0.12em] hover:bg-surface ${status === actionStatus ? 'bg-surface' : ''}`}
                  >
                    <Icon size={14} /> {status === actionStatus ? `${label}d` : label}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void deleteItem(true)}
                  className="inline-flex items-center gap-2 border border-line px-3 py-2 text-[9px] uppercase tracking-[0.12em] text-muted hover:bg-surface disabled:opacity-50"
                >
                  <CircleSlash size={14} /> Dislike & delete
                </button>
              </div>
            </div>
            <button type="button" onClick={() => onAlternatives(item)} className="inline-flex items-center gap-2 border border-line px-3 py-2 text-[9px] uppercase tracking-[0.12em] hover:bg-surface">
              <Sparkles size={14} /> Find alternatives
            </button>
            {error && <p role="alert" className="text-sm">{error}</p>}
            <div className="flex flex-col-reverse gap-3 sm:flex-row">
              <button type="button" disabled={saving} onClick={() => void deleteItem()} className="border border-line px-4 py-3 text-[9px] uppercase tracking-[0.16em] text-muted hover:bg-surface disabled:opacity-50">Delete item</button>
              <button disabled={saving} className="flex-1 bg-ink px-4 py-3 text-[9px] uppercase tracking-[0.16em] text-paper disabled:opacity-50">{saving ? 'Saving…' : 'Save item changes'}</button>
            </div>
          </div>
        </form>

        {sameBrandItems.length > 0 && (
          <div className="mt-7 border-t border-line pt-5">
            <h3 className="font-editorial text-2xl">More from {brand}</h3>
            <div className="mt-3 flex flex-wrap gap-2">
              {sameBrandItems.map((candidate) => (
                <button type="button" key={candidate.id} onClick={() => onInspect(candidate)} className="border border-line px-3 py-2 text-xs hover:bg-surface">{candidate.name}</button>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
