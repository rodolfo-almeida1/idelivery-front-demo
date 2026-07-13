/** localStorage: telefone do cliente por loja (cardápio/checkout). */
export const CUSTOMER_PHONE_STORAGE_PREFIX = 'idelivery-customer-phone-'

/** localStorage: nome do cliente por loja (cardápio/checkout). */
export const CUSTOMER_NAME_STORAGE_PREFIX = 'idelivery-customer-name-'

/** sessionStorage: backup quando o app não persiste localStorage (ITP / modo privado). */
export const SESSION_WA_PREFIX = 'idelivery-session-wa-'

export function customerPhoneStorageKey(slug: string): string {
  return `${CUSTOMER_PHONE_STORAGE_PREFIX}${slug}`
}

export function customerNameStorageKey(slug: string): string {
  return `${CUSTOMER_NAME_STORAGE_PREFIX}${slug}`
}

export function sessionWaKey(slug: string): string {
  return `${SESSION_WA_PREFIX}${slug}`
}

/** localStorage: UUID do dispositivo (verificação OTP aba Promos). */
export const MENU_DEVICE_ID_PREFIX = 'idelivery-menu-device-id-'

/** localStorage: JWT de sessão fidelidade/cashback (aba Promos). */
export const MENU_LOYALTY_SESSION_PREFIX = 'idelivery-menu-loyalty-session-'

export function menuDeviceIdKey(slug: string): string {
  return `${MENU_DEVICE_ID_PREFIX}${slug}`
}

export function menuLoyaltySessionKey(slug: string): string {
  return `${MENU_LOYALTY_SESSION_PREFIX}${slug}`
}

/** sessionStorage: marcar resgate de recompensa fidelidade no próximo checkout. */
export const MENU_REDEEM_LOYALTY_FLAG_PREFIX = 'idelivery-menu-redeem-loyalty-'

export function menuRedeemLoyaltyFlagKey(slug: string): string {
  return `${MENU_REDEEM_LOYALTY_FLAG_PREFIX}${slug}`
}

/** localStorage: modo comercial escolhido no cardápio da salgateria. */
export const SALGATERIA_ORDER_MODE_PREFIX = 'idelivery-salgateria-order-mode-'

export type SalgateriaOrderMode = 'RETAIL' | 'PARTY_PREORDER'

export function salgateriaOrderModeKey(slug: string): string {
  return `${SALGATERIA_ORDER_MODE_PREFIX}${slug}`
}
