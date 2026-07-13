'use client'

import { useCallback, useMemo, useRef, useState } from 'react'
import { Grid3X3, Loader2, Save } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { toast } from '@/hooks/useToast'
import {
  clampLayoutPercent,
  defaultMesaGridPosition,
  resolveMesaLayoutPositions,
  type MesaLayoutPos,
} from '@/lib/presencial/mesa-layout'
import { mesaStatusBadgeClass, mesaStatusLabel } from '@/components/salao/salao-mesa-styles'
import type { SalaoMesaWithComanda } from '@/lib/presencial/types'
import { cn } from '@/lib/utils'

type MesaInput = {
  id: string
  name: string
  zone?: string | null
  status: SalaoMesaWithComanda['status']
  order: number
  layoutX: number | null
  layoutY: number | null
  openComanda?: SalaoMesaWithComanda['openComanda']
}

type Props = {
  mesas: MesaInput[]
  onSaved?: () => void
}

export function MesaLayoutEditor({ mesas, onSaved }: Props) {
  const canvasRef = useRef<HTMLDivElement>(null)
  const [positions, setPositions] = useState<MesaLayoutPos[]>(() =>
    resolveMesaLayoutPositions(mesas)
  )
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const dragRef = useRef<{
    id: string
    startX: number
    startY: number
    origX: number
    origY: number
  } | null>(null)

  const mesaById = useMemo(() => new Map(mesas.map((m) => [m.id, m])), [mesas])

  const autoGrid = () => {
    const next = mesas
      .slice()
      .sort((a, b) => a.order - b.order)
      .map((m, i) => {
        const p = defaultMesaGridPosition(i)
        return { id: m.id, layoutX: p.layoutX, layoutY: p.layoutY }
      })
    setPositions(next)
    setDirty(true)
  }

  const save = async () => {
    setSaving(true)
    try {
      const res = await fetch('/api/presencial/mesas/layout', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ positions }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro ao salvar')
      toast({ title: 'Layout salvo' })
      setDirty(false)
      onSaved?.()
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro ao salvar',
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  const onPointerDown = useCallback(
    (e: React.PointerEvent, id: string) => {
      if (e.button !== 0) return
      const pos = positions.find((p) => p.id === id)
      if (!pos) return
      e.preventDefault()
      ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
      dragRef.current = {
        id,
        startX: e.clientX,
        startY: e.clientY,
        origX: pos.layoutX,
        origY: pos.layoutY,
      }
    },
    [positions]
  )

  const onPointerMove = useCallback((e: React.PointerEvent) => {
    const drag = dragRef.current
    const canvas = canvasRef.current
    if (!drag || !canvas) return
    const rect = canvas.getBoundingClientRect()
    const dx = ((e.clientX - drag.startX) / rect.width) * 100
    const dy = ((e.clientY - drag.startY) / rect.height) * 100
    setPositions((prev) =>
      prev.map((p) =>
        p.id === drag.id
          ? {
              ...p,
              layoutX: clampLayoutPercent(drag.origX + dx),
              layoutY: clampLayoutPercent(drag.origY + dy),
            }
          : p
      )
    )
    setDirty(true)
  }, [])

  const onPointerUp = useCallback(() => {
    dragRef.current = null
  }, [])

  if (mesas.length === 0) {
    return (
      <p className="text-sm text-gray-500 py-8 text-center">
        Cadastre mesas na aba Lista para montar o layout.
      </p>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-gray-600 dark:text-gray-400">
          Arraste as mesas no plano do salão. O PDV usa este layout quando disponível.
        </p>
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" onClick={autoGrid}>
            <Grid3X3 className="h-4 w-4 mr-1.5" />
            Organizar grade
          </Button>
          <Button
            type="button"
            size="sm"
            className="bg-violet-600 hover:bg-violet-700"
            disabled={!dirty || saving}
            onClick={() => void save()}
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <Save className="h-4 w-4 mr-1.5" />}
            Salvar layout
          </Button>
        </div>
      </div>

      <div
        ref={canvasRef}
        className="relative w-full rounded-2xl border-2 border-dashed border-violet-200 dark:border-violet-800 bg-gradient-to-br from-violet-50/50 to-slate-50 dark:from-violet-950/20 dark:to-gray-900/40 min-h-[420px] touch-none select-none"
        style={{ aspectRatio: '16/10' }}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
      >
        <div className="absolute inset-4 pointer-events-none rounded-xl border border-violet-100/80 dark:border-violet-900/50" />
        {positions.map((pos) => {
          const mesa = mesaById.get(pos.id)
          if (!mesa) return null
          const salaoMesa = mesa as SalaoMesaWithComanda
          return (
            <button
              key={pos.id}
              type="button"
              onPointerDown={(e) => onPointerDown(e, pos.id)}
              className={cn(
                'absolute z-10 min-w-[72px] max-w-[120px] px-2 py-2 rounded-xl border-2 shadow-md text-center cursor-grab active:cursor-grabbing active:scale-105 transition-transform',
                mesa.openComanda
                  ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/50'
                  : 'border-emerald-400 bg-emerald-50 dark:bg-emerald-950/40'
              )}
              style={{
                left: `${pos.layoutX}%`,
                top: `${pos.layoutY}%`,
                transform: 'translate(-50%, -50%)',
              }}
            >
              <span className="block font-bold text-sm text-gray-900 dark:text-white truncate">
                {mesa.name}
              </span>
              {mesa.zone ? (
                <span className="block text-[10px] text-gray-500 truncate">{mesa.zone}</span>
              ) : null}
              <span
                className={cn(
                  'inline-block mt-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-full',
                  mesaStatusBadgeClass(salaoMesa)
                )}
              >
                {mesaStatusLabel(salaoMesa)}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
