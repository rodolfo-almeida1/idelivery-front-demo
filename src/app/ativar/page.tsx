import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { getCurrentSession } from '@/lib/auth/config'
import { TrialActivationWizard } from '@/components/trial-activation/TrialActivationWizard'

export const metadata = {
  title: 'Configurar loja — iDelivery',
  description: 'Complete os dados operacionais e do cardápio da sua loja.',
  robots: 'noindex',
}

interface PageProps {
  searchParams: Promise<Record<string, string | undefined>>
}

export default async function AtivarPage({ searchParams }: PageProps) {
  const params = await searchParams
  const fromOnboarding = params.from === 'onboarding'
  const session = fromOnboarding ? await getCurrentSession() : null

  if (fromOnboarding && !session?.user) {
    const returnUrl = encodeURIComponent('/ativar?from=onboarding')
    redirect(`/login?callbackUrl=${returnUrl}`)
  }

  const variant = fromOnboarding && session?.user ? 'tenant_intake' : 'signup'

  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-400 text-sm">
          Carregando...
        </div>
      }
    >
      <TrialActivationWizard
        variant={variant}
        fromOnboarding={fromOnboarding}
        initialPhone={params.phone || ''}
        initialMenuSource={
          params.menuSource === 'ASSISTED' ||
          params.menuSource === 'SKIP' ||
          params.menuSource === 'ANOTA_URL' ||
          params.menuSource === 'IFOOD_URL' ||
          params.menuSource === 'OTHER_URL'
            ? (params.menuSource as 'ASSISTED' | 'SKIP' | 'ANOTA_URL' | 'IFOOD_URL' | 'OTHER_URL')
            : fromOnboarding
              ? 'ASSISTED'
              : undefined
        }
        utmSource={params.utm_source || params.ref || (fromOnboarding ? 'onboarding' : undefined)}
        utmMedium={params.utm_medium || undefined}
        utmCampaign={params.utm_campaign || undefined}
        fbclid={params.fbclid || undefined}
        gclid={params.gclid || undefined}
        landingPage={params.lp || undefined}
      />
    </Suspense>
  )
}
