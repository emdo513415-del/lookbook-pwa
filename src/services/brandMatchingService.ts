function normalizeBrandName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
}

export function findExistingBrand(value: string, existingBrands: string[]): string | undefined {
  const normalized = normalizeBrandName(value)
  return normalized
    ? existingBrands.find((brand) => normalizeBrandName(brand) === normalized)
    : undefined
}

export function suggestBrandFromDomain(url: string, existingBrands: string[]): string | undefined {
  let hostname: string
  try {
    hostname = new URL(url).hostname.toLowerCase()
  } catch {
    return undefined
  }

  const subdomains = new Set(['www', 'shop', 'store', 'official', 'online'])
  const suffixLabels = new Set(['co', 'com', 'net', 'org', 'ac', 'gov'])
  const labels = hostname.split('.')
  while (labels.length > 2 && subdomains.has(labels[0])) labels.shift()
  const hasCompoundSuffix = labels.length > 2 && suffixLabels.has(labels.at(-2) ?? '')
  const domainLabels = labels.slice(0, hasCompoundSuffix ? -2 : -1)
  const domainNames = domainLabels.reverse().flatMap((label) => {
    const names = [label]
    const withoutPrefix = label.replace(/^(?:the|shop|store|official)/, '')
    if (withoutPrefix && withoutPrefix !== label) names.push(withoutPrefix)
    return names
  })

  for (const domainName of domainNames) {
    const match = findExistingBrand(domainName, existingBrands)
    if (match) return match
  }
  return undefined
}
