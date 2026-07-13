'use client'

import { CreditCard, UtensilsCrossed } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { isWaiterNativeSurface, useSalaoSurface } from '@/contexts/SalaoSurfaceContext'
import { cn } from '@/lib/utils'

type Props = {
  hasComanda: boolean
  loading?: boolean
  onPedidos: () => void
  onConta: () => void
  /** Plano do salão — botões menores */
  compact?: boolean
  /** Cores do balcão (sky) vs mesa (azul tema) */
  tone?: 'mesa' | 'balcao'
}

export function SalaoMesaCardActions({
  hasComanda,
  loading,
  onPedidos,
  onConta,
  compact = false,
  tone = 'mesa',
}: Props) {
  const native = isWaiterNativeSurface(useSalaoSurface())
  const pedidoClass =
    tone === 'balcao'
      ? 'bg-sky-600 hover:bg-sky-700'
      : 'bg-blue-600 hover:bg-blue-700'
  const contaOutline =
    tone === 'balcao' ? 'border-sky-400 dark:border-sky-600' : undefined

  if (compact) {
    return (
      <div className="mt-1 flex gap-0.5 w-full" onClick={(e) => e.stopPropagation()}>
        <Button
          type="button"
          size="sm"
          disabled={loading}
          className={cn('flex-1 h-6 px-1 text-[9px] font-semibold', pedidoClass)}
          onClick={onPedidos}
          title="Pedidos"
        >
          <UtensilsCrossed className="h-3 w-3 shrink-0" />
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={loading || !hasComanda}
          className={cn('flex-1 h-6 px-1 text-[9px]', contaOutline)}
          onClick={onConta}
          title={hasComanda ? 'Conta e pagamento' : 'Abra a comanda primeiro'}
        >
          <CreditCard className="h-3 w-3 shrink-0" />
        </Button>
      </div>
    )
  }

  if (native) {
    return (
      <div className="mt-auto pt-2 grid grid-cols-2 gap-1.5 w-full min-w-0">
        <Button
          type="button"
          disabled={loading}
          className={cn(
            'h-auto min-h-[2.75rem] py-1.5 px-1 flex flex-col items-center justify-center gap-0.5 rounded-lg',
            pedidoClass
          )}
          onClick={onPedidos}
        >
          <UtensilsCrossed className="h-4 w-4 shrink-0" />
          <span className="text-[10px] font-bold leading-none whitespace-nowrap">Pedido</span>
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={loading || !hasComanda}
          className={cn(
            'h-auto min-h-[2.75rem] py-1.5 px-1 flex flex-col items-center justify-center gap-0.5 rounded-lg',
            contaOutline
          )}
          onClick={onConta}
          title={hasComanda ? 'Conta e pagamento' : 'Abra a comanda primeiro'}
        >
          <CreditCard className="h-4 w-4 shrink-0" />
          <span className="text-[10px] font-bold leading-none whitespace-nowrap">Conta</span>
        </Button>
      </div>
    )
  }

  return (
    <div className="mt-auto pt-2 grid grid-cols-2 gap-1.5 w-full min-w-0 max-w-full">
      <Button
        type="button"
        disabled={loading}
        className={cn(
          'min-w-0 w-full h-8 px-1.5 text-[11px] font-semibold gap-1 rounded-lg',
          pedidoClass
        )}
        onClick={onPedidos}
      >
        <UtensilsCrossed className="h-3.5 w-3.5 shrink-0" />
        <span className="whitespace-nowrap">Pedido</span>
      </Button>
      <Button
        type="button"
        variant="outline"
        disabled={loading || !hasComanda}
        className={cn(
          'min-w-0 w-full h-8 px-1.5 text-[11px] font-semibold gap-1 rounded-lg',
          contaOutline
        )}
        onClick={onConta}
        title={hasComanda ? 'Conta e pagamento' : 'Abra a comanda primeiro'}
      >
        <CreditCard className="h-3.5 w-3.5 shrink-0" />
        <span className="whitespace-nowrap">Conta</span>
      </Button>
    </div>
  )
}
