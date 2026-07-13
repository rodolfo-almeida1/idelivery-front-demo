import { formatStoreAddressLine } from '@/lib/tenant/format-store-address'

export const tenantStoreSelect = {
  id: true,
  name: true,
  slug: true,
  phone: true,
  storeLatitude: true,
  storeLongitude: true,
  storeStreet: true,
  storeNumber: true,
  storeComplement: true,
  storeNeighborhood: true,
  storeCity: true,
  storeState: true,
  storeZipCode: true,
} as const

export type TenantStoreRow = {
  id: string
  name: string
  slug: string
  phone: string | null
  storeLatitude: number | null
  storeLongitude: number | null
  storeStreet: string | null
  storeNumber: string | null
  storeComplement: string | null
  storeNeighborhood: string | null
  storeCity: string | null
  storeState: string | null
  storeZipCode: string | null
}

export function mapTenantStorePayload(tenant: TenantStoreRow) {
  return {
    id: tenant.id,
    name: tenant.name,
    slug: tenant.slug,
    storeAddress: formatStoreAddressLine(tenant),
    storeLatitude: tenant.storeLatitude,
    storeLongitude: tenant.storeLongitude,
    supportPhone: tenant.phone ?? null,
  }
}
