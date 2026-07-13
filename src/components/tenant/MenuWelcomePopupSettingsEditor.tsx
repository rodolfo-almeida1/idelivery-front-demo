'use client'

import { useMemo } from 'react'
import { Sparkles } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PromotionProductPicker } from '@/components/tenant/PromotionProductPicker'
import {
  DEFAULT_MENU_WELCOME_POPUP,
  type MenuWelcomePopupSettings,
} from '@/lib/menu/menu-welcome-popup'

type Props = {
  value: MenuWelcomePopupSettings
  onChange: (next: MenuWelcomePopupSettings) => void
}

export function MenuWelcomePopupSettingsEditor({ value, onChange }: Props) {
  const settings = useMemo(() => ({ ...DEFAULT_MENU_WELCOME_POPUP, ...value }), [value])

  const patch = (partial: Partial<MenuWelcomePopupSettings>) => {
    onChange({ ...settings, ...partial })
  }

  return (
    <div className="space-y-5">
      <div>
        <h3 className="font-semibold text-lg flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-orange-500" /> Pop-up de ofertas
        </h3>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Ao abrir o cardápio, o cliente vê um pop-up com os produtos que você escolher, em
          carrossel — estilo &quot;Ofertas imperdíveis&quot;. Aparece uma vez por visita.
        </p>
      </div>

      <label className="flex items-start gap-3 cursor-pointer">
        <input
          type="checkbox"
          checked={settings.enabled}
          onChange={(e) => patch({ enabled: e.target.checked })}
          className="mt-1 h-5 w-5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
        />
        <span>
          <span className="font-medium block">Ativar pop-up ao abrir o cardápio</span>
          <span className="text-sm text-gray-500 dark:text-gray-400">
            Recomendado escolher de 1 a 6 produtos em promoção ou destaque.
          </span>
        </span>
      </label>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="popup-title">Título</Label>
          <Input
            id="popup-title"
            className="mt-1.5"
            value={settings.title}
            onChange={(e) => patch({ title: e.target.value })}
            placeholder="Ofertas Imperdíveis"
            maxLength={80}
          />
        </div>
        <div>
          <Label htmlFor="popup-subtitle">Subtítulo</Label>
          <Input
            id="popup-subtitle"
            className="mt-1.5"
            value={settings.subtitle}
            onChange={(e) => patch({ subtitle: e.target.value })}
            placeholder="Confira o que separamos para você!"
            maxLength={160}
          />
        </div>
      </div>

      <div>
        <Label>Produtos no carrossel</Label>
        <p className="mt-1 mb-3 text-xs text-gray-500 dark:text-gray-400">
          Clique para incluir ou remover. A ordem de seleção é a ordem no carrossel.
        </p>
        <PromotionProductPicker
          selectedIds={settings.productIds}
          onChange={(productIds) => patch({ productIds })}
        />
      </div>
    </div>
  )
}
