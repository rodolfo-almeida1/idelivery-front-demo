import { redirect } from 'next/navigation'

/** Dashboard presencial antigo — redireciona para o hub de mesas. */
export default function PresencialIndexPage() {
  redirect('/presencial/mesas')
}
