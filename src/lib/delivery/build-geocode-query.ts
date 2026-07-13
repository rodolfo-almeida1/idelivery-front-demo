export type AddressGeocodeInput = {
  street?: string | null
  number?: string | null
  neighborhood?: string | null
  city?: string | null
  state?: string | null
  complement?: string | null
}

export function buildAddressGeocodeQuery(input: AddressGeocodeInput): string | null {
  const street = String(input.street ?? '').trim()
  const number = String(input.number ?? '').trim()
  const neighborhood = String(input.neighborhood ?? '').trim()
  const city = String(input.city ?? '').trim()
  const state = String(input.state ?? '').trim()

  const parts = [
    street && number ? `${street}, ${number}` : street,
    neighborhood,
    city,
    state,
    'Brasil',
  ].filter(Boolean)

  if (parts.length <= 1) return null
  return parts.join(', ')
}
