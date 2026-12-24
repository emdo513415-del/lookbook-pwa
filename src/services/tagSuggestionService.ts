import type { ProductMetadata } from './productMetadataService'

export function normalizeTagName(tag: string): string {
  return tag.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
}

export function uniqueTags(tags: string[]): string[] {
  const seen = new Set<string>()
  return tags
    .map((tag) => tag.trim())
    .filter((tag) => {
      if (!tag) return false
      const normalized = normalizeTagName(tag)
      if (seen.has(normalized)) return false
      seen.add(normalized)
      return true
    })
}

export function canonicalizeTags(tags: string[], existingTags: string[]): string[] {
  const existingByName = new Map(existingTags.map((tag) => [normalizeTagName(tag), tag]))
  return uniqueTags(tags.map((tag) => existingByName.get(normalizeTagName(tag)) ?? tag))
}

export function suggestExistingTags(metadata: ProductMetadata, existingTags: string[]): string[] {
  const metadataTags = new Set((metadata.tags ?? []).map(normalizeTagName).filter(Boolean))
  const descriptiveText = [metadata.category, metadata.title, metadata.description]
    .filter((value): value is string => Boolean(value))
    .map(normalizeTagName)
  return existingTags.filter((tag) => {
    const normalized = normalizeTagName(tag)
    if (!normalized) return false
    if (metadataTags.has(normalized)) return true
    const paddedTag = ` ${normalized} `
    return descriptiveText.some((text) => ` ${text.replace(/[^a-z0-9]+/g, ' ')} `.includes(paddedTag))
  })
}
