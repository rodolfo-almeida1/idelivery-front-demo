import { redirect } from 'next/navigation'

/**
 * Esta página foi unificada com /settings/entrega.
 * Redirecionamento permanente para manter links existentes.
 */
export default function DeliveryAreasRedirect() {
  redirect('/settings/entrega')
}
