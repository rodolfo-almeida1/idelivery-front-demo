'use client'

import { formatCurrency } from '@/lib/utils/format'
import { CheckoutShell } from '@/components/checkout/brendi/CheckoutShell'
import { CheckoutPrimaryButton } from '@/components/checkout/brendi/CheckoutPrimaryButton'
import { CheckoutCartStep } from '@/components/checkout/brendi/CheckoutCartStep'
import {
  CheckoutAddressStep,
  formatAddressFeeLabel,
  type SavedAddress,
} from '@/components/checkout/brendi/CheckoutAddressStep'
import { CheckoutPaymentStep, type CheckoutPaymentMethod } from '@/components/checkout/brendi/CheckoutPaymentStep'
import { CheckoutSummaryStep } from '@/components/checkout/brendi/CheckoutSummaryStep'
import { CheckoutChangeModal } from '@/components/checkout/brendi/CheckoutChangeModal'
import { CheckoutCityModal } from '@/components/checkout/brendi/CheckoutCityModal'
import { CheckoutAddressFormModal } from '@/components/checkout/brendi/CheckoutAddressFormModal'
import type { CheckoutMapPosition } from '@/components/checkout/brendi/CheckoutAddressMapPicker'
import type { ResolvedCheckoutAddress } from '@/components/checkout/brendi/CheckoutAddressMapPicker'
import { MercadoPagoCardBrickModal } from '@/components/checkout/MercadoPagoCardBrickModal'
import type { CartItem } from '@/hooks/useCart'
import { CheckoutThemeProvider, type PublicMenuTheme } from './CheckoutThemeContext'

const STEP_TITLES = ['Sua sacola', 'Endereço de entrega', 'Forma de pagamento', 'Resumo do pedido'] as const

const PAYMENT_LABELS: Record<CheckoutPaymentMethod, string> = {
  PIX: 'PIX',
  CASH: 'Dinheiro',
  CREDIT_CARD: 'Cartão de Crédito',
  DEBIT_CARD: 'Cartão de Débito',
}

export type CheckoutBrendiViewProps = {
  slug: string
  step: number
  theme: PublicMenuTheme
  cartItems: CartItem[]
  subtotal: number
  deliveryFee: number
  deliveryFeeWaived: boolean
  zoneDeliveryFee: number
  cartDiscount: number
  cartCouponCode: string | null
  total: number
  partialPaymentEnabled?: boolean
  upfrontAmount?: number
  remainingAmount?: number
  orderType: 'DELIVERY' | 'PICKUP'
  customerName: string
  customerPhone: string
  deliveryAddress: string
  deliveryNumber: string
  deliveryCity: string
  deliveryNeighborhood: string
  deliveryComplement: string
  deliveryReference: string
  addressNickname: string
  paymentMethod: CheckoutPaymentMethod
  cardCheckoutMode: 'online' | 'terminal'
  needsChange: boolean
  changeForInput: string
  notes: string
  isScheduled: boolean
  scheduledDate: string
  scheduledTime: string
  showScheduleOption: boolean
  checkoutAddressMapEnabled?: boolean
  scheduleValid: boolean
  minOrder: number
  canGoNext: boolean
  canSubmit: boolean
  submitting: boolean
  allowCardOnline: boolean
  allowCardTerminal: boolean
  savedAddress: SavedAddress | null
  selectedAddressId: string | null
  deliveryTimeLabel: string | null
  neighborhoodSuggestions: string[]
  loadingNeighborhoods: boolean
  zoneWarning: string | null
  cities: Array<{ city: string; state?: string; label: string }>
  addressFormOpen: boolean
  mapCenter: CheckoutMapPosition | null
  mapPosition: CheckoutMapPosition | null
  cityModalOpen: boolean
  changeModalOpen: boolean
  businessType?: string | null
  isSalgateriaPartyOrder?: boolean
  partyUnits?: number
  festaMinQuantity?: number
  partyMinLeadMinutes?: number
  cashbackDiscount?: number
  loyaltyDiscount?: number
  cashbackBlock?: React.ReactNode
  loyaltyBlock?: React.ReactNode
  lastOrderBlock?: React.ReactNode
  pixModalOpen: boolean
  pixPaymentData: { qrCode: string; qrCodeBase64: string; ticketUrl?: string | null } | null
  cardModalOpen: boolean
  cardOrderId: string | null
  cardPublicKey: string
  onStepBack: () => void
  onStepNext: () => void
  onSubmit: () => void
  onClearCart: () => void
  onUpdateCartQuantity: (index: number, delta: number) => void
  onRemoveCartItem: (index: number) => void
  onApplyCoupon: (code: string) => Promise<void>
  onRemoveCoupon: () => void
  onOrderTypeChange: (type: 'DELIVERY' | 'PICKUP') => void
  onCustomerNameChange: (v: string) => void
  onCustomerPhoneChange: (v: string) => void
  onCustomerPhoneBlur: () => void
  onSelectAddress: (id: string) => void
  onOpenAddAddress: () => void
  onOpenEditAddress: () => void
  onCloseAddressForm: () => void
  onMapResolved: (data: ResolvedCheckoutAddress, options?: { updateStreet?: boolean }) => void
  onSaveAddress: () => void
  onStreetChange: (v: string) => void
  onNumberChange: (v: string) => void
  onComplementChange: (v: string) => void
  onNeighborhoodChange: (v: string) => void
  onReferenceChange: (v: string) => void
  onNicknameChange: (v: string) => void
  onDefaultAddressChange: (v: boolean) => void
  addressIsDefault: boolean
  onOpenCityModal: () => void
  onCloseCityModal: () => void
  onSelectCity: (city: string, state?: string) => void
  onPaymentMethodChange: (method: CheckoutPaymentMethod, cardMode?: 'online' | 'terminal') => void
  onNeedsChangeChange: (v: boolean) => void
  onChangeForChange: (v: string) => void
  onCloseChangeModal: () => void
  onChangeModalContinue: () => void
  onNotesChange: (v: string) => void
  onScheduledChange: (v: boolean) => void
  onScheduledDateChange: (v: string) => void
  onScheduledTimeChange: (v: string) => void
  onClosePixModal: () => void
  onCopyPix: () => void
  onCloseCardModal: () => void
  onCardPaid: () => void
}

