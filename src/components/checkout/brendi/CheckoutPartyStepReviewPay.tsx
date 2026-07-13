'use client'

import Link from 'next/link'
import { CalendarClock, MapPin, Phone, Trash2, Truck, User, Wallet } from 'lucide-react'
import type { CartItem } from '@/hooks/useCart'
import { formatCurrency } from '@/lib/utils/format'
import { calcCartItemTotal, groupCartItemModifiers } from '@/lib/checkout/cart-display'
import { getObservationsPlaceholder } from '@/lib/constants/business-type-copy'
import { useCheckoutTheme } from './CheckoutThemeContext'
import { CheckoutPaymentStep, type CheckoutPaymentMethod } from './CheckoutPaymentStep'

const inputClass = 'w-full rounded-xl border px-4 py-2.5 text-sm outline-none'

type Props = {
  step: number
  slug: string
  orderType: 'DELIVERY' | 'PICKUP'
  customerName: string
  customerPhone: string
  addressLines: string[]
  scheduledDate: string
  scheduledTime: string
  items: CartItem[]
  subtotal: number
  deliveryFee: number
  deliveryFeeWaived: boolean
  zoneDeliveryFee: number
  discount: number
  total: number
  partialPaymentEnabled?: boolean
  upfrontAmount?: number
  remainingAmount?: number
  paymentMethod: CheckoutPaymentMethod
  onPaymentMethodChange: (method: CheckoutPaymentMethod, cardMode?: 'online' | 'terminal') => void
  allowCardOnline: boolean
  allowCardTerminal: boolean
  cardCheckoutMode: 'online' | 'terminal'
  notes: string
  onNotesChange: (v: string) => void
  onUpdateQuantity: (index: number, delta: number) => void
  onRemoveItem: (index: number) => void
  businessType?: string | null
  partyUnits: number
  festaMinQuantity?: number
}

