import { redirect } from 'next/navigation'
import { URLS } from '@/lib/constants/domains'

/** No painel master, abre a plataforma no subdomínio dedicado. */
export default function AdminDriverPlatformRedirectPage() {
  redirect(URLS.ENTREGAS)
}
