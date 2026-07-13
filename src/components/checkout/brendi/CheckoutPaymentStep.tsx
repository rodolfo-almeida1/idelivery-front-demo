'use client'

import { Banknote, CreditCard, Smartphone } from 'lucide-react'
import { useCheckoutTheme } from './CheckoutThemeContext'

export type CheckoutPaymentMethod = 'PIX' | 'CASH' | 'CREDIT_CARD' | 'DEBIT_CARD'

type Props = {
  paymentMethod: CheckoutPaymentMethod
  onPaymentMethodChange: (method: CheckoutPaymentMethod, cardMode?: 'online' | 'terminal') => void
  allowCardOnline: boolean
  allowCardTerminal: boolean
  cardCheckoutMode: 'online' | 'terminal'
  cashbackBlock?: React.ReactNode
}

export function CheckoutPaymentStep({
  paymentMethod,
  onPaymentMethodChange,
  allowCardOnline,
  allowCardTerminal,
  cardCheckoutMode,
  cashbackBlock,
}: Props) {
  return (
    <>
      <PaymentSection title="Pagar online" icon={Smartphone}>
        <PaymentOption
          active={paymentMethod === 'PIX'}
          icon={Smartphone}
          label="PIX"
          onClick={() => onPaymentMethodChange('PIX')}
        />
        {allowCardOnline && (
          <>
            <PaymentOption
              active={paymentMethod === 'CREDIT_CARD' && cardCheckoutMode === 'online'}
              icon={CreditCard}
              label="Cartão de Crédito"
              onClick={() => onPaymentMethodChange('CREDIT_CARD', 'online')}
            />
            <PaymentOption
              active={paymentMethod === 'DEBIT_CARD' && cardCheckoutMode === 'online'}
              icon={CreditCard}
              label="Cartão de Débito"
              onClick={() => onPaymentMethodChange('DEBIT_CARD', 'online')}
            />
          </>
        )}
      </PaymentSection>

      <PaymentSection title="Pagar na entrega" icon={Banknote}>
        <PaymentOption
          active={paymentMethod === 'CASH'}
          icon={Banknote}
          label="Dinheiro"
          onClick={() => onPaymentMethodChange('CASH')}
        />
        {allowCardTerminal && (
          <>
            <PaymentOption
              active={paymentMethod === 'CREDIT_CARD' && cardCheckoutMode === 'terminal'}
              icon={CreditCard}
              label="Cartão de Crédito"
              onClick={() => onPaymentMethodChange('CREDIT_CARD', 'terminal')}
            />
            <PaymentOption
              active={paymentMethod === 'DEBIT_CARD' && cardCheckoutMode === 'terminal'}
              icon={CreditCard}
              label="Cartão de Débito"
              onClick={() => onPaymentMethodChange('DEBIT_CARD', 'terminal')}
            />
          </>
        )}
      </PaymentSection>

      {cashbackBlock}
    </>
  )
}

function PaymentSection({
  title,
  icon: Icon,
  children,
}: {
  title: string
  icon: typeof Smartphone
  children: React.ReactNode
}) {
  const theme = useCheckoutTheme()

  return (
    <div className="mb-6">
      <div className="mb-3 flex items-center gap-2 text-sm font-semibold" style={{ color: theme.accentColor }}>
        <Icon className="h-4 w-4" />
        {title}
      </div>
      <div className="space-y-2">{children}</div>
    </div>
  )
}

function PaymentOption({
  active,
  icon: Icon,
  label,
  onClick,
}: {
  active: boolean
  icon: typeof Smartphone
  label: string
  onClick: () => void
}) {
  const theme = useCheckoutTheme()

  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-2xl border-2 px-4 py-3.5 text-left transition-colors"
      style={{
        borderColor: active ? theme.accentColor : theme.cardBorder,
        backgroundColor: active ? `${theme.accentColor}08` : undefined,
      }}
    >
      <Icon
        className="h-5 w-5 shrink-0"
        style={{ color: active ? theme.accentColor : theme.textMuted }}
      />
      <span className="flex-1 text-sm font-semibold" style={{ color: theme.textPrimary }}>
        {label}
      </span>
      <span
        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2"
        style={{
          borderColor: active ? theme.accentColor : theme.textMuted,
          backgroundColor: active ? theme.accentColor : 'transparent',
        }}
      >
        {active ? <span className="h-2 w-2 rounded-full bg-white" /> : null}
      </span>
    </button>
  )
}