function formatScheduledLabel(date: string, time: string): string {
  if (!date || !time) return '—'
  const d = new Date(`${date}T${time}:00`)
  if (Number.isNaN(d.getTime())) return `${date} às ${time}`
  return d.toLocaleString('pt-BR', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function CheckoutPartyStepReviewPay({
  step,
  slug,
  orderType,
  customerName,
  customerPhone,
  addressLines,
  scheduledDate,
  scheduledTime,
  items,
  subtotal,
  deliveryFee,
  deliveryFeeWaived,
  zoneDeliveryFee,
  discount,
  total,
  partialPaymentEnabled = false,
  upfrontAmount = 0,
  remainingAmount = 0,
  paymentMethod,
  onPaymentMethodChange,
  allowCardOnline,
  allowCardTerminal,
  cardCheckoutMode,
  notes,
  onNotesChange,
  onUpdateQuantity,
  onRemoveItem,
  businessType,
  partyUnits,
  festaMinQuantity = 1,
}: Props) {
  const theme = useCheckoutTheme()
  const belowMin = partyUnits < festaMinQuantity

  const inputStyle = {
    borderColor: theme.inputBorder,
    backgroundColor: theme.inputBg,
    color: theme.textPrimary,
  }

  return (
    <>
      <p className="mb-4 text-xs font-semibold" style={{ color: theme.textMuted }}>
        Etapa {step} de 3
      </p>

      <div
        className="mb-5 space-y-3 rounded-2xl border p-4 text-sm"
        style={{ borderColor: theme.cardBorder, backgroundColor: theme.surfaceMuted }}
      >
        <p className="text-xs font-bold uppercase tracking-wide" style={{ color: theme.textMuted }}>
          Resumo do agendamento
        </p>
        <InfoRow icon={User} label="Nome" value={customerName} />
        <InfoRow icon={Phone} label="Telefone" value={customerPhone} />
        <InfoRow
          icon={CalendarClock}
          label={orderType === 'DELIVERY' ? 'Entrega agendada' : 'Retirada agendada'}
          value={formatScheduledLabel(scheduledDate, scheduledTime)}
        />
        <InfoRow
          icon={orderType === 'DELIVERY' ? Truck : MapPin}
          label={orderType === 'DELIVERY' ? 'Endereço' : 'Retirada'}
          value={
            orderType === 'DELIVERY'
              ? addressLines.filter(Boolean).join(' · ') || '—'
              : 'No estabelecimento'
          }
        />
        <p className="text-xs" style={{ color: belowMin ? '#dc2626' : theme.textMuted }}>
          {partyUnits} unidade(s) no pedido
          {belowMin ? ` · mínimo ${festaMinQuantity}` : ''}
        </p>
      </div>

      <div className="mb-4 pt-1" style={{ borderTop: `1px solid ${theme.cardBorder}` }}>
        <div className="mb-3 flex items-center justify-between gap-2">
          <p className="text-sm font-bold" style={{ color: theme.textPrimary }}>
            Itens da encomenda
          </p>
          <p className="text-[11px]" style={{ color: theme.textMuted }}>
            Altere ou remova se precisar
          </p>
        </div>
        <div className="space-y-3">
          {items.map((item, idx) => {
            const lineTotal = calcCartItemTotal(item, { items, index: idx })
            const groups = groupCartItemModifiers(item)
            return (
              <div
                key={`${item.productId}-${idx}`}
                className="rounded-2xl border p-3"
                style={{ borderColor: theme.cardBorder, backgroundColor: theme.cardBg }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold" style={{ color: theme.textPrimary }}>
                      {item.productName}
                    </p>
                    {groups.map((g) => (
                      <div key={g.label} className="mt-1">
                        <p className="text-xs font-medium" style={{ color: theme.textMuted }}>
                          {g.label}
                        </p>
                        {g.lines.map((line) => (
                          <p key={line} className="text-xs" style={{ color: theme.textSecondary }}>
                            {line}
                          </p>
                        ))}
                      </div>
                    ))}
                    {item.notes ? (
                      <p className="mt-1 text-xs italic" style={{ color: theme.textMuted }}>
                        Obs: {item.notes}
                      </p>
                    ) : null}
                    <p className="mt-2 text-sm font-bold" style={{ color: theme.textPrimary }}>
                      {formatCurrency(lineTotal)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveItem(idx)}
                    className="rounded-lg p-2"
                    style={{ color: theme.textMuted }}
                    aria-label={`Remover ${item.productName}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-3 flex justify-end">
                  <div
                    className="inline-flex items-center gap-3 rounded-xl px-2 py-1"
                    style={{ border: `1px solid ${theme.inputBorder}` }}
                  >
                    <button
                      type="button"
                      onClick={() => onUpdateQuantity(idx, -1)}
                      className="p-1.5"
                      style={{ color: theme.textSecondary }}
                      aria-label={item.quantity <= 1 ? 'Remover' : 'Diminuir'}
                    >
                      {item.quantity <= 1 ? (
                        <Trash2 className="h-4 w-4" />
                      ) : (
                        <span className="text-lg leading-none">−</span>
                      )}
                    </button>
                    <span
                      className="min-w-[1.75rem] text-center text-sm font-bold tabular-nums"
                      style={{ color: theme.textPrimary }}
                    >
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdateQuantity(idx, 1)}
                      className="p-1.5"
                      style={{ color: theme.textSecondary }}
                      aria-label="Aumentar"
                    >
                      <span className="text-lg leading-none">+</span>
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
        <Link
          href={`/${slug}`}
          className="mt-4 block text-center text-sm font-semibold hover:underline"
          style={{ color: theme.accentColor }}
        >
          Adicionar mais sabores
        </Link>
        {belowMin ? (
          <p className="mt-2 text-center text-xs text-red-600">
            A encomenda precisa ter no mínimo {festaMinQuantity} unidades.
          </p>
        ) : null}
      </div>

      <div className="mb-5 space-y-2 text-sm">
        <div className="flex justify-between" style={{ color: theme.textSecondary }}>
          <span>Subtotal</span>
          <span>{formatCurrency(subtotal)}</span>
        </div>
        {orderType === 'DELIVERY' && (
          <div className="flex justify-between" style={{ color: theme.textSecondary }}>
            <span>Taxa de entrega</span>
            <span>
              {deliveryFeeWaived && zoneDeliveryFee > 0
                ? 'Grátis'
                : formatCurrency(deliveryFee)}
            </span>
          </div>
        )}
        {discount > 0 && (
          <div className="flex justify-between text-emerald-600">
            <span>Desconto</span>
            <span>-{formatCurrency(discount)}</span>
          </div>
        )}
        <div
          className="flex justify-between border-t pt-2 text-base font-bold"
          style={{ borderColor: theme.cardBorder, color: theme.textPrimary }}
        >
          <span>Total</span>
          <span>{formatCurrency(total)}</span>
        </div>
        {partialPaymentEnabled && (
          <div
            className="rounded-xl border p-3 text-xs"
            style={{ borderColor: theme.cardBorder, backgroundColor: theme.inputBg }}
          >
            <div className="flex items-start gap-2">
              <Wallet className="mt-0.5 h-4 w-4 shrink-0" style={{ color: theme.accentColor }} />
              <div className="space-y-1">
                <p className="font-semibold" style={{ color: theme.textPrimary }}>
                  Pagamento 50% agora · 50% na retirada/entrega
                </p>
                <p style={{ color: theme.textSecondary }}>
                  Agora: {formatCurrency(upfrontAmount)} · Saldo: {formatCurrency(remainingAmount)}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      <p className="mb-3 text-sm font-semibold" style={{ color: theme.textPrimary }}>
        Forma de pagamento
      </p>
      <CheckoutPaymentStep
        paymentMethod={paymentMethod}
        onPaymentMethodChange={onPaymentMethodChange}
        allowCardOnline={allowCardOnline}
        allowCardTerminal={allowCardTerminal}
        cardCheckoutMode={cardCheckoutMode}
      />

      <div className="mt-5">
        <label className="mb-1 block text-xs font-medium" style={{ color: theme.textMuted }}>
          Observações (opcional)
        </label>
        <textarea
          value={notes}
          onChange={(e) => onNotesChange(e.target.value)}
          placeholder={getObservationsPlaceholder(businessType ?? undefined)}
          rows={2}
          className={inputClass}
          style={inputStyle}
        />
      </div>
    </>
  )
}

function InfoRow({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof User
  label: string
  value: string
}) {
  const theme = useCheckoutTheme()
  return (
    <div className="flex gap-2">
      <Icon className="mt-0.5 h-4 w-4 shrink-0" style={{ color: theme.accentColor }} />
      <div>
        <p className="text-xs font-medium" style={{ color: theme.textMuted }}>
          {label}
        </p>
        <p className="text-sm" style={{ color: theme.textPrimary }}>
          {value}
        </p>
      </div>
    </div>
  )
}
