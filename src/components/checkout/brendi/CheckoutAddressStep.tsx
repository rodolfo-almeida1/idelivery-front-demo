'use client'

import { Clock, MapPin, Pencil, Plus, ShoppingBag, Truck } from 'lucide-react'
import { formatCurrency } from '@/lib/utils/format'
import { useCheckoutTheme } from './CheckoutThemeContext'

export type SavedAddress = {
  id: string
  street: string
  number: string
  neighborhood: string
  city: string
  state?: string
  complement?: string
  nickname?: string
}

type Props = {
  orderType: 'DELIVERY' | 'PICKUP'
  onOrderTypeChange: (type: 'DELIVERY' | 'PICKUP') => void
  customerName: string
  customerPhone: string
  onCustomerNameChange: (v: string) => void
  onCustomerPhoneChange: (v: string) => void
  onCustomerPhoneBlur?: () => void
  savedAddress: SavedAddress | null
  selectedAddressId: string | null
  onSelectAddress: (id: string) => void
  onAddAddress: () => void
  onEditAddress: () => void
  deliveryTimeLabel?: string | null
  deliveryFeeLabel?: string | null
  showDeliverySection: boolean
  checkoutAddressMapEnabled?: boolean
  hideContactFields?: boolean
  hideOrderTypeToggle?: boolean
  lastOrderBlock?: React.ReactNode
  cashbackBlock?: React.ReactNode
  loyaltyBlock?: React.ReactNode
}

const inputClass = 'w-full rounded-xl border px-4 py-2.5 text-sm outline-none'

