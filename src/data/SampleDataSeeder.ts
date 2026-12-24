import { catalogDb } from '../db/catalogDb'
import { ProductDepartment, type CatalogItem, type EditorialArticle } from '../types/catalog'

const sampleItems: CatalogItem[] = [
  {
    id: 'a7d61ed2-49e1-4ae1-b353-3d91cf2c0001',
    name: 'The everyday chore coat',
    brand: 'Atelier Field',
    department: ProductDepartment.Wardrobe,
    imageURL: 'https://images.unsplash.com/photo-1543076447-215ad9ba6923?auto=format&fit=crop&w=1200&q=85',
    price: 188,
    tags: ['cotton', 'layering', 'workwear', 'neutral'],
    status: 'liked',
    ownership: 'unowned',
    addedDate: '2026-03-08T10:00:00.000Z',
    notesAndSpecs: 'Washed organic cotton canvas. Unlined, corozo buttons, relaxed fit. Consider sizing down for a closer shape.',
    url: 'https://example.com/atelier-field-chore-coat'
  },
  {
    id: 'a7d61ed2-49e1-4ae1-b353-3d91cf2c0002',
    name: 'Hand-thrown breakfast bowl',
    brand: 'Morrow Studio',
    department: ProductDepartment.HomeAndLiving,
    imageURL: 'https://images.unsplash.com/photo-1578749556568-bc2c40e68b61?auto=format&fit=crop&w=1200&q=85',
    price: 48,
    tags: ['ceramic', 'stoneware', 'handmade', 'table'],
    status: 'shortlisted',
    ownership: 'unowned',
    addedDate: '2026-03-07T10:00:00.000Z',
    notesAndSpecs: 'Speckled stoneware with a satin glaze. Dishwasher safe. Each piece varies slightly.',
    url: 'https://example.com/morrow-breakfast-bowl'
  },
  {
    id: 'a7d61ed2-49e1-4ae1-b353-3d91cf2c0003',
    name: 'The small-batch olive oil cruet',
    brand: 'Sunday Objects',
    department: ProductDepartment.Kitchen,
    imageURL: 'https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=1200&q=85',
    price: 62,
    tags: ['glass', 'kitchen', 'handmade', 'dining'],
    status: 'neutral',
    ownership: 'unowned',
    addedDate: '2026-03-06T10:00:00.000Z',
    notesAndSpecs: 'Recycled borosilicate glass, 350 ml. Cork stopper included.',
    url: 'https://example.com/sunday-cruet'
  },
  {
    id: 'a7d61ed2-49e1-4ae1-b353-3d91cf2c0004',
    name: 'Natural-dye mending kit',
    brand: 'Needle & Frame',
    department: ProductDepartment.HobbyAndCrafts,
    imageURL: 'https://images.unsplash.com/photo-1452860606245-08befc0ff44b?auto=format&fit=crop&w=1200&q=85',
    price: 34,
    tags: ['craft', 'repair', 'cotton', 'beginner'],
    status: 'liked',
    ownership: 'unowned',
    addedDate: '2026-03-05T10:00:00.000Z',
    notesAndSpecs: 'Includes six plant-dyed cotton threads, two needles, a darning mushroom guide, and a cotton pouch.',
    url: 'https://example.com/needle-frame-mending-kit'
  },
  {
    id: 'a7d61ed2-49e1-4ae1-b353-3d91cf2c0005',
    name: 'Daily mineral balm',
    brand: 'Field Notes Skin',
    department: ProductDepartment.CosmeticsAndHygiene,
    imageURL: 'https://images.unsplash.com/photo-1608248543803-ba4f8c70ae0b?auto=format&fit=crop&w=1200&q=85',
    price: 28,
    tags: ['skincare', 'mineral', 'refillable', 'daily'],
    status: 'neutral',
    ownership: 'unowned',
    addedDate: '2026-03-04T10:00:00.000Z',
    notesAndSpecs: 'Fragrance-free daily balm in a recyclable aluminum tin. Patch-test before use.',
    url: 'https://example.com/field-notes-mineral-balm'
  },
  {
    id: 'a7d61ed2-49e1-4ae1-b353-3d91cf2c0006',
    name: 'Pocket notebook, set of three',
    brand: 'Common Practice',
    department: ProductDepartment.EDC,
    imageURL: 'https://images.unsplash.com/photo-1517842645767-c639042777db?auto=format&fit=crop&w=1200&q=85',
    price: 16,
    tags: ['paper', 'everyday carry', 'writing', 'recycled'],
    status: 'neutral',
    ownership: 'unowned',
    addedDate: '2026-03-03T10:00:00.000Z',
    notesAndSpecs: 'A6, 48 pages each, recycled uncoated stock. Two ruled books and one blank.',
    url: 'https://example.com/common-practice-notebooks'
  },
  {
    id: 'a7d61ed2-49e1-4ae1-b353-3d91cf2c0007',
    name: 'Small hours: a photo essay',
    brand: 'Margot Press',
    department: ProductDepartment.ArtAndMedia,
    imageURL: 'https://images.unsplash.com/photo-1513364776144-60967b0f800f?auto=format&fit=crop&w=1200&q=85',
    price: 42,
    tags: ['photography', 'book', 'print', 'culture'],
    status: 'neutral',
    ownership: 'unowned',
    addedDate: '2026-03-02T10:00:00.000Z',
    notesAndSpecs: 'Softcover, 112 pages, 21 × 26 cm. Printed on FSC-certified uncoated paper.',
    url: 'https://example.com/margot-press-small-hours'
  }
]

