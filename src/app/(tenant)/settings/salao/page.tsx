import { SalaoSettingsClient } from '@/components/tenant/salao/SalaoSettingsClient'
import { ServerPlanGate } from '@/components/tenant/ServerPlanGate'

export default function SettingsSalaoPage() {
  return (
    <ServerPlanGate
      feature="presencial"
      title="Configurações do salão"
      description="Mesas, comandas, QR na mesa e app garçom estão disponíveis no plano Master."
    >
      <SalaoSettingsClient />
    </ServerPlanGate>
  )
}
