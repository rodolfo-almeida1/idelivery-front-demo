'use client'

import { Palette } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTenantSettings } from '@/hooks/useTenantSettings'

export default function SettingsAparenciaPage() {
  const { settings, loading } = useTenantSettings()

  if (loading || !settings) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-8 text-center">
        <p className="text-gray-500 dark:text-gray-400">Carregando...</p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl border border-gray-100 dark:border-gray-700 p-12 text-center space-y-6">
        <div className="w-24 h-24 bg-blue-100 dark:bg-blue-900/20 rounded-full flex items-center justify-center mx-auto">
          <Palette className="h-12 w-12 text-blue-600" />
        </div>
        
        <div className="max-w-md mx-auto space-y-2">
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Nova Central de Estilo</h2>
          <p className="text-gray-500 dark:text-gray-400">
            As configurações de aparência foram movidas para uma ferramenta muito mais poderosa com pré-visualização em tempo real.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4">
          <Button 
            onClick={() => window.location.href = '/menu/personalizar'} 
            className="bg-blue-600 hover:bg-blue-700 h-12 px-8 text-lg font-semibold shadow-lg shadow-blue-200 dark:shadow-none transition-all hover:scale-105"
          >
            Acessar Nova Central
          </Button>
        </div>

        <div className="pt-8 border-t border-gray-100 dark:border-gray-700">
          <p className="text-sm text-gray-400">
            Dica: Você também pode acessar esta página pelo menu lateral em <span className="font-semibold text-gray-600 dark:text-gray-300">Cardápio &gt; Personalizar Cardápio</span>.
          </p>
        </div>
      </div>
    </div>
  )
}
