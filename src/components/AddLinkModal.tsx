import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { X } from 'lucide-react'
import { summarizeArticle, summarizeProductPage } from '../services/aiService'
import { convertToUSD, formatCurrency } from '../services/exchangeRateService'
import { fetchProductMetadata } from '../services/productMetadataService'
import { createUUID } from '../utils/createUUID'
import { departments, ProductDepartment, type AppSettings, type CatalogItem, type EditorialArticle } from '../types/catalog'

type LinkKind = 'product' | 'article'

interface AddLinkModalProps {
  settings: AppSettings
  initialUrl?: string
  initialTitle?: string
  initialText?: string
  existingArticle?: EditorialArticle
  onClose: () => void
  onSaveItem: (item: CatalogItem) => Promise<void>
  onSaveArticle: (article: EditorialArticle) => Promise<void>
}

function isHttpUrl(value: string): URL | null {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url : null
  } catch {
    return null
  }
}

export function AddLinkModal({
  settings, initialUrl = '', initialTitle = '', initialText = '', existingArticle,
  onClose, onSaveItem, onSaveArticle
}: AddLinkModalProps) {
  const isEditing = Boolean(existingArticle)
  const [kind, setKind] = useState<LinkKind>(existingArticle ? 'article' : 'product')
  const [url, setUrl] = useState(existingArticle?.sourceURL ?? initialUrl)
  const [title, setTitle] = useState(existingArticle?.title ?? initialTitle)
  const [brand, setBrand] = useState('')
  const [department, setDepartment] = useState(existingArticle?.department ?? ProductDepartment.Wardrobe)
  const [imageURL, setImageURL] = useState('')
  const [price, setPrice] = useState('')
  const [sourcePrice, setSourcePrice] = useState('')
  const [sourceCurrency, setSourceCurrency] = useState('')
  const [exchangeRate, setExchangeRate] = useState<number>()
  const [exchangeRateDate, setExchangeRateDate] = useState('')
  const [tags, setTags] = useState('')
  const [description, setDescription] = useState('')
  const [notes, setNotes] = useState(initialText)
  const [author, setAuthor] = useState(existingArticle?.author ?? '')
  const [body, setBody] = useState(existingArticle?.body ?? '')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [autofilling, setAutofilling] = useState(false)
  const metadataRequestId = useRef(0)
  const enteredProductFields = useRef({ price, imageURL })

  useEffect(() => {
    enteredProductFields.current = { price, imageURL }
  }, [imageURL, price])

  const autofillProduct = useCallback(async () => {
    const requestId = ++metadataRequestId.current
    setError('')
    setNotice('')
    const parsedUrl = isHttpUrl(url.trim())
    if (!parsedUrl) {
      setError('Enter a valid http or https URL before autofilling.')
      return
    }

    setAutofilling(true)
    setSourcePrice('')
    setSourceCurrency('')
    setExchangeRate(undefined)
    setExchangeRateDate('')
    try {
      const metadata = await fetchProductMetadata(parsedUrl.toString())
      if (requestId !== metadataRequestId.current) return
      if (metadata.title) {
        const extractedTitle = metadata.title
        setTitle((current) => !current || current === initialTitle ? extractedTitle : current)
      }
      if (metadata.brand) setBrand((current) => current || metadata.brand!)
      if (metadata.imageURL) setImageURL((current) => current || metadata.imageURL!)
      if (metadata.tags?.length) setTags((current) => current || metadata.tags!.join(', '))

      const sourceCurrency = metadata.priceCurrency?.trim().toUpperCase() ?? ''
      let usdPrice: number | undefined
      let conversionMessage = ''
      if (metadata.price !== undefined && sourceCurrency === 'USD') {
        usdPrice = metadata.price
      } else if (metadata.price !== undefined && /^[A-Z]{3}$/.test(sourceCurrency)) {
        setSourcePrice(String(metadata.price))
        setSourceCurrency(sourceCurrency)
        try {
          const conversion = await convertToUSD(metadata.price, sourceCurrency)
          if (requestId !== metadataRequestId.current) return
          usdPrice = conversion.amount
          setExchangeRate(conversion.rate)
          setExchangeRateDate(conversion.date)
          conversionMessage = `${formatCurrency(metadata.price, sourceCurrency)} converts to ${formatCurrency(conversion.amount, 'USD')} at the ${conversion.date} rate.`
        } catch (caught) {
          if (requestId !== metadataRequestId.current) return
          const reason = caught instanceof Error ? caught.message : 'Exchange-rate lookup failed.'
          conversionMessage = `${formatCurrency(metadata.price, sourceCurrency)} is listed, but USD conversion is unavailable (${reason}). Enter the USD price manually.`
        }
      }
      if (usdPrice !== undefined) setPrice((current) => current || String(usdPrice))

      const summary = metadata.pageText || metadata.description
        ? await summarizeProductPage(settings, metadata)
        : undefined
      if (requestId !== metadataRequestId.current) return
      const generatedDescription = summary?.value
      if (generatedDescription) setDescription((current) => current || generatedDescription)

      const found = [
        metadata.title && 'name',
        metadata.brand && 'brand',
        metadata.imageURL && 'image',
        usdPrice !== undefined && 'USD price',
        metadata.tags?.length && 'tags',
        summary?.value && 'short description'
      ].filter(Boolean)
      const hasImage = Boolean(enteredProductFields.current.imageURL || metadata.imageURL)
      const hasPrice = Boolean(enteredProductFields.current.price || usdPrice !== undefined)
      const missing = [
        !hasImage && 'Add the image URL manually.',
        !hasPrice && 'Enter the price in USD manually.'
      ].filter(Boolean)
      setNotice([
        found.length ? `Found ${found.join(', ')}.` : 'No product metadata was found.',
        conversionMessage,
        summary?.source === 'model' ? 'Short description generated by AI.' : summary ? 'Short description generated from available page text.' : 'No page description was available.',
        summary?.note ? `AI service note: ${summary.note}` : '',
        ...missing,
        'Review all details before saving.'
      ].filter(Boolean).join(' '))
    } catch (caught) {
      if (requestId !== metadataRequestId.current) return
      const message = caught instanceof Error ? caught.message : 'Could not read product details from this link.'
      setError(`${message} Enter the image URL and price in USD manually if they are missing.`)
    } finally {
      if (requestId === metadataRequestId.current) setAutofilling(false)
    }
  }, [initialTitle, settings, url])

  useEffect(() => {
    if (kind !== 'product' || !isHttpUrl(url.trim())) return
    const timeout = window.setTimeout(() => void autofillProduct(), 650)
    return () => {
      window.clearTimeout(timeout)
      metadataRequestId.current += 1
    }
  }, [autofillProduct, kind, url])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setNotice('')
    const parsedUrl = isHttpUrl(url.trim())
    if (!parsedUrl) {
      setError('Enter a valid http or https URL.')
      return
    }
    if (!title.trim()) {
      setError('Add a title so this link is easy to find in your catalog.')
      return
    }

    setBusy(true)
    try {
      const addedDate = new Date().toISOString()
      if (kind === 'product') {
        const parsedPrice = Number(price)
        const parsedImageURL = isHttpUrl(imageURL.trim())
        if (!price.trim() || !Number.isFinite(parsedPrice) || parsedPrice < 0) {
          setError('Enter the product price in USD before saving.')
          return
        }
        if (!parsedImageURL) {
          setError('Enter a valid direct image URL before saving.')
          return
        }
        await onSaveItem({
          id: createUUID(),
          name: title.trim(),
          brand: brand.trim() || parsedUrl.hostname.replace(/^www\./, ''),
          department,
          imageURL: parsedImageURL.toString(),
          price: parsedPrice,
          ...(description.trim() ? { description: description.trim().split(/\s+/).slice(0, 50).join(' ') } : {}),
          ...(sourcePrice.trim() && sourceCurrency ? {
            sourcePrice: Number(sourcePrice),
            sourceCurrency,
            exchangeRate,
            exchangeRateDate: exchangeRateDate || undefined
          } : {}),
          tags: tags.split(',').map((tag) => tag.trim()).filter(Boolean),
          status: 'neutral',
          addedDate,
          notesAndSpecs: notes.trim(),
          url: parsedUrl.toString()
        })
      } else {
        if (!body.trim()) {
          setError('Paste the article text to create a grounded summary.')
          return
        }
        const draft = { title: title.trim(), body: body.trim() }
        const summary = await summarizeArticle(settings, draft)
        const article: EditorialArticle = {
          id: existingArticle?.id ?? createUUID(),
          title: title.trim(),
          department,
          author: author.trim(),
          sourceURL: parsedUrl.toString(),
          body: body.trim(),
          keySummary: summary.value,
          addedDate: existingArticle?.addedDate ?? addedDate
        }
        await onSaveArticle(article)
        if (summary.note) {
          setNotice(`Article saved with a local summary. ${summary.note}`)
          return
        }
      }
      onClose()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not add this link to your catalog.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-ink/25 sm:items-center sm:p-5" role="dialog" aria-modal="true" aria-labelledby="add-link-title">
      <section className="max-h-[94vh] w-full max-w-2xl overflow-y-auto border border-line bg-paper p-5 safe-area-bottom sm:p-8">
        <div className="flex items-start justify-between">
          <div>
            <p className="mb-1 text-[9px] uppercase tracking-[0.17em] text-muted">{isEditing ? 'Your local catalog' : 'Share to your local catalog'}</p>
            <h2 id="add-link-title" className="font-editorial text-4xl">{isEditing ? `Edit ${kind === 'product' ? 'product' : 'article'}.` : 'Keep a good find.'}</h2>
          </div>
          <button onClick={onClose} aria-label="Close add link" className="rounded-full p-2 hover:bg-surface"><X size={19} /></button>
        </div>
        {!isEditing && (
          <div className="mt-5 grid grid-cols-2 border-b border-line">
            {(['product', 'article'] as const).map((option) => <button key={option} onClick={() => setKind(option)} className={`border-b-2 py-3 text-[9px] uppercase tracking-[0.15em] ${kind === option ? 'border-ink' : 'border-transparent text-muted'}`}>{option === 'product' ? 'Product' : 'Editorial article'}</button>)}
          </div>
        )}
        <p className="mt-4 text-[10px] leading-5 text-muted">{kind === 'product'
          ? 'Product details are looked up automatically when a valid link is entered. Confirm the price in USD and image URL; enter either manually if the source does not provide it.'
          : 'Share an article link or paste it here. Add the article text so its summary stays grounded in the content you provide.'}</p>
        <form onSubmit={submit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="source-url" className="mb-2 block text-[9px] uppercase tracking-[0.13em] text-muted">Source URL</label>
            <input id="source-url" type="url" required value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://…" className="w-full border border-line bg-paper px-3 py-3 text-sm" />
            {kind === 'product' && <button type="button" disabled={autofilling} onClick={() => void autofillProduct()} className="mt-2 border border-line px-3 py-2 text-[9px] uppercase tracking-[0.12em] disabled:opacity-50">{autofilling ? 'Reading public metadata…' : 'Try metadata lookup again'}</button>}
          </div>
          <div>
            <label htmlFor="link-title" className="mb-2 block text-[9px] uppercase tracking-[0.13em] text-muted">{kind === 'product' ? 'Item name' : 'Article title'}</label>
            <input id="link-title" required value={title} onChange={(event) => setTitle(event.target.value)} placeholder="A name to remember" className="w-full border border-line bg-paper px-3 py-3 text-sm" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="link-department" className="mb-2 block text-[9px] uppercase tracking-[0.13em] text-muted">Department</label>
              <select id="link-department" value={department} onChange={(event) => setDepartment(event.target.value as ProductDepartment)} className="w-full border border-line bg-paper px-3 py-3 text-sm">
                {departments.map((entry) => <option key={entry} value={entry}>{entry}</option>)}
              </select>
            </div>
            {kind === 'product' ? (
              <div>
                <label htmlFor="product-brand" className="mb-2 block text-[9px] uppercase tracking-[0.13em] text-muted">Brand</label>
                <input id="product-brand" value={brand} onChange={(event) => setBrand(event.target.value)} placeholder="Auto-filled from URL if blank" className="w-full border border-line bg-paper px-3 py-3 text-sm" />
              </div>
            ) : (
              <div>
                <label htmlFor="article-author" className="mb-2 block text-[9px] uppercase tracking-[0.13em] text-muted">Author</label>
                <input id="article-author" value={author} onChange={(event) => setAuthor(event.target.value)} placeholder="Optional" className="w-full border border-line bg-paper px-3 py-3 text-sm" />
              </div>
            )}
          </div>
          {kind === 'product' ? (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="product-image" className="mb-2 block text-[9px] uppercase tracking-[0.13em] text-muted">Image URL · required</label>
                  <input id="product-image" type="url" required value={imageURL} onChange={(event) => setImageURL(event.target.value)} placeholder="Paste the direct image URL if not found" className="w-full border border-line bg-paper px-3 py-3 text-sm" />
                </div>
                <div>
                  <label htmlFor="product-price" className="mb-2 block text-[9px] uppercase tracking-[0.13em] text-muted">Price in USD · required</label>
                  <input id="product-price" type="number" required min="0" step="0.01" value={price} onChange={(event) => setPrice(event.target.value)} placeholder="Enter USD price if not found" className="w-full border border-line bg-paper px-3 py-3 text-sm" />
                  {sourcePrice && sourceCurrency && (
                    <p className="mt-2 text-[10px] leading-5 text-muted">
                      Listed: {formatCurrency(Number(sourcePrice), sourceCurrency)}
                      {exchangeRate !== undefined && price
                        ? ` · ${formatCurrency(Number(price), 'USD')} at ${exchangeRate.toFixed(4)} USD/${sourceCurrency} (${exchangeRateDate})`
                        : ' · Enter the USD conversion manually'}
                    </p>
                  )}
                </div>
              </div>
              <div>
                <label htmlFor="product-description" className="mb-2 block text-[9px] uppercase tracking-[0.13em] text-muted">AI product description · 50 words max</label>
                <textarea id="product-description" rows={3} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Generated from the product page when available" className="w-full border border-line bg-paper px-3 py-3 text-sm leading-6" />
                <p className="mt-1 text-right text-[9px] text-muted">{description.trim() ? description.trim().split(/\s+/).length : 0} / 50 words</p>
              </div>
              <div>
                <label htmlFor="product-tags" className="mb-2 block text-[9px] uppercase tracking-[0.13em] text-muted">Tags, comma separated</label>
                <input id="product-tags" value={tags} onChange={(event) => setTags(event.target.value)} placeholder="linen, everyday, made well" className="w-full border border-line bg-paper px-3 py-3 text-sm" />
              </div>
              <div>
                <label htmlFor="product-notes" className="mb-2 block text-[9px] uppercase tracking-[0.13em] text-muted">Notes & specs</label>
                <textarea id="product-notes" rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Color, size, purchase reminders, specs…" className="w-full border border-line bg-paper px-3 py-3 text-sm leading-6" />
              </div>
            </>
          ) : (
            <div>
              <label htmlFor="article-body" className="mb-2 block text-[9px] uppercase tracking-[0.13em] text-muted">Article copy to summarize</label>
              <textarea id="article-body" required rows={7} value={body} onChange={(event) => setBody(event.target.value)} placeholder="Paste text you have permission to use…" className="w-full border border-line bg-paper px-3 py-3 text-sm leading-6" />
            </div>
          )}
          {error && <p role="alert" className="text-xs leading-5">{error}</p>}
          {notice && <p role="status" className="text-xs leading-5 text-muted">{notice}</p>}
          <button disabled={busy} className="w-full bg-ink px-4 py-3 text-[9px] uppercase tracking-[0.16em] text-paper disabled:opacity-50">{busy ? 'Saving…' : isEditing ? 'Save changes' : kind === 'product' ? 'Add item to this issue' : 'Summarize & add article'}</button>
        </form>
      </section>
    </div>
  )
}
