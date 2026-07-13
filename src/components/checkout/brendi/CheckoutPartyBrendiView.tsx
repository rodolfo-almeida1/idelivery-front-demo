'use client'

import { CheckoutShell } from '@/components/checkout/brendi/CheckoutShell'
import { CheckoutPrimaryButton } from '@/components/checkout/brendi/CheckoutPrimaryButton'
import {
  CheckoutAddressStep,
  formatAddressFeeLabel,
  type SavedAddress,
} from '@/components/checkout/brendi/CheckoutAddressStep'
import { CheckoutPartyStepContactSchedule } from '@/components/checkout/brendi/CheckoutPartyStepContactSchedule'
import { CheckoutPartyStepReviewPay } from '@/components/checkout/brendi/CheckoutPartyStepReviewPay'
import { CheckoutChangeModal } from '@/components/checkout/brendi/CheckoutChangeModal'
import { CheckoutCityModal } from '@/components/checkout/brendi/CheckoutCityModal'
import { CheckoutAddressFormModal } from '@/components/checkout/brendi/CheckoutAddressFormModal'
import type { CheckoutMapPosition } from '@/components/checkout/brendi/CheckoutAddressMapPicker'
import type { ResolvedCheckoutAddress } from '@/components/checkout/brendi/CheckoutAddressMapPicker'
import { MercadoPagoCardBrickModal } from '@/components/checkout/MercadoPagoCardBrickModal'
import type { CheckoutBrendiViewProps } from '@/components/checkout/brendi/CheckoutBrendiView'
import { CheckoutThemeProvider } from './CheckoutThemeContext'

const STEP_TITLES = ['Dados e agendamento', 'Entrega ou retirada', 'Revisão e pagamento'] as const

export function CheckoutPartyBrendiView(props: CheckoutBrendiViewProps) {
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
    scheduledDate,
    scheduledTime,
    checkoutAddressMapEnabled = true,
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
    partyUnits = 0,
    partyMinLeadMinutes = 30,
    festaMinQuantity = 30,
    scheduleValid,
    pixModalOpen,
    pixPaymentData,
    cardModalOpen,
    cardOrderId,
    cardPublicKey,
    onStepBack,
    onStepNext,
    onSubmit,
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
    onScheduledDateChange,
    onScheduledTimeChange,
    onClosePixModal,
    onCopyPix,
    onCloseCardModal,
    onCardPaid,
    onUpdateCartQuantity,
    onRemoveCartItem,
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

  const footerLabel =
    step === 1
      ? 'Continuar para entrega'
      : step === 2
        ? 'Revisar e pagar'
        : submitting
          ? 'Enviando...'
          : 'Finalizar encomenda'

  const footerDisabled = step === 3 ? !canSubmit || submitting : !canGoNext

  const handleFooterClick = () => {
    if (step === 3) {
      if (paymentMethod === 'CASH') {
        onStepNext()
        return
      }
      onSubmit()
      return
    }
    onStepNext()
  }

  return (
    <CheckoutThemeProvider theme={theme}>
      <CheckoutShell
        slug={slug}
        title={STEP_TITLES[step - 1] ?? 'Encomenda'}
        step={step}
        totalSteps={3}
        onBack={step > 1 ? onStepBack : undefined}
        footer={
          <CheckoutPrimaryButton disabled={footerDisabled} onClick={handleFooterClick}>
            {footerLabel}
          </CheckoutPrimaryButton>
        }
      >
        {step === 1 && (
          <CheckoutPartyStepContactSchedule
            step={step}
            orderType={orderType}
            onOrderTypeChange={onOrderTypeChange}
            customerName={customerName}
            customerPhone={customerPhone}
            onCustomerNameChange={onCustomerNameChange}
            onCustomerPhoneChange={onCustomerPhoneChange}
            onCustomerPhoneBlur={onCustomerPhoneBlur}
            scheduledDate={scheduledDate}
            scheduledTime={scheduledTime}
            onScheduledDateChange={onScheduledDateChange}
            onScheduledTimeChange={onScheduledTimeChange}
            scheduleValid={scheduleValid}
            partyMinLeadMinutes={partyMinLeadMinutes}
            partyUnits={partyUnits}
          />
        )}

        {step === 2 && (
          <>
            <p className="mb-4 text-xs font-semibold" style={{ color: theme.textMuted }}>
              Etapa {step} de 3
            </p>
            <CheckoutAddressStep
              orderType={orderType}
              onOrderTypeChange={onOrderTypeChange}
              customerName={customerName}
              customerPhone={customerPhone}
              onCustomerNameChange={onCustomerNameChange}
              onCustomerPhoneChange={onCustomerPhoneChange}
              hideContactFields
              hideOrderTypeToggle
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
            />
          </>
        )}

        {step === 3 && (
          <CheckoutPartyStepReviewPay
            step={step}
            slug={slug}
            orderType={orderType}
            customerName={customerName}
            customerPhone={customerPhone}
            addressLines={addressLines}
            scheduledDate={scheduledDate}
            scheduledTime={scheduledTime}
            items={cartItems}
            subtotal={subtotal}
            deliveryFee={deliveryFee}
            deliveryFeeWaived={deliveryFeeWaived}
            zoneDeliveryFee={zoneDeliveryFee}
            discount={cartDiscount}
            total={total}
            partialPaymentEnabled={partialPaymentEnabled}
            upfrontAmount={upfrontAmount}
            remainingAmount={remainingAmount}
            paymentMethod={paymentMethod}
            onPaymentMethodChange={onPaymentMethodChange}
            allowCardOnline={allowCardOnline}
            allowCardTerminal={allowCardTerminal}
            cardCheckoutMode={cardCheckoutMode}
            notes={notes}
            onNotesChange={onNotesChange}
            onUpdateQuantity={onUpdateCartQuantity}
            onRemoveItem={onRemoveCartItem}
            businessType={businessType}
            partyUnits={partyUnits}
            festaMinQuantity={festaMinQuantity}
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
        total={partialPaymentEnabled ? upfrontAmount : total}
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
          amount={partialPaymentEnabled ? upfrontAmount : total}
          orderId={cardOrderId}
          paymentMethod={paymentMethod === 'DEBIT_CARD' ? 'DEBIT_CARD' : 'CREDIT_CARD'}
          onPaid={onCardPaid}
        />
      )}
    </CheckoutThemeProvider>
  )
}
