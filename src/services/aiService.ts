import type { AppSettings, CatalogItem, EditorialArticle, MagazineSpread } from '../types/catalog'

export type SmartTier = 'Budget' | 'Premium' | 'Alternative'
export interface AiResult<T> {
  value: T
  source: 'model' | 'local'
  note?: string
}

export type AIChatMessage = { role: 'system' | 'user'; content: string }
export type LocalAIProvider = (messages: AIChatMessage[], settings: AppSettings) => Promise<string>

let localAIProvider: LocalAIProvider | null = null

export function registerLocalAIProvider(provider: LocalAIProvider): () => void {
  localAIProvider = provider
  return () => {
    if (localAIProvider === provider) localAIProvider = null
  }
}

async function askModel(settings: AppSettings, messages: AIChatMessage[]): Promise<string | null> {
  if (localAIProvider) return localAIProvider(messages, settings)
  const endpoint = settings.aiEndpoint.trim()
  if (!endpoint) return null

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(settings.aiApiKey ? { Authorization: `Bearer ${settings.aiApiKey}` } : {})
    },
    body: JSON.stringify({
      model: settings.aiModel || 'local-model',
      messages,
      temperature: 0.2
    })
  })
  if (!response.ok) {
    const detail = await response.text()
    throw new Error(`AI endpoint returned ${response.status}: ${detail || response.statusText}`)
  }

  const payload = await response.json() as {
    choices?: Array<{ message?: { content?: string } }>
    message?: { content?: string }
    response?: string
  }
  const text = payload.choices?.[0]?.message?.content ?? payload.message?.content ?? payload.response
  if (!text?.trim()) throw new Error('AI endpoint returned no text response.')
  return text.trim()
}

async function withModelFallback<T>(
  settings: AppSettings,
  messages: AIChatMessage[],
  fallback: () => T,
  parse: (text: string) => T
): Promise<AiResult<T>> {
  try {
    const text = await askModel(settings, messages)
    return text ? { value: parse(text), source: 'model' } : { value: fallback(), source: 'local' }
  } catch (error) {
    const note = error instanceof Error ? error.message : 'AI request failed.'
    return { value: fallback(), source: 'local', note }
  }
}

function spreadContext(spread: MagazineSpread, items: CatalogItem[], article?: EditorialArticle): string {
  const itemFacts = items.map((item) =>
    `${item.name} — ${item.brand}; price ${item.price === null ? 'not listed' : item.price}; ${item.description ?? ''}; ${item.notesAndSpecs}; tags: ${item.tags.join(', ')}`
  ).join('\n')
  return [
    `Spread: ${spread.title} (${spread.department})`,
    `Editorial: ${spread.introduction}`,
    `Pull quote: ${spread.pullQuote}`,
    article ? `Article: ${article.title}. ${article.body}\nKey summary: ${article.keySummary}` : '',
    `Catalog items:\n${itemFacts || 'No catalog items are currently listed on this spread.'}`
  ].filter(Boolean).join('\n\n')
}

function groundedFallback(question: string, context: string, items: CatalogItem[]): string {
  const normalized = question.toLowerCase()
  if (normalized.includes('price') || normalized.includes('cost')) {
    return items.length
      ? items.map((item) => `${item.name}: ${item.price === null ? 'no price listed' : `${item.price.toFixed(2)}`}.`).join(' ')
      : 'There are no item prices on this spread.'
  }
  if (normalized.includes('brand')) {
    return items.length
      ? `Brands shown here: ${[...new Set(items.map((item) => item.brand))].join(', ')}.`
      : 'No brands are listed on this spread.'
  }
  const terms = normalized.split(/\W+/).filter((term) => term.length > 3)
  const matchingItem = items.find((item) => terms.some((term) => `${item.name} ${item.description ?? ''} ${item.notesAndSpecs} ${item.tags.join(' ')}`.toLowerCase().includes(term)))
  if (matchingItem) {
    return `${matchingItem.name} by ${matchingItem.brand}: ${matchingItem.description || matchingItem.notesAndSpecs || 'No additional notes are saved.'}`
  }
  return `I couldn't find that detail in the current spread. This spread contains: ${context.slice(0, 420)}`
}

export async function answerSpreadQuestion(
  settings: AppSettings,
  spread: MagazineSpread,
  items: CatalogItem[],
  question: string,
  article?: EditorialArticle
): Promise<AiResult<string>> {
  const context = spreadContext(spread, items, article)
  return withModelFallback(
    settings,
    [
      {
        role: 'system',
        content: 'Answer only with facts contained in the supplied magazine spread context. If the context does not answer the question, say so plainly. Do not invent prices, product features, brands, or sources.'
      },
      { role: 'user', content: `CONTEXT:\n${context}\n\nQUESTION:\n${question}` }
    ],
    () => groundedFallback(question, context, items),
    (text) => text
  )
}

function tagSimilarity(item: CatalogItem, liked: CatalogItem[]): number {
  const preferences = new Set(liked.flatMap((likedItem) => likedItem.tags.map((tag) => tag.toLowerCase())))
  return item.tags.reduce((score, tag) => score + (preferences.has(tag.toLowerCase()) ? 2 : 0), 0)
}

