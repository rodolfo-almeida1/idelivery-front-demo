/** Campos do tenant expostos ao app garçom (login + /me). */
export type WaiterTenantApiPayload = {
  slug: string
  name: string
  presencialModoBalcao: boolean
  presencialEnviarCozinha: boolean
  presencialBarEnabled: boolean
  presencialGarcomEnviarCozinha: boolean
  presencialGarcomEnviarBar: boolean
  presencialGarcomNotificarPainel: boolean
  presencialImprimirComanda: boolean
}

type TenantRow = {
  slug: string
  name: string
  presencialModoBalcao: boolean
  presencialEnviarCozinha: boolean
  presencialBarEnabled?: boolean
  presencialGarcomEnviarCozinha: boolean
  presencialGarcomEnviarBar?: boolean
  presencialGarcomNotificarPainel: boolean
  presencialImprimirComanda?: boolean
}

export function waiterTenantApiPayload(tenant: TenantRow): WaiterTenantApiPayload {
  return {
    slug: tenant.slug,
    name: tenant.name,
    presencialModoBalcao: tenant.presencialModoBalcao,
    presencialEnviarCozinha: tenant.presencialEnviarCozinha,
    presencialBarEnabled: Boolean(tenant.presencialBarEnabled),
    presencialGarcomEnviarCozinha: tenant.presencialGarcomEnviarCozinha,
    presencialGarcomEnviarBar: Boolean(tenant.presencialGarcomEnviarBar),
    presencialGarcomNotificarPainel: tenant.presencialGarcomNotificarPainel,
    presencialImprimirComanda: Boolean(tenant.presencialImprimirComanda),
  }
}
