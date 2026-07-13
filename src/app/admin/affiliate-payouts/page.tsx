import { redirect } from 'next/navigation'

/** URL antiga: saques de afiliados passaram para Financeiro. */
export default function AdminAffiliatePayoutsRedirectPage() {
  redirect('/admin/withdrawals?aba=afiliados')
}
