import { Suspense } from 'react'
import { MenuStoreDiscoveryClient } from '@/components/menu/MenuStoreDiscoveryClient'

export const metadata = {
  title: 'Encontrar loja — iDelivery',
  description: 'Veja lojas na sua cidade e se entregam no seu bairro.',
}

export default function LojaNaoEncontradaPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[100dvh] items-center justify-center bg-slate-950 text-slate-400">
          Carregando…
        </div>
      }
    >
      <MenuStoreDiscoveryClient />
    </Suspense>
  )
}