export function getRecommendations(items: CatalogItem[], excludeIds: string[] = []): CatalogItem[] {
  const liked = items.filter((item) => item.ownership === 'owned' || item.status === 'liked' || item.status === 'shortlisted')
  const disliked = items.filter((item) => item.status === 'disliked')
  const likedBrands = new Set(liked.map((item) => item.brand))
  const dislikedBrands = new Set(disliked.map((item) => item.brand))
  const likedDepartments = new Set(liked.map((item) => item.department))
  const dislikedTags = new Set(disliked.flatMap((item) => item.tags.map((tag) => tag.toLowerCase())))
  return items
    .filter((item) => item.ownership !== 'owned' && item.status !== 'disliked' && !excludeIds.includes(item.id))
    .map((item) => ({
      item,
      score: tagSimilarity(item, liked) +
        (likedBrands.has(item.brand) ? 2 : 0) +
        (likedDepartments.has(item.department) ? 1 : 0) +
        (item.status === 'shortlisted' ? 1 : 0) -
        (dislikedBrands.has(item.brand) ? 4 : 0) -
        item.tags.reduce((penalty, tag) => penalty + (dislikedTags.has(tag.toLowerCase()) ? 2 : 0), 0)
    }))
    .sort((left, right) => right.score - left.score || left.item.name.localeCompare(right.item.name))
    .map(({ item }) => item)
}

export function getSameBrandItems(items: CatalogItem[], item: CatalogItem): CatalogItem[] {
  return items.filter((candidate) => candidate.id !== item.id && candidate.brand === item.brand && candidate.status !== 'disliked')
}

export async function findSmartAlternatives(
  settings: AppSettings,
  item: CatalogItem,
  items: CatalogItem[],
  tier: SmartTier
): Promise<AiResult<CatalogItem[]>> {
  const candidates = items.filter((candidate) => {
    if (candidate.id === item.id || candidate.status === 'disliked' || candidate.department !== item.department) return false
    if (tier === 'Alternative') return candidate.brand !== item.brand
    if (item.price === null || candidate.price === null) return false
    return tier === 'Budget' ? candidate.price < item.price : candidate.price > item.price
  }).sort((left, right) => tagSimilarity(right, [item]) - tagSimilarity(left, [item]))

  const fallback = () => candidates
  const result = await withModelFallback(
    settings,
    [
      { role: 'system', content: 'Select only candidate IDs from the local inventory. Return a JSON array of IDs and do not invent products.' },
      {
        role: 'user',
        content: `Find ${tier.toLowerCase()} alternatives for ${item.name}. Candidate inventory:\n${candidates.map((candidate) => `${candidate.id} | ${candidate.name} | ${candidate.brand} | ${candidate.price ?? 'no price'} | ${candidate.tags.join(', ')}`).join('\n')}`
      }
    ],
    fallback,
    (text) => {
      const ranked = candidates.filter((candidate) => text.includes(candidate.id))
      return ranked.length ? ranked : candidates
    }
  )
  return { ...result, value: result.value.slice(0, 5) }
}

export async function summarizeArticle(
  settings: AppSettings,
  article: Pick<EditorialArticle, 'title' | 'body'>
): Promise<AiResult<string>> {
  const fallback = () => article.body.trim().split(/\s+/).slice(0, 38).join(' ').replace(/[.,;:]?$/, '.')
  return withModelFallback(
    settings,
    [
      { role: 'system', content: 'Write a concise, faithful two-sentence summary using only the supplied article. Do not add facts.' },
      { role: 'user', content: `${article.title}\n\n${article.body}` }
    ],
    fallback,
    (text) => text
  )
}

function limitWords(value: string, maximum = 50): string {
  const text = value.trim().replace(/\s+/g, ' ').split(' ').slice(0, maximum).join(' ').replace(/[.,;:!?]+$/, '')
  return text ? `${text}.` : ''
}

export async function summarizeProductPage(
  settings: AppSettings,
  product: { title?: string; brand?: string; description?: string; pageText?: string }
): Promise<AiResult<string>> {
  const source = [
    product.title ? `Product: ${product.title}` : '',
    product.brand ? `Brand: ${product.brand}` : '',
    product.description ? `Page description: ${product.description}` : '',
    product.pageText ? `Page content: ${product.pageText}` : ''
  ].filter(Boolean).join('\n\n')
  const fallbackText = product.description || product.pageText || product.title || ''
  const fallback = () => limitWords(fallbackText, 40)

  return withModelFallback(
    settings,
    [
      {
        role: 'system',
        content: 'Write a concise 30–50 word product description based only on the supplied page content. Never exceed 50 words. Describe concrete materials, features, or use only when stated. Do not invent claims, price, availability, or specifications.'
      },
      { role: 'user', content: source.slice(0, 16_000) }
    ],
    fallback,
    (text) => limitWords(text, 50)
  )
}