const sampleArticles: EditorialArticle[] = [
  {
    id: 'b7d61ed2-49e1-4ae1-b353-3d91cf2c0001',
    title: 'The pleasure of wearing things in',
    department: ProductDepartment.Wardrobe,
    author: 'Mara Ellison',
    sourceURL: 'https://example.com/journal/wearing-things-in',
    body: 'The clothes we return to are rarely the ones we protected from living. They soften at the elbows, gather stories at the hem, and slowly become a record of ordinary days. Buying with care is not a promise to keep something pristine; it is an invitation to let it become familiar.',
    keySummary: 'Well-made clothes become more personal with wear. Choose materials and forms that can age beautifully, then give them room to collect a life.',
    addedDate: '2026-03-08T10:00:00.000Z'
  },
  {
    id: 'b7d61ed2-49e1-4ae1-b353-3d91cf2c0002',
    title: 'Objects with a point of view',
    department: ProductDepartment.HomeAndLiving,
    author: 'Inez Parker',
    sourceURL: 'https://example.com/journal/objects-with-a-point-of-view',
    body: 'The rooms that stay with us are not assembled all at once. They gather slowly, through useful things made with intention and inherited things that make no sense to anyone but us. A home can be both practical and full of feeling.',
    keySummary: 'A considered home grows over time. Prioritize objects that are useful, well made, and personally meaningful over a matching set.',
    addedDate: '2026-03-07T10:00:00.000Z'
  },
  {
    id: 'b7d61ed2-49e1-4ae1-b353-3d91cf2c0003',
    title: 'A kitchen for everyday rituals',
    department: ProductDepartment.Kitchen,
    author: 'Noah Bennett',
    sourceURL: 'https://example.com/journal/everyday-rituals',
    body: 'The best kitchen tools are not the ones waiting for a special occasion. They are the pan that heats evenly, the cup that feels right in your hand, and the cloth already hanging near the sink.',
    keySummary: 'Everyday kitchen objects matter most. Pick durable tools that feel good to use and earn their space through daily practice.',
    addedDate: '2026-03-06T10:00:00.000Z'
  },
  {
    id: 'b7d61ed2-49e1-4ae1-b353-3d91cf2c0004',
    title: 'The case for making a little mess',
    department: ProductDepartment.HobbyAndCrafts,
    author: 'Ari Kim',
    sourceURL: 'https://example.com/journal/making-a-little-mess',
    body: 'Making something with your hands asks for attention without asking for perfection. Start with a material that interests you, learn one useful technique, and leave the finished edges a little human.',
    keySummary: 'Creative practice is valuable without a perfect outcome. Begin with a material you enjoy and make space for experimentation.',
    addedDate: '2026-03-05T10:00:00.000Z'
  },
  {
    id: 'b7d61ed2-49e1-4ae1-b353-3d91cf2c0005',
    title: 'Less, but more often',
    department: ProductDepartment.CosmeticsAndHygiene,
    author: 'Mara Ellison',
    sourceURL: 'https://example.com/journal/less-but-more-often',
    body: 'A routine does not need to be complicated to feel considered. A few products that suit your skin, used consistently and with attention, can make a more generous ritual than a crowded shelf.',
    keySummary: 'A small, consistent routine can be more useful than an elaborate one. Focus on products that suit your needs and use them attentively.',
    addedDate: '2026-03-04T10:00:00.000Z'
  },
  {
    id: 'b7d61ed2-49e1-4ae1-b353-3d91cf2c0006',
    title: 'What earns a place in your pocket',
    department: ProductDepartment.EDC,
    author: 'Inez Parker',
    sourceURL: 'https://example.com/journal/what-earns-a-place',
    body: 'The best everyday carry is less a list than a personal edit. Notice what you use, what you reach for in a pinch, and what has been taking up space without helping.',
    keySummary: 'Build an everyday carry around real habits. Keep the things you use often and leave room for the unexpected.',
    addedDate: '2026-03-03T10:00:00.000Z'
  },
  {
    id: 'b7d61ed2-49e1-4ae1-b353-3d91cf2c0007',
    title: 'A shelf for the curious',
    department: ProductDepartment.ArtAndMedia,
    author: 'Noah Bennett',
    sourceURL: 'https://example.com/journal/a-shelf-for-the-curious',
    body: 'A good collection does not need a theme that can be explained in one sentence. It can be a stack of books, a record found by accident, a print that still raises a question.',
    keySummary: 'Collect with curiosity rather than a strict theme. Leave room for unexpected finds and things that keep asking questions.',
    addedDate: '2026-03-02T10:00:00.000Z'
  }
]

