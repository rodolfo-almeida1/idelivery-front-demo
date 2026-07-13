import {
  hasCapability,
  minimumTierForCapability,
  type ResolvedPlanCapabilities,
} from '@/lib/subscriptions/plan-capabilities'
import { PlanUpgradeRequiredError } from '@/lib/subscriptions/tenant-capabilities'

const PRESENCIAL_MODULE_KEYS = [
  'presencialEnabled',
  'presencialModoBalcao',
  'presencialEnviarCozinha',
  'presencialImprimirComanda',
  'presencialQrExigeMesaAberta',
  'presencialQrEnviaCozinhaAutomatico',
  'presencialQrEnvioCozinhaPorCategoria',
  'presencialQrEnviaBarAutomatico',
  'presencialQrPermitePersonalizar',
  'presencialBarEnabled',
] as const

const GARCOM_SETTING_KEYS = [
  'presencialGarcomEnabled',
  'presencialGarcomEnviarCozinha',
  'presencialGarcomNotificarPainel',
  'presencialGarcomEnviarBar',
] as const

/** Bloqueia ativação de flags presencial/garçom sem capability do plano. */
export function guardPresencialSettingsUpdate(
  caps: ResolvedPlanCapabilities,
  data: Record<string, unknown>
): void {
  if (caps.isLegacyUnrestricted) return

  if (
    !hasCapability(caps, 'presencial') &&
    PRESENCIAL_MODULE_KEYS.some((key) => data[key] === true)
  ) {
    throw new PlanUpgradeRequiredError('presencial', minimumTierForCapability('presencial'))
  }

  if (
    !hasCapability(caps, 'garcomApp') &&
    GARCOM_SETTING_KEYS.some((key) => data[key] === true)
  ) {
    throw new PlanUpgradeRequiredError('garcomApp', minimumTierForCapability('garcomApp'))
  }
}
