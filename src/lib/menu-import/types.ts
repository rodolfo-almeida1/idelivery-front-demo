export type NormalizedMenu = {
  categories: Array<{
    name: string
    description?: string
    products: Array<{
      name: string
      description?: string
      price: number
      image?: string
      isActive?: boolean
      isBuildYourOwn?: boolean
      buildYourOwnRecheiosLabel?: string
      buildYourOwnBasePrice?: number
      buildYourOwnMinRecheios?: number
      buildYourOwnMaxRecheiosIncluded?: number
      buildYourOwnPricePerExtraRecheio?: number
      buildYourOwnMaxExtrasIncluded?: number
      buildYourOwnPricePerExtraAdicional?: number
      buildYourOwnCustomGroups?: Array<{
        key: string
        name: string
        minRequired?: number
        maxAllowed?: number | null
        maxIncluded?: number | null
        pricePerExtra?: number | null
        order?: number
      }>
      variants?: Array<{ name: string; price?: number; group?: string }>
      extras?: Array<{ name: string; price?: number; kind?: 'RECHEIO' | 'EXTRA' | 'GROUP'; groupKey?: string }>
    }>
  }>
}
