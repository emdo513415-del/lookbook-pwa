import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { X } from 'lucide-react'
import { summarizeArticle, summarizeProductPage } from '../services/aiService'
import { convertToUSD, formatCurrency, parseCurrencyAmount } from '../services/exchangeRateService'
import { fetchProductMetadata } from '../services/productMetadataService'
import { findExistingBrand, suggestBrandFromDomain } from '../services/brandMatchingService'
import { suggestDepartmentFromMetadata } from '../services/departmentSuggestionService'
import { canonicalizeTags, suggestExistingTags } from '../services/tagSuggestionService'
import { TagPicker } from './TagPicker'
import { createUUID } from '../utils/createUUID'
import { ProductDepartment, type AppSettings, type CatalogItem, type EditorialArticle } from '../types/catalog'

type LinkKind = 'product' | 'article'

interface AddLinkModalProps {
  settings: AppSettings
  existingBrands: string[]
  existingTags: string[]
  availableDepartments: string[]
  initialDepartment?: string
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
  settings, existingBrands, existingTags, availableDepartments, initialDepartment, initialUrl = '', initialTitle = '', initialText = '', existingArticle,
  onClose, onSaveItem, onSaveArticle
}: AddLinkModalProps) {
  const isEditing = Boolean(existingArticle)
  const kind: LinkKind = existingArticle ? 'article' : 'product'
  const [url, setUrl] = useState(existingArticle?.sourceURL ?? initialUrl)
  const [title, setTitle] = useState(existingArticle?.title ?? initialTitle)
  const [brand, setBrand] = useState('')
  const [department, setDepartment] = useState(existingArticle?.department ?? initialDepartment ?? availableDepartments[0] ?? ProductDepartment.Wardrobe)
  const [departmentSuggestion, setDepartmentSuggestion] = useState('')
  const [imageURL, setImageURL] = useState('')
  const [price, setPrice] = useState('')
  const [listedPrice, setListedPrice] = useState('')
  const [listedCurrency, setListedCurrency] = useState('USD')
  const [sourcePrice, setSourcePrice] = useState('')
  const [sourceCurrency, setSourceCurrency] = useState('')
  const [exchangeRate, setExchangeRate] = useState<number>()
  const [exchangeRateDate, setExchangeRateDate] = useState('')
  const [tags, setTags] = useState<string[]>([])
  const [tagSuggestions, setTagSuggestions] = useState<string[]>([])
  const [description, setDescription] = useState('')
  const [notes, setNotes] = useState(initialText)
  const [author, setAuthor] = useState(existingArticle?.author ?? '')
  const [body, setBody] = useState(existingArticle?.body ?? '')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [autofilling, setAutofilling] = useState(false)
  const [convertingPrice, setConvertingPrice] = useState(false)
  const [priceError, setPriceError] = useState('')
  const metadataRequestId = useRef(0)
  const brandWasEdited = useRef(false)
  const departmentWasEdited = useRef(false)
  const enteredProductFields = useRef({ price: listedPrice, imageURL })

  useEffect(() => {
    enteredProductFields.current = { price: listedPrice, imageURL }
  }, [imageURL, listedPrice])

  useEffect(() => {
    if (kind !== 'product' || brandWasEdited.current) return
    const suggestion = suggestBrandFromDomain(url, existingBrands)
    if (suggestion) setBrand(suggestion)
  }, [existingBrands, kind, url])

  useEffect(() => {
    const parsed = parseCurrencyAmount(listedPrice, listedCurrency)
    if (!parsed) {
      setPrice('')
      setSourcePrice('')
      setSourceCurrency('')
      setExchangeRate(undefined)
      setExchangeRateDate('')
      setPriceError('')
      setConvertingPrice(false)
      return
    }

    let active = true
    setConvertingPrice(true)
    setPriceError('')
    const timeout = window.setTimeout(() => {
      void convertToUSD(parsed.amount, parsed.currency)
        .then((conversion) => {
          if (!active) return
          setPrice(String(conversion.amount))
          setSourcePrice(parsed.currency === 'USD' ? '' : String(parsed.amount))
          setSourceCurrency(parsed.currency === 'USD' ? '' : parsed.currency)
          setExchangeRate(parsed.currency === 'USD' ? undefined : conversion.rate)
          setExchangeRateDate(parsed.currency === 'USD' ? '' : conversion.date)
        })
        .catch((caught: unknown) => {
          if (!active) return
          setPrice('')
          setPriceError(caught instanceof Error ? caught.message : 'Could not convert this price to USD.')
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

  const autofillProduct = useCallback(async () => {
    const requestId = ++metadataRequestId.current
    setError('')
    setNotice('')
    setTagSuggestions([])
    const parsedUrl = isHttpUrl(url.trim())
    if (!parsedUrl) {
      setError('Enter a valid http or https URL before autofilling.')
      return
    }

    setAutofilling(true)
    try {
      const metadata = await fetchProductMetadata(parsedUrl.toString())
      if (requestId !== metadataRequestId.current) return
      if (metadata.title) {
        const extractedTitle = metadata.title
        setTitle((current) => !current || current === initialTitle ? extractedTitle : current)
      }
      if (metadata.brand && !brandWasEdited.current) {
        setBrand((current) => current || findExistingBrand(metadata.brand!, existingBrands) || metadata.brand!)
      }
      if (metadata.imageURL) setImageURL((current) => current || metadata.imageURL!)
      if (metadata.tags?.length) {
        setTags((current) => current.length ? current : canonicalizeTags(metadata.tags!, existingTags))
      }
      setTagSuggestions(suggestExistingTags(metadata, existingTags))
      const suggestedDepartment = suggestDepartmentFromMetadata(metadata, availableDepartments)
      setDepartmentSuggestion(suggestedDepartment ?? '')
      if (suggestedDepartment && !departmentWasEdited.current) setDepartment(suggestedDepartment)

      if (metadata.price !== undefined) {
        const currency = metadata.priceCurrency?.trim().toUpperCase() || 'USD'
        setListedCurrency(currency)
        setListedPrice(String(metadata.price))
      }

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
        metadata.price !== undefined && 'listed price',
        metadata.tags?.length && 'tags',
        suggestedDepartment && 'department',
        summary?.value && 'short description'
      ].filter(Boolean)
      const hasImage = Boolean(enteredProductFields.current.imageURL || metadata.imageURL)
      const hasPrice = Boolean(enteredProductFields.current.price || metadata.price !== undefined)
      const missing = [
        !hasImage && 'Add the image URL manually.',
        !hasPrice && 'Enter the listed price and currency manually.'
      ].filter(Boolean)
      setNotice([
        found.length ? `Found ${found.join(', ')}.` : 'No product metadata was found.',
        metadata.price !== undefined ? `Listed price detected in ${metadata.priceCurrency?.toUpperCase() || 'USD'}; converting to USD.` : '',
        summary?.source === 'model' ? 'Short description generated by AI.' : summary ? 'Short description generated from available page text.' : 'No page description was available.',
        summary?.note ? `AI service note: ${summary.note}` : '',
        ...missing,
        'Review all details before saving.'
      ].filter(Boolean).join(' '))
    } catch (caught) {
      if (requestId !== metadataRequestId.current) return
      const message = caught instanceof Error ? caught.message : 'Could not read product details from this link.'
      setError(`${message} Enter the image URL and listed price with its currency manually if they are missing.`)
    } finally {
      if (requestId === metadataRequestId.current) setAutofilling(false)
    }
  }, [availableDepartments, existingBrands, existingTags, initialTitle, settings, url])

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
        const listed = parseCurrencyAmount(listedPrice, listedCurrency)
        const parsedImageURL = isHttpUrl(imageURL.trim())
        if (!listed) {
          setError('Enter a valid listed price. Add a currency code or symbol, or use the default USD.')
          return
        }
        if (convertingPrice) {
          setError('Wait for the price conversion to finish.')
          return
        }
        if (priceError) {
          setError(`Could not convert this price to USD: ${priceError}`)
          return
        }
        if (!parsedImageURL) {
          setError('Enter a valid direct image URL before saving.')
          return
        }
        const conversion = await convertToUSD(listed.amount, listed.currency)
        await onSaveItem({
          id: createUUID(),
          name: title.trim(),
          brand: brand.trim() || parsedUrl.hostname.replace(/^www\./, ''),
          department,
          imageURL: parsedImageURL.toString(),
          price: conversion.amount,
          ...(description.trim() ? { description: description.trim().split(/\s+/).slice(0, 50).join(' ') } : {}),
          ...(listed.currency !== 'USD' ? {
            sourcePrice: listed.amount,
            sourceCurrency: listed.currency,
            exchangeRate: conversion.rate,
            exchangeRateDate: conversion.date
          } : {}),
          tags,
          status: 'neutral',
          ownership: 'unowned',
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
        <p className="mt-4 text-[10px] leading-5 text-muted">{kind === 'product'
          ? 'Product details are looked up automatically when a valid link is entered. Prices are converted to USD; enter a currency symbol or code for manual prices (USD by default).'
          : 'Edit this previously saved article. New related coverage is discovered automatically from the products shown on each page.'}</p>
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
              <select id="link-department" value={department} onChange={(event) => {
                departmentWasEdited.current = true
                setDepartment(event.target.value as ProductDepartment)
                setDepartmentSuggestion('')
              }} className="w-full border border-line bg-paper px-3 py-3 text-sm">
                {availableDepartments.map((entry) => <option key={entry} value={entry}>{entry}</option>)}
              </select>
              {departmentSuggestion && <p className="mt-1 text-[9px] leading-4 text-muted">Suggested from product metadata: {departmentSuggestion}</p>}
            </div>
            {kind === 'product' ? (
              <div>
                <label htmlFor="product-brand" className="mb-2 block text-[9px] uppercase tracking-[0.13em] text-muted">Brand</label>
                <input
                  id="product-brand"
                  list="product-brand-options"
                  value={brand}
                  onChange={(event) => {
                    brandWasEdited.current = true
                    setBrand(event.target.value)
                  }}
                  placeholder="Choose an existing brand or enter a new one"
                  autoComplete="off"
                  className="w-full border border-line bg-paper px-3 py-3 text-sm"
                />
                <datalist id="product-brand-options">
                  {existingBrands.map((existingBrand) => <option key={existingBrand} value={existingBrand} />)}
                </datalist>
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
                  <label htmlFor="product-price" className="mb-2 block text-[9px] uppercase tracking-[0.13em] text-muted">Listed price · required</label>
                  <input id="product-price" type="text" inputMode="decimal" required value={listedPrice} onChange={(event) => {
                    setListedPrice(event.target.value)
                    const parsed = parseCurrencyAmount(event.target.value, listedCurrency)
                    if (parsed && parsed.currency !== listedCurrency) setListedCurrency(parsed.currency)
                  }} placeholder="e.g. $24.00 or 24 EUR" className="w-full border border-line bg-paper px-3 py-3 text-sm" />
                  <label htmlFor="product-currency" className="sr-only">Currency code</label>
                  <input id="product-currency" type="text" maxLength={3} value={listedCurrency} onChange={(event) => setListedCurrency(event.target.value.toUpperCase())} aria-label="Price currency code" placeholder="USD" className="mt-2 w-24 border border-line bg-paper px-3 py-2 text-xs uppercase" />
                  {convertingPrice && <p role="status" className="mt-2 text-[10px] text-muted">Converting to USD…</p>}
                  {priceError && <p role="alert" className="mt-2 text-[10px] text-muted">{priceError}</p>}
                  {sourcePrice && sourceCurrency && (
                    <p className="mt-2 text-[10px] leading-5 text-muted">
                      Listed: {formatCurrency(Number(sourcePrice), sourceCurrency)}
                      {exchangeRate !== undefined && price
                        ? ` · ${formatCurrency(Number(price), 'USD')} at ${exchangeRate.toFixed(4)} USD/${sourceCurrency} (${exchangeRateDate})`
                        : ''}
                    </p>
                  )}
                  {listedPrice && listedCurrency === 'USD' && price && <p className="mt-2 text-[10px] text-muted">Converted price: {formatCurrency(Number(price), 'USD')}</p>}
                </div>
              </div>
              <div>
                <label htmlFor="product-description" className="mb-2 block text-[9px] uppercase tracking-[0.13em] text-muted">AI product description · 50 words max</label>
                <textarea id="product-description" rows={3} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Generated from the product page when available" className="w-full border border-line bg-paper px-3 py-3 text-sm leading-6" />
                <p className="mt-1 text-right text-[9px] text-muted">{description.trim() ? description.trim().split(/\s+/).length : 0} / 50 words</p>
              </div>
              <div>
                <p className="mb-2 text-[9px] uppercase tracking-[0.13em] text-muted">Tags</p>
                <TagPicker idPrefix="product-tags" tags={tags} existingTags={existingTags} suggestedTags={tagSuggestions} onChange={setTags} />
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