export function CheckoutAddressStep({
  orderType,
  onOrderTypeChange,
  customerName,
  customerPhone,
  onCustomerNameChange,
  onCustomerPhoneChange,
  onCustomerPhoneBlur,
  savedAddress,
  selectedAddressId,
  onSelectAddress,
  onAddAddress,
  onEditAddress,
  deliveryTimeLabel,
  deliveryFeeLabel,
  showDeliverySection,
  checkoutAddressMapEnabled = true,
  hideContactFields = false,
  hideOrderTypeToggle = false,
  lastOrderBlock,
  cashbackBlock,
  loyaltyBlock,
}: Props) {
  const theme = useCheckoutTheme()
  const selected = savedAddress && selectedAddressId === savedAddress.id

  return (
    <>
      {!hideOrderTypeToggle ? (
        <>
          <p className="mb-4 text-sm" style={{ color: theme.textMuted }}>
            Como deseja receber seu pedido?
          </p>
          <div className="mb-6 grid grid-cols-2 gap-3">
            <OrderTypeCard
              active={orderType === 'DELIVERY'}
              icon={Truck}
              label="Entrega"
              onClick={() => onOrderTypeChange('DELIVERY')}
            />
            <OrderTypeCard
              active={orderType === 'PICKUP'}
              icon={ShoppingBag}
              label="Retirada"
              onClick={() => onOrderTypeChange('PICKUP')}
            />
          </div>
        </>
      ) : null}

      {!hideContactFields ? (
        <div className="mb-4 space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium" style={{ color: theme.textMuted }}>
              Celular / WhatsApp
            </label>
            <input
              type="tel"
              value={customerPhone}
              onChange={(e) => onCustomerPhoneChange(e.target.value)}
              onBlur={onCustomerPhoneBlur}
              placeholder="(00) 00000-0000"
              className={inputClass}
              style={{
                borderColor: theme.inputBorder,
                backgroundColor: theme.inputBg,
                color: theme.textPrimary,
              }}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium" style={{ color: theme.textMuted }}>
              Nome
            </label>
            <input
              type="text"
              value={customerName}
              onChange={(e) => onCustomerNameChange(e.target.value)}
              placeholder="Seu nome"
              className={inputClass}
              style={{
                borderColor: theme.inputBorder,
                backgroundColor: theme.inputBg,
                color: theme.textPrimary,
              }}
            />
          </div>
        </div>
      ) : null}

      {!hideContactFields ? lastOrderBlock : null}
      {!hideContactFields ? cashbackBlock : null}
      {!hideContactFields ? loyaltyBlock : null}

      {showDeliverySection && orderType === 'DELIVERY' && (
        <>
          <p className="mb-3 text-sm" style={{ color: theme.textMuted }}>
            Selecione o endereço de entrega
          </p>
          <button
            type="button"
            onClick={onAddAddress}
            className="mb-2 flex w-full items-center justify-center gap-2 rounded-2xl border-2 py-3.5 text-sm font-bold transition-colors"
            style={{ borderColor: theme.accentColor, color: theme.accentColor }}
          >
            <MapPin className="h-5 w-5" />
            <Plus className="h-3 w-3" />
            {checkoutAddressMapEnabled ? 'Localizar ou adicionar endereço' : 'Adicionar endereço'}
          </button>
          <p className="mb-4 text-center text-xs" style={{ color: theme.textMuted }}>
            {checkoutAddressMapEnabled
              ? 'Busque sua rua, use o GPS ou marque o ponto no mapa'
              : 'Informe rua, número e bairro para entrega'}
          </p>

          {savedAddress ? (
            <button
              type="button"
              onClick={() => onSelectAddress(savedAddress.id)}
              className="relative w-full rounded-2xl border-2 p-4 text-left transition-colors"
              style={{
                borderColor: selected ? theme.accentColor : theme.cardBorder,
                backgroundColor: selected ? `${theme.accentColor}08` : undefined,
              }}
            >
              <span
                className="absolute right-4 top-4 flex h-5 w-5 items-center justify-center rounded-full border-2"
                style={{
                  borderColor: selected ? theme.accentColor : theme.textMuted,
                  backgroundColor: selected ? theme.accentColor : 'transparent',
                }}
              >
                {selected ? <span className="h-2 w-2 rounded-full bg-white" /> : null}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  onEditAddress()
                }}
                className="absolute right-4 top-12 p-1"
                style={{ color: theme.textMuted }}
                aria-label="Editar endereço"
              >
                <Pencil className="h-4 w-4" />
              </button>
              <p className="pr-16 font-semibold" style={{ color: theme.textPrimary }}>
                {savedAddress.street}
                {savedAddress.number ? `, ${savedAddress.number}` : ''}
              </p>
              <p className="text-sm" style={{ color: theme.textSecondary }}>
                {savedAddress.neighborhood}
              </p>
              <p className="text-sm" style={{ color: theme.textMuted }}>
                {savedAddress.city}
                {savedAddress.state ? ` - ${savedAddress.state}` : ''}
              </p>
              {(deliveryTimeLabel || deliveryFeeLabel) && (
                <div className="mt-3 flex flex-wrap gap-4 text-xs" style={{ color: theme.textMuted }}>
                  {deliveryTimeLabel ? (
                    <span className="flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      {deliveryTimeLabel}
                    </span>
                  ) : null}
                  {deliveryFeeLabel ? (
                    <span className="flex items-center gap-1">
                      <Truck className="h-3.5 w-3.5" />
                      {deliveryFeeLabel}
                    </span>
                  ) : null}
                </div>
              )}
            </button>
          ) : null}
        </>
      )}

      {orderType === 'PICKUP' && (
        <div
          className="rounded-2xl border p-4 text-sm"
          style={{
            borderColor: theme.cardBorder,
            backgroundColor: theme.surfaceMuted,
            color: theme.textSecondary,
          }}
        >
          <MapPin className="mb-2 h-5 w-5" style={{ color: theme.accentColor }} />
          Você retirará seu pedido no estabelecimento.
        </div>
      )}
    </>
  )
}

function OrderTypeCard({
  active,
  icon: Icon,
  label,
  onClick,
}: {
  active: boolean
  icon: typeof Truck
  label: string
  onClick: () => void
}) {
  const theme = useCheckoutTheme()

  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col items-center gap-2 rounded-2xl border-2 px-3 py-4 transition-colors"
      style={{
        borderColor: active ? theme.accentColor : theme.cardBorder,
        color: active ? theme.accentColor : theme.textMuted,
      }}
    >
      <Icon className="h-7 w-7" strokeWidth={1.75} />
      <span className="text-sm font-semibold">{label}</span>
    </button>
  )
}

export function formatAddressFeeLabel(fee: number, waived: boolean, zoneFee: number): string {
  if (waived && zoneFee > 0) return 'Grátis'
  if (fee > 0) return formatCurrency(fee)
  return formatCurrency(0)
}
