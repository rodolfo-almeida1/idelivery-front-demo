'use client'

import { CalendarClock, ShoppingBag, Truck } from 'lucide-react'
import {
  formatPartyLeadMinutes,
  partyScheduleMinDateYmd,
  partyScheduleMinTimeForDate,
} from '@/lib/salgateria/party-schedule'
import { useCheckoutTheme } from './CheckoutThemeContext'

const inputClass = 'w-full rounded-xl border px-4 py-2.5 text-sm outline-none'

type Props = {
  step: number
  orderType: 'DELIVERY' | 'PICKUP'
  onOrderTypeChange: (type: 'DELIVERY' | 'PICKUP') => void
  customerName: string
  customerPhone: string
  onCustomerNameChange: (v: string) => void
  onCustomerPhoneChange: (v: string) => void
  onCustomerPhoneBlur?: () => void
  scheduledDate: string
  scheduledTime: string
  onScheduledDateChange: (v: string) => void
  onScheduledTimeChange: (v: string) => void
  scheduleValid: boolean
  partyMinLeadMinutes: number
  partyUnits: number
}

export function CheckoutPartyStepContactSchedule({
  step,
  orderType,
  onOrderTypeChange,
  customerName,
  customerPhone,
  onCustomerNameChange,
  onCustomerPhoneChange,
  onCustomerPhoneBlur,
  scheduledDate,
  scheduledTime,
  onScheduledDateChange,
  onScheduledTimeChange,
  scheduleValid,
  partyMinLeadMinutes,
  partyUnits,
}: Props) {
  const theme = useCheckoutTheme()
  const partyMinDate = partyScheduleMinDateYmd()
  const partyMinTime = partyScheduleMinTimeForDate(scheduledDate, partyMinLeadMinutes)
  const partyLeadLabel = formatPartyLeadMinutes(partyMinLeadMinutes)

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
        className="mb-5 rounded-2xl border p-3 text-xs leading-relaxed"
        style={{ borderColor: theme.cardBorder, color: theme.textSecondary }}
      >
        Informe seus dados e quando deseja retirar ou receber a encomenda. O pagamento fica na última
        etapa.
      </div>

      <div className="mb-5 space-y-3">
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
            style={inputStyle}
          />
        </div>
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
            style={inputStyle}
          />
        </div>
      </div>

      <p className="mb-3 text-sm font-semibold" style={{ color: theme.textPrimary }}>
        Como deseja receber?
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

      <div
        className="rounded-2xl border p-4"
        style={{ borderColor: theme.cardBorder, backgroundColor: theme.inputBg }}
      >
        <div className="mb-4 flex items-start gap-3">
          <CalendarClock className="mt-0.5 h-5 w-5 shrink-0" style={{ color: theme.accentColor }} />
          <div>
            <p className="text-base font-bold" style={{ color: theme.textPrimary }}>
              Agendar {orderType === 'DELIVERY' ? 'entrega' : 'retirada'}
            </p>
            <p className="mt-1 text-xs leading-relaxed" style={{ color: theme.textMuted }}>
              Encomendas em atacado são feitas somente com agendamento. Antecedência mínima de{' '}
              {partyLeadLabel}.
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
        {!scheduleValid && (scheduledDate || scheduledTime) ? (
          <p className="mt-2 text-xs text-red-500">
            Escolha data e hora dentro do horário de funcionamento, com pelo menos {partyLeadLabel} de
            antecedência.
          </p>
        ) : null}
        {!scheduleValid && !scheduledDate && !scheduledTime ? (
          <p className="mt-2 text-xs text-red-500">Informe a data e a hora do agendamento.</p>
        ) : null}
        <p className="mt-3 text-xs leading-relaxed" style={{ color: theme.textMuted }}>
          <strong style={{ color: theme.textPrimary }}>Total do pedido: {partyUnits} unidades.</strong>
          {' '}
          Agendamentos só podem ser feitos dentro do horário de funcionamento da loja.
        </p>
      </div>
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
