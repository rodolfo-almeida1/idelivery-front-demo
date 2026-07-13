'use client'

import { useEffect } from 'react'
import { startOrderAlertSoundBridge } from '@/lib/tenant/order-alert-sound-engine'

/** Inicia o motor global de alerta sonoro (uma instância por layout do tenant). */
export function OrderAlertSoundBridge() {
  useEffect(() => {
    startOrderAlertSoundBridge()
  }, [])
  return null
}
