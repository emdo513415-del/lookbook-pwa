import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Bookmark, CircleSlash, Heart } from 'lucide-react'
import { formatCurrency } from '../services/exchangeRateService'
import { recognizeMarkupGesture, type GesturePoint } from '../services/gestureRecognizer'
import type { CatalogItem, ItemInteractionStatus } from '../types/catalog'

interface ProductCardProps {
  item: CatalogItem
  gestureMode: boolean
  onStatus: (item: CatalogItem, status: ItemInteractionStatus) => boolean | void
  onInspect: (item: CatalogItem) => void
}

const imageAspectRatios = ['4 / 5', '3 / 4', '1 / 1', '4 / 3']

export function ProductCard({ item, gestureMode, onStatus, onInspect }: ProductCardProps) {
  const [points, setPoints] = useState<GesturePoint[]>([])
  const pointerId = useRef<number | null>(null)
  const [gestureNote, setGestureNote] = useState('')

  function pointFromEvent(event: PointerEvent<SVGSVGElement>): GesturePoint {
    const bounds = event.currentTarget.getBoundingClientRect()
    return {
      x: ((event.clientX - bounds.left) / bounds.width) * 1000,
      y: ((event.clientY - bounds.top) / bounds.height) * 1000
    }
  }

  function beginMarkup(event: PointerEvent<SVGSVGElement>) {
    event.preventDefault()
    pointerId.current = event.pointerId
    event.currentTarget.setPointerCapture(event.pointerId)
    setPoints([pointFromEvent(event)])
  }

  function moveMarkup(event: PointerEvent<SVGSVGElement>) {
    if (pointerId.current !== event.pointerId) return
    const point = pointFromEvent(event)
    setPoints((current) => [...current, point])
  }

  function finishMarkup(event: PointerEvent<SVGSVGElement>) {
    if (pointerId.current !== event.pointerId) return
    if (event.type === 'pointercancel') {
      pointerId.current = null
      setPoints([])
      return
    }
    const completed = [...points, pointFromEvent(event)]
    const result = recognizeMarkupGesture(completed, 1000, 1000)
    pointerId.current = null
    setPoints([])
    if (result === 'like') {
      onStatus(item, 'liked')
      setGestureNote('Circled · liked')
    } else if (result === 'dislike') {
      if (onStatus(item, 'disliked') === false) return
      setGestureNote('Crossed out · deleting')
    }
    if (result !== 'none') window.setTimeout(() => setGestureNote(''), 1500)
  }

  function handleClick() {
    if (!gestureMode) onInspect(item)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (gestureMode || event.currentTarget !== event.target) return
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onInspect(item)
    }
  }

  const path = points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ')
  const price = item.price === null ? 'Price not listed' : formatCurrency(item.price, 'USD')
  const listedPrice = item.sourcePrice !== undefined && item.sourceCurrency
    ? ` · ${formatCurrency(item.sourcePrice, item.sourceCurrency)} listed`
    : ''
  const statusLabel = item.status === 'liked' ? 'Liked' : item.status === 'shortlisted' ? 'Saved' : 'Passed'
  const StatusIcon = item.status === 'liked' ? Heart : item.status === 'shortlisted' ? Bookmark : CircleSlash

  return (
    <article
      role="button"
      aria-label={`View ${item.name} by ${item.brand}`}
      className="group relative mb-5 break-inside-avoid cursor-pointer text-ink"
      tabIndex={gestureMode ? undefined : 0}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
    >
      <div
        className="relative overflow-hidden rounded-2xl bg-surface"
        style={{ aspectRatio: imageAspectRatios[item.name.length % imageAspectRatios.length] }}
      >
        {item.imageURL ? (
          <img
            src={item.imageURL}
            alt={item.name}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.025]"
          />
        ) : (
          <div className="flex h-full items-center justify-center px-5 text-center font-editorial text-2xl text-muted">{item.name}</div>
        )}
        {item.status !== 'neutral' && (
          <span className="absolute left-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-paper/95" aria-label={statusLabel} title={statusLabel}>
            <StatusIcon size={15} />
          </span>
        )}
        {gestureMode && (
          <svg
            className="absolute inset-0 h-full w-full touch-none"
            viewBox="0 0 1000 1000"
            preserveAspectRatio="none"
            aria-label={`Draw a circle to like ${item.name}, or a line to pass`}
            onPointerDown={beginMarkup}
            onPointerMove={moveMarkup}
            onPointerUp={finishMarkup}
            onPointerCancel={finishMarkup}
          >
            <path d={path} fill="none" stroke="currentColor" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
        {gestureNote && <span className="absolute bottom-3 left-3 rounded-full bg-paper/95 px-3 py-2 text-xs">{gestureNote}</span>}
      </div>
      <div className="px-1 pt-3">
        <h3 className="line-clamp-2 font-medium text-sm leading-5 sm:text-[15px]">{item.name}</h3>
        <p className="mt-1 text-[10px] uppercase tracking-[0.12em] text-muted">{item.brand}</p>
        <p className="mt-1 text-xs text-ink/80">{price}{listedPrice}</p>
      </div>
    </article>
  )
}