export function CheckoutBrendiView(props: CheckoutBrendiViewProps) {
  const {
    slug,
    step,
    theme,
    cartItems,
    subtotal,
    deliveryFee,
    deliveryFeeWaived,
    zoneDeliveryFee,
    cartDiscount,
    cartCouponCode,
    total,
    partialPaymentEnabled = false,
    upfrontAmount = 0,
    remainingAmount = 0,
    orderType,
    customerName,
    customerPhone,
    deliveryAddress,
    deliveryNumber,
    deliveryCity,
    deliveryNeighborhood,
    deliveryComplement,
    deliveryReference,
    addressNickname,
    paymentMethod,
    cardCheckoutMode,
    needsChange,
    changeForInput,
    notes,
    isScheduled,
    scheduledDate,
    scheduledTime,
    showScheduleOption,
    checkoutAddressMapEnabled = true,
    scheduleValid,
    minOrder,
    canGoNext,
    canSubmit,
    submitting,
    allowCardOnline,
    allowCardTerminal,
    savedAddress,
    selectedAddressId,
    deliveryTimeLabel,
    neighborhoodSuggestions,
    loadingNeighborhoods,
    zoneWarning,
    cities,
    addressFormOpen,
    mapCenter,
    mapPosition,
    cityModalOpen,
    changeModalOpen,
    businessType,
    isSalgateriaPartyOrder = false,
    partyUnits = 0,
    partyMinLeadMinutes = 30,
    cashbackDiscount = 0,
    loyaltyDiscount = 0,
    cashbackBlock,
    loyaltyBlock,
    lastOrderBlock,
    pixModalOpen,
    pixPaymentData,
    cardModalOpen,
    cardOrderId,
    cardPublicKey,
    onStepBack,
    onStepNext,
    onSubmit,
    onClearCart,
    onUpdateCartQuantity,
    onRemoveCartItem,
    onApplyCoupon,
    onRemoveCoupon,
    onOrderTypeChange,
    onCustomerNameChange,
    onCustomerPhoneChange,
    onCustomerPhoneBlur,
    onSelectAddress,
    onOpenAddAddress,
    onOpenEditAddress,
    onCloseAddressForm,
    onMapResolved,
    onSaveAddress,
    onStreetChange,
    onNumberChange,
    onComplementChange,
    onNeighborhoodChange,
    onReferenceChange,
    onNicknameChange,
    onDefaultAddressChange,
    addressIsDefault,
    onCloseCityModal,
    onSelectCity,
    onPaymentMethodChange,
    onNeedsChangeChange,
    onChangeForChange,
    onCloseChangeModal,
    onChangeModalContinue,
    onNotesChange,
    onScheduledChange,
    onScheduledDateChange,
    onScheduledTimeChange,
    onClosePixModal,
    onCopyPix,
    onCloseCardModal,
    onCardPaid,
  } = props

  const cityLabel = [
    deliveryNeighborhood,
    deliveryCity,
    cities.find((c) => c.city === deliveryCity)?.state,
  ]
    .filter(Boolean)
    .join(', ')

  const addressLines =
    orderType === 'DELIVERY'
      ? [
          [deliveryAddress, deliveryNumber].filter(Boolean).join(', '),
          deliveryComplement,
          deliveryNeighborhood,
          deliveryCity,
        ].filter((l) => l?.trim())
      : []

  const paymentLabel =
    paymentMethod === 'CREDIT_CARD' || paymentMethod === 'DEBIT_CARD'
      ? `${PAYMENT_LABELS[paymentMethod]} (${cardCheckoutMode === 'online' ? 'online' : 'na entrega'})`
      : PAYMENT_LABELS[paymentMethod]

  const changeLabel =
    paymentMethod === 'CASH'
      ? needsChange
        ? `Troco: ${formatCurrency(Math.max(0, Number(changeForInput || 0) - total))}`
        : 'Troco: R$ 0,00'
      : null

  const footerLabel =
    step === 1
      ? 'Continuar para Endereço'
      : step === 2
        ? 'Continuar para Pagamento'
        : step === 3
          ? 'Revisar Pedido'
          : submitting
            ? 'Enviando...'
            : 'Finalizar Pedido'

  const footerDisabled = step === 4 ? !canSubmit || submitting : !canGoNext

  const handleFooterClick = () => {
    if (step === 4) {
      onSubmit()
      return
    }
    onStepNext()
  }

  return (
    <CheckoutThemeProvider theme={theme}>
      <CheckoutShell
        slug={slug}
        title={STEP_TITLES[step - 1] ?? 'Checkout'}
        step={step}
        onBack={step > 1 ? onStepBack : undefined}
        footer={
          <CheckoutPrimaryButton disabled={footerDisabled} onClick={handleFooterClick}>
            {footerLabel}
          </CheckoutPrimaryButton>
        }
      >
        {step === 1 && (
          <CheckoutCartStep
            items={cartItems}
            subtotal={subtotal}
            deliveryFeeLabel="(a ser calculado)"
            total={Math.max(0, subtotal - cartDiscount)}
            couponCode={cartCouponCode}
            discount={cartDiscount}
            slug={slug}
            onClear={onClearCart}
            onUpdateQuantity={onUpdateCartQuantity}
            onRemove={onRemoveCartItem}
            onApplyCoupon={onApplyCoupon}
            onRemoveCoupon={onRemoveCoupon}
          />
        )}

        {step === 2 && (
          <CheckoutAddressStep
            orderType={orderType}
            onOrderTypeChange={onOrderTypeChange}
            customerName={customerName}
            customerPhone={customerPhone}
            onCustomerNameChange={onCustomerNameChange}
            onCustomerPhoneChange={onCustomerPhoneChange}
            onCustomerPhoneBlur={onCustomerPhoneBlur}
            savedAddress={savedAddress}
            selectedAddressId={selectedAddressId}
            onSelectAddress={onSelectAddress}
            onAddAddress={onOpenAddAddress}
            onEditAddress={onOpenEditAddress}
            deliveryTimeLabel={deliveryTimeLabel}
            deliveryFeeLabel={
              orderType === 'DELIVERY'
                ? formatAddressFeeLabel(deliveryFee, deliveryFeeWaived, zoneDeliveryFee)
                : null
            }
            showDeliverySection
            checkoutAddressMapEnabled={checkoutAddressMapEnabled}
            lastOrderBlock={lastOrderBlock}
            cashbackBlock={cashbackBlock}
            loyaltyBlock={loyaltyBlock}
          />
        )}

        {step === 3 && (
          <CheckoutPaymentStep
            paymentMethod={paymentMethod}
            onPaymentMethodChange={onPaymentMethodChange}
            allowCardOnline={allowCardOnline}
            allowCardTerminal={allowCardTerminal}
            cardCheckoutMode={cardCheckoutMode}
            cashbackBlock={cashbackBlock}
          />
        )}

        {step === 4 && (
          <CheckoutSummaryStep
            orderType={orderType}
            addressLines={addressLines}
            deliveryTimeLabel={deliveryTimeLabel}
            paymentLabel={paymentLabel}
            changeLabel={changeLabel}
            items={cartItems}
            subtotal={subtotal}
            deliveryFee={deliveryFee}
            deliveryFeeWaived={deliveryFeeWaived}
            zoneDeliveryFee={zoneDeliveryFee}
            discount={cartDiscount}
            cashbackDiscount={cashbackDiscount}
            loyaltyDiscount={loyaltyDiscount}
            total={total}
            partialPaymentEnabled={partialPaymentEnabled}
            upfrontAmount={upfrontAmount}
            remainingAmount={remainingAmount}
            notes={notes}
            onNotesChange={onNotesChange}
            businessType={businessType}
            isSalgateriaPartyOrder={isSalgateriaPartyOrder}
            partyUnits={partyUnits}
            partyMinLeadMinutes={partyMinLeadMinutes}
            showScheduleOption={showScheduleOption}
            isScheduled={isScheduled}
            onScheduledChange={onScheduledChange}
            scheduledDate={scheduledDate}
            scheduledTime={scheduledTime}
            onScheduledDateChange={onScheduledDateChange}
            onScheduledTimeChange={onScheduledTimeChange}
            scheduleValid={scheduleValid}
            minOrder={minOrder}
          />
        )}
      </CheckoutShell>

      <CheckoutCityModal
        open={cityModalOpen}
        onClose={onCloseCityModal}
        cities={cities}
        onSelect={onSelectCity}
      />

      <CheckoutAddressFormModal
        open={addressFormOpen}
        onClose={onCloseAddressForm}
        cityLabel={cityLabel || deliveryCity || 'Sua cidade'}
        deliveryCity={deliveryCity}
        mapCenter={mapCenter}
        mapPosition={mapPosition}
        onMapResolved={onMapResolved}
        street={deliveryAddress}
        number={deliveryNumber}
        complement={deliveryComplement}
        neighborhood={deliveryNeighborhood}
        reference={deliveryReference}
        nickname={addressNickname}
        isDefault={addressIsDefault}
        neighborhoodSuggestions={neighborhoodSuggestions}
        loadingNeighborhoods={loadingNeighborhoods}
        onStreetChange={onStreetChange}
        onNumberChange={onNumberChange}
        onComplementChange={onComplementChange}
        onNeighborhoodChange={onNeighborhoodChange}
        onReferenceChange={onReferenceChange}
        onNicknameChange={onNicknameChange}
        onDefaultChange={onDefaultAddressChange}
        onSave={onSaveAddress}
        zoneWarning={zoneWarning}
        checkoutAddressMapEnabled={checkoutAddressMapEnabled}
      />

      <CheckoutChangeModal
        open={changeModalOpen}
        onClose={onCloseChangeModal}
        total={total}
        changeFor={changeForInput}
        onChangeForChange={onChangeForChange}
        needsChange={needsChange}
        onNeedsChangeChange={onNeedsChangeChange}
        onContinue={onChangeModalContinue}
      />

      {pixModalOpen && pixPaymentData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div
            className="w-full max-w-md rounded-3xl p-5 shadow-2xl"
            style={{ backgroundColor: theme.cardBg }}
          >
            <h3 className="text-lg font-bold" style={{ color: theme.textPrimary }}>
              Pague com PIX
            </h3>
            <p className="mt-1 text-sm" style={{ color: theme.textSecondary }}>
              Escaneie o QR Code ou copie o código PIX abaixo.
            </p>
            <div className="mt-4 flex justify-center">
              <img
                src={`data:image/png;base64,${pixPaymentData.qrCodeBase64}`}
                alt="QR Code PIX"
                className="h-56 w-56 rounded-xl border bg-white p-2"
                style={{ borderColor: theme.cardBorder }}
              />
            </div>
            <textarea
              readOnly
              value={pixPaymentData.qrCode}
              className="mt-4 h-28 w-full rounded-xl border p-3 text-xs outline-none"
              style={{
                borderColor: theme.inputBorder,
                backgroundColor: theme.surfaceMuted,
                color: theme.textPrimary,
              }}
            />
            <div className="mt-3 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={onCopyPix}
                className="min-h-[44px] rounded-2xl font-semibold text-white"
                style={{ backgroundColor: theme.accentColor }}
              >
                Copiar código
              </button>
              <button
                type="button"
                onClick={onClosePixModal}
                className="min-h-[44px] rounded-2xl border font-semibold"
                style={{
                  borderColor: theme.inputBorder,
                  color: theme.textPrimary,
                }}
              >
                Ver meus pedidos
              </button>
            </div>
          </div>
        </div>
      )}

      {cardModalOpen && cardOrderId && cardPublicKey && (
        <MercadoPagoCardBrickModal
          open={cardModalOpen}
          onClose={onCloseCardModal}
          publicKey={cardPublicKey}
          amount={total}
          orderId={cardOrderId}
          paymentMethod={paymentMethod === 'DEBIT_CARD' ? 'DEBIT_CARD' : 'CREDIT_CARD'}
          onPaid={onCardPaid}
        />
      )}
    </CheckoutThemeProvider>
  )
}
