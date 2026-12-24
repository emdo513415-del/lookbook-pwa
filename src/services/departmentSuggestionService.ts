import { ProductDepartment, type ProductDepartment as ProductDepartmentName } from '../types/catalog'
import type { ProductMetadata } from './productMetadataService'

const departmentKeywords: Record<string, string[]> = {
  [ProductDepartment.Wardrobe]: ['fashion', 'clothing', 'clothes', 'apparel', 'garment', 'footwear', 'shoes', 'accessories'],
  [ProductDepartment.HomeAndLiving]: ['home decor', 'homeware', 'furniture', 'interior', 'living room', 'home'],
  [ProductDepartment.Kitchen]: ['cookware', 'kitchenware', 'cooking', 'tableware', 'dining', 'kitchen'],
  [ProductDepartment.HobbyAndCrafts]: ['craft', 'crafting', 'sewing', 'knitting', 'hobby', 'diy', 'art supplies'],
  [ProductDepartment.CosmeticsAndHygiene]: ['cosmetics', 'beauty', 'skincare', 'skin care', 'makeup', 'hygiene', 'personal care'],
  [ProductDepartment.EDC]: ['everyday carry', 'pocket carry', 'wallet', 'multitool', 'keychain', 'edc'],
  [ProductDepartment.ArtAndMedia]: ['books', 'book', 'music', 'records', 'photography', 'film', 'media', 'art']
}

function normalized(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
}

function containsTerm(text: string, term: string): boolean {
  return ` ${text} `.includes(` ${normalized(term)} `)
}

export function suggestDepartmentFromMetadata(
  metadata: Pick<ProductMetadata, 'category' | 'title' | 'description' | 'tags'>,
  departments: ProductDepartmentName[]
): ProductDepartmentName | undefined {
  const category = normalized(metadata.category ?? '')
  const title = normalized(metadata.title ?? '')
  const description = normalized(metadata.description ?? '')
  const tags = normalized((metadata.tags ?? []).join(' '))
  const allText = [category, title, description, tags].filter(Boolean).join(' ')
  const scored = departments.map((department) => {
    const departmentName = normalized(department)
    let score = departmentName && containsTerm(category, departmentName) ? 8 : 0
    const keywords = departmentKeywords[department] ?? [department]
    for (const keyword of keywords) {
      if (containsTerm(category, keyword)) score += 6
      else if (containsTerm(title, keyword)) score += 3
      else if (containsTerm(tags, keyword)) score += 2
      else if (containsTerm(description, keyword)) score += 1
      else if (containsTerm(allText, departmentName)) score += 2
    }
    return { department, score }
  }).sort((left, right) => right.score - left.score)

  if (!scored[0]?.score || scored[0].score === scored[1]?.score) return undefined
  return scored[0].department
}
