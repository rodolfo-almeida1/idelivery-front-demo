'use client'

import { createContext, useContext } from 'react'

import type { PrintDevice } from '@/lib/print/printer-devices'

export type TenantPrintPrefsValue = {
  businessType: string | null
  kitchenEnabled: boolean
  kitchenMode: string | null
  printOnKitchen: boolean
  printOnConfirm: boolean
  printChannel: 'computer' | 'mobile'
  printDevices: PrintDevice[]
  printAssistantEnabled: boolean
  thermalPrinterEnabled: boolean
  thermalPrinterIP: string | null
  thermalPaperWidth: number
  kitchenThermalPrinterEnabled: boolean
  kitchenThermalPrinterIP: string | null
}

const TenantPrintPrefsContext = createContext<TenantPrintPrefsValue | null>(null)

export function TenantPrintPrefsProvider({
  value,
  children,
}: {
  value: TenantPrintPrefsValue
  children: React.ReactNode
}) {
  return <TenantPrintPrefsContext.Provider value={value}>{children}</TenantPrintPrefsContext.Provider>
}

export function useTenantPrintPrefs(): TenantPrintPrefsValue {
  const ctx = useContext(TenantPrintPrefsContext)
  if (!ctx) {
    return {
      businessType: null,
      kitchenEnabled: true,
      kitchenMode: 'dashboard',
      printOnKitchen: false,
      printOnConfirm: false,
      printChannel: 'computer',
      printDevices: [],
      printAssistantEnabled: false,
      thermalPrinterEnabled: false,
      thermalPrinterIP: null,
      thermalPaperWidth: 80,
      kitchenThermalPrinterEnabled: false,
      kitchenThermalPrinterIP: null,
    }
  }
  return ctx
}
