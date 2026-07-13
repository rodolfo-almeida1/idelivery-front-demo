import { redirect } from 'next/navigation'

/** Produtos por categoria ficam no editor unificado */
export default function ProductsPage() {
  redirect('/menu/editor')
}
