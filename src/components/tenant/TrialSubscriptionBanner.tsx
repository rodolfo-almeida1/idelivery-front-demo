'use client'

import Link from 'next/link'
import { Clock3, Rocket, CreditCard, X } from 'lucide-react'

type TrialBannerProps = {
  visible: boolean
  isExpired: boolean
  daysRemaining: number
  trialEndsAt: string
  dismissible?: boolean
  onDismiss?: () => void
}

export function TrialSubscriptionBanner({
  visible,
  isExpired,
  daysRemaining,
  trialEndsAt,
  dismissible = false,
  onDismiss,
}: TrialBannerProps) {
  if (!visible) return null

  const endDateLabel = new Date(trialEndsAt).toLocaleDateString('pt-BR')

  return (
    <div
      className={`mb-2 sm:mb-3 rounded-xl border px-3 py-2.5 shadow-sm sm:px-3.5 sm:py-3 ${
        isExpired
          ? 'border-red-200 bg-red-50 dark:border-red-900/40 dark:bg-red-950/20'
          : 'border-blue-200 bg-blue-50 dark:border-blue-900/40 dark:bg-blue-950/20'
      }`}
    >
      {dismissible ? (
        <div className="mb-1 flex justify-end">
          <button
            type="button"
            onClick={onDismiss}
            className="inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-500 transition hover:bg-slate-200/60 hover:text-slate-700 dark:text-slate-300 dark:hover:bg-slate-700/60 dark:hover:text-slate-100"
            aria-label="Fechar banner do plano"
            title="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}
      {/*
        Reserva espaço à direita para ícones fixos (relatório caixa, som, notificações — z-80 em top-4/right-5 no desktop
        e sino em top-16/right-4 no mobile), evitando que os CTAs fiquem por baixo deles.
      */}
      <div className="flex flex-col gap-2 sm:gap-2.5 lg:flex-row lg:items-center lg:justify-between lg:gap-3 pr-14 sm:pr-16 lg:pr-[11.5rem]">
        <div className="flex min-w-0 items-start gap-2 sm:gap-2.5">
          <div
            className={`mt-0.5 shrink-0 rounded-lg p-1.5 sm:p-2 ${
              isExpired
                ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300'
                : 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300'
            }`}
          >
            {isExpired ? (
              <CreditCard className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            ) : (
              <Clock3 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p
              className={`text-xs font-bold leading-snug sm:text-sm ${
                isExpired ? 'text-red-800 dark:text-red-200' : 'text-blue-800 dark:text-blue-200'
              }`}
            >
              {isExpired
                ? 'Teste gratuito encerrado'
                : `Teste ativo${daysRemaining > 0 ? ` · ${daysRemaining} dia(s)` : ''}`}
            </p>
            <p
              className={`mt-0.5 line-clamp-2 text-[11px] leading-snug sm:text-xs ${
                isExpired ? 'text-red-700/90 dark:text-red-200/90' : 'text-blue-700/90 dark:text-blue-200/90'
              }`}
            >
              {isExpired
                ? `Acesso promocional até ${endDateLabel}. Ative um plano para continuar.`
                : `Válido até ${endDateLabel}. Ative o plano e garanta o melhor preço.`}
            </p>
          </div>
        </div>

        <div className="flex w-full shrink-0 flex-col gap-1.5 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center sm:justify-end sm:gap-2">
          <Link
            href="/meu-plano"
            className={`inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-white transition sm:w-auto sm:py-1.5 ${
              isExpired ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            <Rocket className="h-3.5 w-3.5 shrink-0" />
            Ativar assinatura
          </Link>
          <Link
            href="/meu-plano"
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white/80 px-2.5 py-2 text-center text-[11px] font-semibold leading-tight text-slate-700 transition hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900/60 dark:text-slate-200 dark:hover:bg-slate-800 sm:w-auto sm:px-3 sm:py-1.5 sm:text-xs sm:leading-normal"
          >
            Ver opções de pagamento
          </Link>
        </div>
      </div>
    </div>
  )
}