export function hasSampleDataRecords(
  items: readonly Pick<CatalogItem, 'id'>[],
  articles: readonly Pick<EditorialArticle, 'id'>[]
): boolean {
  const itemIds = new Set(items.map((item) => item.id))
  const articleIds = new Set(articles.map((article) => article.id))
  return sampleItems.some((item) => itemIds.has(item.id)) || sampleArticles.some((article) => articleIds.has(article.id))
}

export class SampleDataSeeder {
  async seed(): Promise<void> {
    if (!import.meta.env.DEV) {
      throw new Error('Sample data seeding is available only in development builds.')
    }

    await catalogDb.transaction('rw', catalogDb.catalogItems, catalogDb.articles, catalogDb.brandMeta, async () => {
      if (await catalogDb.catalogItems.count()) {
        throw new Error('Sample data can only be loaded into an empty catalog.')
      }

      await catalogDb.catalogItems.bulkAdd(sampleItems)
      await catalogDb.articles.bulkAdd(sampleArticles)
      await catalogDb.brandMeta.bulkAdd(
        [...new Set(sampleItems.map((item) => item.brand))].map((brandName) => ({
          brandName,
          lastSeenAt: null
        }))
      )
    })
  }

  async remove(): Promise<void> {
    if (!import.meta.env.DEV) {
      throw new Error('Sample data removal is available only in development builds.')
    }

    const sampleItemIds = sampleItems.map((item) => item.id)
    const sampleArticleIds = sampleArticles.map((article) => article.id)
    const sampleBrands = new Set(sampleItems.map((item) => item.brand))

    await catalogDb.transaction(
      'rw',
      catalogDb.catalogItems,
      catalogDb.articles,
      catalogDb.brandMeta,
      catalogDb.notionLinks,
      catalogDb.recommendationHistory,
      async () => {
        await catalogDb.catalogItems.bulkDelete(sampleItemIds)
        await catalogDb.articles.bulkDelete(sampleArticleIds)
        await catalogDb.notionLinks.bulkDelete(sampleItemIds)

        const remainingItems = await catalogDb.catalogItems.toArray()
        const remainingBrands = new Set(remainingItems.map((item) => item.brand))
        for (const brandName of sampleBrands) {
          if (!remainingBrands.has(brandName)) await catalogDb.brandMeta.delete(brandName)
        }

        const history = await catalogDb.recommendationHistory.toArray()
        const sampleItemIdSet = new Set(sampleItemIds)
        for (const entry of history) {
          const itemIds = entry.itemIds.filter((itemId) => !sampleItemIdSet.has(itemId))
          if (itemIds.length) {
            await catalogDb.recommendationHistory.put({ ...entry, itemIds })
          } else {
            await catalogDb.recommendationHistory.delete(entry.id)
          }
        }
      }
    )
  }
}
