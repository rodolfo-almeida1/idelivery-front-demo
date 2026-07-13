'use client'

import { CalendarClock, Truck, Wallet } from 'lucide-react'
import type { CartItem } from '@/hooks/useCart'
import { formatCurrency } from '@/lib/utils/format'
import { calcCartItemTotal, groupCartItemModifiers } from '@/lib/checkout/cart-display'
import { getObservationsPlaceholder } from '@/lib/constants/business-type-copy'
import {
  formatPartyLeadMinutes,
  partyScheduleMinDateYmd,
  partyScheduleMinTimeForDate,
} from '@/lib/salgateria/party-schedule'
import { useCheckoutTheme } from './CheckoutThemeContext'

type Props = {
  orderType: 'DELIVERY' | 'PICKUP'
  addressLines: string[]
  deliveryTimeLabel?: string | null
  paymentLabel: string
  changeLabel?: string | null
  items: CartItem[]
  subtotal: number
  deliveryFee: number
  deliveryFeeWaived: boolean
  zoneDeliveryFee: number
  discount: number
  cashbackDiscount: number
  loyaltyDiscount: number
  total: number
  partialPaymentEnabled?: boolean
  upfrontAmount?: number
  remainingAmount?: number
  notes: string
  onNotesChange: (v: string) => void
  businessType?: string | null
  isSalgateriaPartyOrder?: boolean
  partyUnits?: number
  partyMinLeadMinutes?: number
  showScheduleOption: boolean
  isScheduled: boolean
  onScheduledChange: (v: boolean) => void
  scheduledDate: string
  scheduledTime: string
  onScheduledDateChange: (v: string) => void
  onScheduledTimeChange: (v: string) => void
  scheduleValid: boolean
  minOrder: number
}

const inputClass = 'w-full rounded-xl border px-4 py-2.5 text-sm outline-none'

