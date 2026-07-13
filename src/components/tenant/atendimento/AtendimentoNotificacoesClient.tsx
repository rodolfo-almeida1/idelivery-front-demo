'use client'

import { useEffect, useState } from 'react'
import { StoreFormSwitch } from '@/components/tenant/store-admin/StoreFormSwitch'
import { TenantPanelSettingRow } from '@/components/tenant/tenant-panel/TenantPanelSettingRow'
import { TenantPanelSectionCard } from '@/components/tenant/tenant-panel/TenantPanelSectionCard'
import { Bell, Volume2 } from 'lucide-react'

const ORDER_SOUND_KEY = 'orderAlertSoundEnabled'
const HANDOFF_SOUND_KEY = 'idelivery-whatsapp-inbox-sound-enabled'

export function AtendimentoNotificacoesClient() {
  const [orderSound, setOrderSound] = useState(true)
  const [handoffSound, setHandoffSound] = useState(true)

  useEffect(() => {
    if (typeof window === 'undefined') return
    setOrderSound(localStorage.getItem(ORDER_SOUND_KEY) !== 'false')
    setHandoffSound(localStorage.getItem(HANDOFF_SOUND_KEY) !== 'false')
  }, [])

  const toggle = (key: string, value: boolean, setter: (v: boolean) => void) => {
    setter(value)
    if (typeof window !== 'undefined') {
      localStorage.setItem(key, value ? 'true' : 'false')
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-gray-900 dark:text-white">Notificações</h2>
        <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
          Alertas sonoros e avisos no painel durante o atendimento WhatsApp.
        </p>
      </div>

      <TenantPanelSectionCard>
        <TenantPanelSettingRow
          label={
            <span className="flex items-center gap-2">
              <Volume2 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              Som de novo pedido
            </span>
          }
          description="Toca no Gestor de pedidos quando chega pedido pendente."
          control={
            <StoreFormSwitch
              id="order-sound"
              checked={orderSound}
              onChange={(v) => toggle(ORDER_SOUND_KEY, v, setOrderSound)}
              aria-label="Som de novo pedido"
            />
          }
        />
        <div className="mt-3">
          <TenantPanelSettingRow
            label={
              <span className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                Alerta de atendimento humano
              </span>
            }
            description="Banner no topo quando um cliente pede para falar com atendente."
            control={
              <StoreFormSwitch
                id="handoff-sound"
                checked={handoffSound}
                onChange={(v) => toggle(HANDOFF_SOUND_KEY, v, setHandoffSound)}
                aria-label="Alerta de atendimento humano"
              />
            }
          />
        </div>
      </TenantPanelSectionCard>

      <p className="text-xs text-gray-500">
        O sino no menu lateral mostra avisos gerais da plataforma. Pedidos ao vivo: use o Gestor de pedidos.
      </p>
    </div>
  )
}
