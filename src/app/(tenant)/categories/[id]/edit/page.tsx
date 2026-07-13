import { redirect } from 'next/navigation'

interface EditCategoryPageProps {
  params: { id: string }
}

/** Edição de categorias unificada no editor de cardápio (estilo Brendi). */
export default function EditCategoryPage({ params }: EditCategoryPageProps) {
  redirect(`/menu/editor?category=${encodeURIComponent(params.id)}`)
}