export function CheckoutSummaryStep(props: Props) {
  const {
    orderType,
    addressLines,
    deliveryTimeLabel,
    paymentLabel,
    changeLabel,
    items,
    subtotal,
    deliveryFee,
    deliveryFeeWaived,
    zoneDeliveryFee,
    discount,
    cashbackDiscount,
    loyaltyDiscount,
    total,
    partialPaymentEnabled = false,
    upfrontAmount = 0,
    remainingAmount = 0,
    notes,
    onNotesChange,
    businessType,
    isSalgateriaPartyOrder = false,
    partyUnits = 0,
    partyMinLeadMinutes = 30,
    showScheduleOption,
    isScheduled,
    onScheduledChange,
    scheduledDate,
    scheduledTime,
    onScheduledDateChange,
    onScheduledTimeChange,
    scheduleValid,
    minOrder,
  } = props

  const theme = useCheckoutTheme()

  const scheduleBtnStyle = (active: boolean) =>
    active
      ? { backgroundColor: theme.accentColor, borderColor: theme.accentColor, color: '#ffffff' }
      : { borderColor: theme.inputBorder, color: theme.textSecondary, backgroundColor: 'transparent' }

  const inputStyle = {
    borderColor: theme.inputBorder,
    backgroundColor: theme.inputBg,
    color: theme.textPrimary,
  }

  const partyMinDate = partyScheduleMinDateYmd()
  const partyMinTime = partyScheduleMinTimeForDate(scheduledDate, partyMinLeadMinutes)
  const partyLeadLabel = formatPartyLeadMinutes(partyMinLeadMinutes)

  return (
    <>
      <div className="mb-6 space-y-4 text-sm">
        {orderType === 'DELIVERY' && addressLines.length > 0 && (
          <SummaryRow icon={Truck} title="Entrega">
            {addressLines.map((line) => (
              <p key={line} style={{ color: theme.textSecondary }}>
                {line}
              </p>
            ))}
          </SummaryRow>
        )}
        {orderType === 'PICKUP' && (
          <SummaryRow icon={Truck} title="Retirada">
            <p style={{ color: theme.textSecondary }}>Retirada no estabelecimento</p>
          </SummaryRow>
        )}
        {!isSalgateriaPartyOrder && deliveryTimeLabel ? (
          <SummaryRow icon={CalendarClock} title="Tempo de entrega">
            <p style={{ color: theme.textSecondary }}>{deliveryTimeLabel}</p>
          </SummaryRow>
        ) : null}
        <SummaryRow icon={Wallet} title="Pagamento">
          <p style={{ color: theme.textSecondary }}>
            {paymentLabel}
            {changeLabel ? ` (${changeLabel})` : ''}
          </p>
        </SummaryRow>
      </div>

      <div className="mb-4 pt-4" style={{ borderTop: `1px solid ${theme.cardBorder}` }}>
        <p className="mb-3 text-sm font-bold" style={{ color: theme.textPrimary }}>
          Itens do pedido
        </p>
        <div className="space-y-4">
          {items.map((item, idx) => (
            <div key={idx}>
              <div
                className="flex justify-between gap-2 text-sm font-semibold"
                style={{ color: theme.textPrimary }}
              >
                <span>
                  ({item.quantity}) {item.productName}
                </span>
                <span>{formatCurrency(calcCartItemTotal(item, { items, index: idx }))}</span>
              </div>
              {groupCartItemModifiers(item).map((g) => (
                <div key={g.label} className="mt-1 pl-1">
                  <p className="text-xs font-medium" style={{ color: theme.textMuted }}>
                    {g.label}
                  </p>
                  {g.lines.map((line) => (
                    <p key={line} className="text-xs" style={{ color: theme.textMuted }}>
                      {line}
                    </p>
                  ))}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>

      {showScheduleOption && isSalgateriaPartyOrder && (
        <div
          className="mb-4 rounded-2xl border p-4"
          style={{ borderColor: theme.cardBorder, backgroundColor: theme.inputBg }}
        >
          <div className="mb-4 flex items-start gap-3">
            <CalendarClock className="mt-0.5 h-5 w-5 shrink-0" style={{ color: theme.accentColor }} />
            <div>
              <p className="text-base font-bold" style={{ color: theme.textPrimary }}>
                Agendar {orderType === 'DELIVERY' ? 'entrega' : 'retirada'}
              </p>
              <p className="mt-1 text-xs leading-relaxed" style={{ color: theme.textMuted }}>
                Encomendas para festa são feitas somente com agendamento. Escolha data e hora com
                antecedência mínima de {partyLeadLabel}.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold" style={{ color: theme.textPrimary }}>
                Data
              </span>
              <input
                type="date"
                value={scheduledDate}
                min={partyMinDate}
                onChange={(e) => onScheduledDateChange(e.target.value)}
                className="w-full rounded-xl border px-3 py-2.5 text-sm outline-none"
                style={inputStyle}
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold" style={{ color: theme.textPrimary }}>
                Hora
              </span>
              <input
                type="time"
                value={scheduledTime}
                min={partyMinTime}
                onChange={(e) => onScheduledTimeChange(e.target.value)}
                className="w-full rounded-xl border px-3 py-2.5 text-sm outline-none"
                style={inputStyle}
              />
            </label>
          </div>
          {!scheduleValid && (scheduledDate || scheduledTime) && (
            <p className="mt-2 text-xs text-red-500">
              Escolha data e hora dentro do horário de funcionamento, com pelo menos {partyLeadLabel}{' '}
              de antecedência.
            </p>
          )}
          {!scheduleValid && !scheduledDate && !scheduledTime && (
            <p className="mt-2 text-xs text-red-500">Informe a data e a hora do agendamento.</p>
          )}
          <p className="mt-3 text-xs leading-relaxed" style={{ color: theme.textMuted }}>
            <strong style={{ color: theme.textPrimary }}>Total do pedido: {partyUnits} unidades.</strong>
            {' '}
            Agendamentos só podem ser feitos dentro do horário de funcionamento da loja.
          </p>
        </div>
      )}

      {showScheduleOption && !isSalgateriaPartyOrder && (
        <div
          className="mb-4 rounded-2xl border p-4"
          style={{ borderColor: theme.cardBorder }}
        >
          <p className="mb-2 text-sm font-semibold" style={{ color: theme.textPrimary }}>
            Quando deseja receber?
          </p>
          <div className="mb-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onScheduledChange(false)}
              className="rounded-xl border px-3 py-2 text-xs font-semibold"
              style={scheduleBtnStyle(!isScheduled)}
            >
              O mais rápido possível
            </button>
            <button
              type="button"
              onClick={() => onScheduledChange(true)}
              className="rounded-xl border px-3 py-2 text-xs font-semibold"
              style={scheduleBtnStyle(isScheduled)}
            >
              Agendar pedido
            </button>
          </div>
          {isScheduled && (
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-semibold" style={{ color: theme.textPrimary }}>
                  Data
                </span>
                <input
                  type="date"
                  value={scheduledDate}
                  min={new Date().toISOString().split('T')[0]}
                  onChange={(e) => onScheduledDateChange(e.target.value)}
                  className="w-full rounded-xl border px-3 py-2.5 text-sm outline-none"
                  style={inputStyle}
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold" style={{ color: theme.textPrimary }}>
                  Hora
                </span>
                <input
                  type="time"
                  value={scheduledTime}
                  onChange={(e) => onScheduledTimeChange(e.target.value)}
                  className="w-full rounded-xl border px-3 py-2.5 text-sm outline-none"
                  style={inputStyle}
                />
              </label>
            </div>
          )}
          {!scheduleValid && isScheduled && (
            <p className="mt-2 text-xs text-red-500">Escolha uma data/hora futura.</p>
          )}
        </div>
      )}

      <div className="mb-4">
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

      <div className="space-y-2 pt-4 text-sm" style={{ borderTop: `1px solid ${theme.cardBorder}` }}>
        <p className="font-bold" style={{ color: theme.textPrimary }}>
          Resumo
        </p>
        <div className="flex justify-between" style={{ color: theme.textSecondary }}>
          <span>Subtotal</span>
          <span>{formatCurrency(subtotal)}</span>
        </div>
        {orderType === 'DELIVERY' && (
          <div className="flex justify-between" style={{ color: theme.textSecondary }}>
            <span>Taxa de entrega</span>
            {deliveryFeeWaived && zoneDeliveryFee > 0 ? (
              <span className="text-green-600">
                <s className="mr-1" style={{ color: theme.textMuted }}>
                  {formatCurrency(zoneDeliveryFee)}
                </s>
                Grátis
              </span>
            ) : (
              <span>{formatCurrency(deliveryFee)}</span>
            )}
          </div>
        )}
        {discount > 0 && (
          <div className="flex justify-between text-green-600">
            <span>Desconto</span>
            <span>-{formatCurrency(discount)}</span>
          </div>
        )}
        {loyaltyDiscount > 0 && (
          <div className="flex justify-between text-amber-600">
            <span>Recompensa fidelidade</span>
            <span>-{formatCurrency(loyaltyDiscount)}</span>
          </div>
        )}
        {cashbackDiscount > 0 && (
          <div className="flex justify-between text-emerald-600">
            <span>Cashback usado</span>
            <span>-{formatCurrency(cashbackDiscount)}</span>
          </div>
        )}
        <div
          className="flex justify-between pt-2 text-lg font-bold"
          style={{ color: theme.textPrimary }}
        >
          <span>{partialPaymentEnabled ? 'Total do pedido' : 'Total'}</span>
          <span>{formatCurrency(total)}</span>
        </div>
        {partialPaymentEnabled && (
          <>
            <div className="flex justify-between font-semibold" style={{ color: theme.textPrimary }}>
              <span>Entrada (50% agora)</span>
              <span>{formatCurrency(upfrontAmount)}</span>
            </div>
            <div className="flex justify-between" style={{ color: theme.textSecondary }}>
              <span>Saldo na entrega</span>
              <span>{formatCurrency(remainingAmount)}</span>
            </div>
          </>
        )}
      </div>

      {minOrder > 0 && total < minOrder && (
        <p className="mt-3 text-sm text-amber-600">Valor mínimo: {formatCurrency(minOrder)}</p>
      )}
    </>
  )
}

function SummaryRow({
  icon: Icon,
  title,
  children,
}: {
  icon: typeof Truck
  title: string
  children: React.ReactNode
}) {
  const theme = useCheckoutTheme()

  return (
    <div>
      <div className="mb-1 flex items-center gap-2 font-semibold" style={{ color: theme.textPrimary }}>
        <Icon className="h-4 w-4" style={{ color: theme.textMuted }} />
        {title}
      </div>
      {children}
    </div>
  )
}
