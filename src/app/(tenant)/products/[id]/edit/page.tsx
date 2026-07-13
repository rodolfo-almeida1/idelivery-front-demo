import { redirect } from 'next/navigation'

type EditProductLegacyPageProps = {
  params: { id: string }
}

export default function EditProductLegacyPage({ params }: EditProductLegacyPageProps) {
  redirect(`/products?edit=${encodeURIComponent(params.id)}`)
}
