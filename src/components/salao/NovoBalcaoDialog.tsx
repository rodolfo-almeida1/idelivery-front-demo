'use client'

import { useEffect, useState } from 'react'
import { Loader2, ShoppingBag } from 'lucide-react'
import { SalaoModal } from '@/components/salao/SalaoModal'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

type Props = {
  open: boolean
  onClose: () => void
  defaultLabel: string
  onConfirm: (label: string) => void | Promise<void>
  loading?: boolean
}

export function NovoBalcaoDialog({
  open,
  onClose,
  defaultLabel,
  onConfirm,
  loading,
}: Props) {
  const [label, setLabel] = useState(defaultLabel)

  useEffect(() => {
    if (open) setLabel(defaultLabel)
  }, [open, defaultLabel])

  const submit = () => {
    void onConfirm(label.trim() || defaultLabel)
  }

  return (
    <SalaoModal
      open={open}
      onClose={onClose}
      title="Nova venda no balcão"
      subtitle="Dê um nome para identificar a comanda (cliente ou número)."
    >
      <div className="space-y-4">
        <div>
          <label className="text-xs font-semibold text-gray-600 dark:text-gray-400 mb-1.5 block">
            Nome da comanda
          </label>
          <Input
            value={label}
            onChange={(e) => setLabel(e.target.value.slice(0, 80))}
            placeholder="Ex.: João, Balcão 2"
            autoFocus
            onKeyDown={(e) => {
              if (e.key === 'Enter') submit()
            }}
          />
        </div>
        <div className="flex gap-2 justify-end">
          <Button type="button" variant="outline" onClick={onClose} disabled={loading}>
            Cancelar
          </Button>
          <Button
            type="button"
            className="bg-sky-600 hover:bg-sky-700"
            onClick={submit}
            disabled={loading}
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <ShoppingBag className="h-4 w-4 mr-2" />}
            Abrir comanda
          </Button>
        </div>
      </div>
    </SalaoModal>
  )
}
