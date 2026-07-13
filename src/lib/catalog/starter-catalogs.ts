/**
 * Catálogos prontos para acelerar cadastro (nome + imagem).
 * Troque `image` por URLs próprias/CDN quando tiverem fotos com direito de uso.
 */
export type StarterCatalogItem = {
  id: string
  name: string
  description?: string
  /** URL absoluta no site (ex.: /catalog/...) ou URL externa hospedada por vocês */
  image: string | null
}

/** Imagem genérica até existir biblioteca por SKU */
const GENERIC_REFRI = '/catalog/refri-generic.svg'

export const REFRIGERANTES_STARTER_CATALOG: StarterCatalogItem[] = [
  { id: 'coca-2l', name: 'Coca-Cola 2L', description: 'Garrafa PET 2 litros', image: GENERIC_REFRI },
  { id: 'coca-600', name: 'Coca-Cola 600ml', description: 'Garrafa PET 600ml', image: GENERIC_REFRI },
  { id: 'coca-lata', name: 'Coca-Cola Lata 350ml', description: 'Lata 350ml', image: GENERIC_REFRI },
  { id: 'coca-zero-2l', name: 'Coca-Cola Zero 2L', description: 'Garrafa PET 2 litros', image: GENERIC_REFRI },
  { id: 'pepsi-2l', name: 'Pepsi 2L', description: 'Garrafa PET 2 litros', image: GENERIC_REFRI },
  { id: 'pepsi-lata', name: 'Pepsi Lata 350ml', description: 'Lata 350ml', image: GENERIC_REFRI },
  { id: 'guarana-2l', name: 'Guaraná Antarctica 2L', description: 'Garrafa PET 2 litros', image: GENERIC_REFRI },
  { id: 'guarana-lata', name: 'Guaraná Antarctica Lata', description: 'Lata 350ml', image: GENERIC_REFRI },
  { id: 'fanta-laranja-2l', name: 'Fanta Laranja 2L', description: 'Garrafa PET 2 litros', image: GENERIC_REFRI },
  { id: 'sprite-2l', name: 'Sprite 2L', description: 'Garrafa PET 2 litros', image: GENERIC_REFRI },
  { id: 'kuat-2l', name: 'Kuat Guaraná 2L', description: 'Garrafa PET 2 litros', image: GENERIC_REFRI },
  { id: 'schweppes-citrus', name: 'Schweppes Citrus 1,5L', description: 'Garrafa PET', image: GENERIC_REFRI },
  { id: 'h2oh-limao', name: 'H2OH! Limão 500ml', description: 'Garrafa 500ml', image: GENERIC_REFRI },
  { id: 'agua-com-gas', name: 'Água com gás 500ml', description: 'Garrafa 500ml', image: GENERIC_REFRI },
  { id: 'agua-sem-gas', name: 'Água sem gás 500ml', description: 'Garrafa 500ml', image: GENERIC_REFRI },
  { id: 'del-valle-laranja', name: 'Del Valle Laranja 1L', description: 'Caixa ou garrafa', image: GENERIC_REFRI },
  { id: 'red-bull', name: 'Red Bull 250ml', description: 'Lata energético', image: GENERIC_REFRI },
]

function normalizeCategoryLabel(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

/**
 * Dispara lista pronta quando o nome da categoria indica refrigerantes (delivery).
 */
export function getStarterCatalogForCategoryName(categoryName: string): StarterCatalogItem[] | null {
  const n = normalizeCategoryLabel(categoryName)
  if (!n) return null
  if (n.includes('refrigerante')) return REFRIGERANTES_STARTER_CATALOG
  const tokens = n.split(/[^a-z0-9]+/).filter(Boolean)
  if (tokens.includes('refri')) return REFRIGERANTES_STARTER_CATALOG
  return null
}
