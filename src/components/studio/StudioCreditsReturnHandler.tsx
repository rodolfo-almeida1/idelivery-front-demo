'use client'

import { Suspense, useEffect, useRef } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useStudioWallet } from '@/components/studio/StudioWalletContext'
import { toast } from '@/hooks/useToast'

/** Após volta do Checkout MP — ?studioCredits=success|pending|failure */
function StudioCreditsReturnHandlerInner() {
  const searchParams = useSearchParams()
  const pathname = usePathname()
  const router = useRouter()
  const { reload } = useStudioWallet()
  const handledRef = useRef(false)

  useEffect(() => {
    const status = searchParams.get('studioCredits')
    if (!status || !pathname.startsWith('/studio')) return
    if (handledRef.current) return
    handledRef.current = true

    if (status === 'success') {
      toast({
        title: 'Pagamento recebido',
        description:
          'Seus créditos do Studio AI serão creditados após confirmação do Mercado Pago (em geral em segundos).',
        variant: 'success',
      })
    } else if (status === 'pending') {
      toast({
        title: 'Pagamento pendente',
        description: 'Finalize no Mercado Pago; os créditos aparecem após confirmação.',
      })
    } else {
      toast({
        title: 'Pagamento não concluído',
        variant: 'destructive',
      })
    }

    void reload()
    router.replace(pathname || '/studio')
  }, [pathname, reload, router, searchParams])

  return null
}

export function StudioCreditsReturnHandler() {
  return (
    <Suspense fallback={null}>
      <StudioCreditsReturnHandlerInner />
    </Suspense>
  )
}
