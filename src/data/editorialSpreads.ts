import { ProductDepartment, type MagazineSpread } from '../types/catalog'

export const editorialSpreads: MagazineSpread[] = [
  {
    id: 'wardrobe',
    department: ProductDepartment.Wardrobe,
    title: 'The considered wardrobe',
    eyebrow: 'Clothes for the life you actually live',
    introduction: 'A study in pieces with staying power: tactile layers, useful details, and the pleasure of getting dressed without overthinking it.',
    pullQuote: 'Wear what feels like you, only a little more so.'
  },
  {
    id: 'home',
    department: ProductDepartment.HomeAndLiving,
    title: 'A place to land',
    eyebrow: 'Home & living',
    introduction: 'Quietly useful objects bring a room into focus. We look for honest materials, thoughtful proportions, and things that earn their place.',
    pullQuote: 'Make room for the things that make a room yours.'
  },
  {
    id: 'kitchen',
    department: ProductDepartment.Kitchen,
    title: 'The everyday table',
    eyebrow: 'Kitchen notes',
    introduction: 'For slow breakfasts and whatever is in season: practical tools and small rituals that make ordinary meals feel considered.',
    pullQuote: 'Good design belongs in the middle of daily life.'
  },
  {
    id: 'craft',
    department: ProductDepartment.HobbyAndCrafts,
    title: 'Made by hand, kept close',
    eyebrow: 'Hobby & crafts',
    introduction: 'A compact edit for makers: materials worth working with, tools that invite practice, and projects that reward taking your time.',
    pullQuote: 'The best kind of progress leaves something in your hands.'
  },
  {
    id: 'care',
    department: ProductDepartment.CosmeticsAndHygiene,
    title: 'A gentler routine',
    eyebrow: 'Cosmetics & hygiene',
    introduction: 'A pared-back shelf of daily care, chosen for useful formulas, refill-minded packaging, and a little breathing room.',
    pullQuote: 'Care can be simple and still feel special.'
  },
  {
    id: 'everyday-carry',
    department: ProductDepartment.EDC,
    title: 'What goes with you',
    eyebrow: 'The everyday carry',
    introduction: 'The pocket-sized essentials that make a day run smoothly: durable, considered, and ready to be used rather than admired from afar.',
    pullQuote: 'Carry less. Choose well. Go further.'
  },
  {
    id: 'culture',
    department: ProductDepartment.ArtAndMedia,
    title: 'Things to look at, listen to, keep',
    eyebrow: 'Art & media',
    introduction: 'Printed matter, sound, and objects made to be returned to. A small cultural shelf for curious afternoons and open-ended evenings.',
    pullQuote: 'Keep a little space for what you haven’t found yet.'
  }
]
