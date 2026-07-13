import { redirect } from 'next/navigation'

/** Venda no balcão unificada no PDV (aba Mesas). */
export default function PresencialPdvRedirectPage() {
  redirect('/pdv?tab=mesas&balcao=nova')
}
