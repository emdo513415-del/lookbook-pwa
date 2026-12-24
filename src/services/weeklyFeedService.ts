import { catalogDb } from '../db/catalogDb'
import { getRecommendations } from './aiService'
import type { CatalogItem } from '../types/catalog'

export const WEEKLY_FEED_LIMIT = 20
const MIN_RESURFACE_DAYS = 15
const MAX_RESURFACE_DAYS = 30

export interface WeeklyFeedSelection {
  items: CatalogItem[]
  weekKey: string
  remainingSlots: number
  totalItems: number
}

function getWeekKey(date: Date): string {
  const monday = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7))
  return monday.toISOString().slice(0, 10)
}

function isDue(item: CatalogItem, now: number): boolean {
  if (!item.nextFeaturedAt) return true
  const dueAt = Date.parse(item.nextFeaturedAt)
  return !Number.isFinite(dueAt) || dueAt <= now
}

export async function loadWeeklyFeed(now = new Date(), random = Math.random): Promise<WeeklyFeedSelection> {
  const nowTimestamp = now.getTime()
  const nowISO = now.toISOString()
  const weekKey = getWeekKey(now)

  return catalogDb.transaction(
    'rw',
    catalogDb.catalogItems,
    catalogDb.notionLinks,
    catalogDb.weeklyFeed,
    async () => {
      const allItems = await catalogDb.catalogItems.toArray()
      const itemsById = new Map(allItems.map((item) => [item.id, item]))
      const savedFeed = await catalogDb.weeklyFeed.get('main')
      const savedItemIds = savedFeed?.weekKey === weekKey ? savedFeed.itemIds : []
      const validSavedItemIds = savedItemIds
        .filter((id) => {
          const item = itemsById.get(id)
          return item && item.ownership !== 'owned'
        })
      const thisWeekItems = allItems
        .filter((item) => {
          if (item.ownership === 'owned') return false
          const addedAt = Date.parse(item.addedDate)
          return Number.isFinite(addedAt) && getWeekKey(new Date(addedAt)) === weekKey
        })
        .sort((left, right) => Date.parse(right.addedDate) - Date.parse(left.addedDate) || left.name.localeCompare(right.name))
      const priorityNewItems = thisWeekItems.slice(0, WEEKLY_FEED_LIMIT)
      const priorityIds = priorityNewItems.map((item) => item.id)
      const itemIds = [...priorityIds, ...validSavedItemIds.filter((id) => !priorityIds.includes(id))]
        .slice(0, WEEKLY_FEED_LIMIT)

      for (const item of priorityNewItems) {
        if (savedItemIds.includes(item.id)) continue
        const delayDays = MIN_RESURFACE_DAYS + Math.floor(random() * (MAX_RESURFACE_DAYS - MIN_RESURFACE_DAYS + 1))
        const updatedItem: CatalogItem = {
          ...item,
          featuredCount: (item.featuredCount ?? 0) + 1,
          lastFeaturedAt: nowISO,
          nextFeaturedAt: new Date(nowTimestamp + delayDays * 24 * 60 * 60 * 1000).toISOString()
        }
        await catalogDb.catalogItems.put(updatedItem)
        const notionLink = await catalogDb.notionLinks.get(item.id)
        if (notionLink) await catalogDb.notionLinks.put({ ...notionLink, localUpdatedAt: nowISO })
        itemsById.set(item.id, updatedItem)
      }

      const availableSlots = WEEKLY_FEED_LIMIT - itemIds.length
      const recommendedRank = new Map(getRecommendations(allItems).map((item, index) => [item.id, index]))

      const candidates = allItems
        .filter((item) => item.ownership !== 'owned' && !itemIds.includes(item.id) && isDue(item, nowTimestamp))
        .sort((left, right) => {
          const leftCount = left.featuredCount ?? 0
          const rightCount = right.featuredCount ?? 0
          if (leftCount === 0 && rightCount !== 0) return -1
          if (rightCount === 0 && leftCount !== 0) return 1
          if (leftCount === 0 && rightCount === 0) {
            return Date.parse(right.addedDate) - Date.parse(left.addedDate) || left.name.localeCompare(right.name)
          }
          const preferenceDifference =
            (recommendedRank.get(left.id) ?? allItems.length) -
            (recommendedRank.get(right.id) ?? allItems.length)
          if (preferenceDifference !== 0) return preferenceDifference
          return Date.parse(left.lastFeaturedAt ?? '') - Date.parse(right.lastFeaturedAt ?? '') ||
            Date.parse(left.nextFeaturedAt ?? '') - Date.parse(right.nextFeaturedAt ?? '') ||
            left.name.localeCompare(right.name)
        })

      for (const item of candidates.slice(0, availableSlots)) {
        const delayDays = MIN_RESURFACE_DAYS + Math.floor(random() * (MAX_RESURFACE_DAYS - MIN_RESURFACE_DAYS + 1))
        const updatedItem: CatalogItem = {
          ...item,
          featuredCount: (item.featuredCount ?? 0) + 1,
          lastFeaturedAt: nowISO,
          nextFeaturedAt: new Date(nowTimestamp + delayDays * 24 * 60 * 60 * 1000).toISOString()
        }
        await catalogDb.catalogItems.put(updatedItem)
        const notionLink = await catalogDb.notionLinks.get(item.id)
        if (notionLink) {
          await catalogDb.notionLinks.put({ ...notionLink, localUpdatedAt: nowISO })
        }
        itemsById.set(item.id, updatedItem)
        itemIds.push(item.id)
      }

      await catalogDb.weeklyFeed.put({ key: 'main', weekKey, itemIds })
      return {
        items: itemIds.map((id) => itemsById.get(id)).filter((item): item is CatalogItem => Boolean(item)),
        weekKey,
        remainingSlots: WEEKLY_FEED_LIMIT - itemIds.length,
        totalItems: allItems.filter((item) => item.ownership !== 'owned').length
      }
    }
  )
}
