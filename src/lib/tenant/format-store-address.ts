/** Monta uma linha legível do endereço da loja para o cardápio público. */
export function formatStoreAddressLine(input: {
  storeStreet?: string | null
  storeNumber?: string | null
  storeComplement?: string | null
  storeNeighborhood?: string | null
  storeCity?: string | null
  storeState?: string | null
  storeZipCode?: string | null
}): string | null {
  const street = String(input.storeStreet || '').trim()
  const number = String(input.storeNumber || '').trim()
  const comp = String(input.storeComplement || '').trim()
  const nbh = String(input.storeNeighborhood || '').trim()
  const city = String(input.storeCity || '').trim()
  const st = String(input.storeState || '').trim()
  const zip = String(input.storeZipCode || '').trim()

  const line1 = [street, number].filter(Boolean).join(', ')
  const line1c = [line1, comp].filter(Boolean).join(' — ')
  const cityPart = [nbh, city].filter(Boolean).join(' — ')
  const tail = [cityPart, st, zip].filter(Boolean).join(' · ')

  const parts = [line1c, tail].filter((p) => p.length > 0)
  if (parts.length === 0) return null
  return parts.join(' · ')
}
