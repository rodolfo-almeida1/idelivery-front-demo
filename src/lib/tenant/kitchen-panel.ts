import { requiresKitchen } from '@/lib/workflows/business-workflows'

export type TenantKitchenFlags = {
  businessType?: string | null
  kitchenEnabled?: boolean | null
  presencialEnviarCozinha?: boolean
  presencialBarEnabled?: boolean
}

/** Painel / rota /kitchen disponível para este tenant. */
export function isTenantKitchenPanelEnabled(input: TenantKitchenFlags): boolean {
  if (input.kitchenEnabled === false) return false
  if (input.presencialEnviarCozinha || input.presencialBarEnabled) return true
  if (input.kitchenEnabled === true) return true
  return requiresKitchen(input.businessType ?? null)
}

/** Envio de itens do salão/garçom para KDS (cozinha/copa). */
export function canTenantSendSalaoPrep(input: TenantKitchenFlags): boolean {
  return isTenantKitchenPanelEnabled(input)
}
