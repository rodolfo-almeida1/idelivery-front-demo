import { redirect } from 'next/navigation'

/** Legado: configurações do salão migraram para Administrar loja. */
export default function SettingsPresencialRedirectPage() {
  redirect('/settings/salao')
}
