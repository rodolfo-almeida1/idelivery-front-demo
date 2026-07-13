import { redirect } from 'next/navigation'

interface CategoriesPageProps {
  searchParams: Record<string, string | string[] | undefined>
}

/** Lista de categorias unificada no editor de cardápio */
export default function CategoriesPage({ searchParams }: CategoriesPageProps) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(searchParams)) {
    if (typeof value === 'string') params.set(key, value)
  }
  const q = params.toString()
  redirect(q ? `/menu/editor?${q}` : '/menu/editor')
}
