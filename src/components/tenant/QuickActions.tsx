'use client'

import { useState, useEffect, useMemo } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Pause, Play, TrendingUp, FileText, Plus } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { toast } from '@/hooks/useToast'
import { CreateOrderModal } from './CreateOrderModal'

interface QuickActionsProps {
  tenantId: string
}

function defaultResumeLocalInput(): string {
  const d = new Date(Date.now() + 45 * 60 * 1000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function QuickActions({ tenantId }: QuickActionsProps) {
  const router = useRouter()
  const [isPausing, setIsPausing] = useState(false)
  const [showCreateOrderModal, setShowCreateOrderModal] = useState(false)
  const [isPaused, setIsPaused] = useState(false)
  const [storePausedUntil, setStorePausedUntil] = useState<string | null>(null)
  const [isLoadingStatus, setIsLoadingStatus] = useState(true)
  const [showPauseForm, setShowPauseForm] = useState(false)
  const [resumeAtInput, setResumeAtInput] = useState(defaultResumeLocalInput)

  const resumeLabel = useMemo(() => {
    if (!storePausedUntil) return null
    try {
      return new Date(storePausedUntil).toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      })
    } catch {
      return null
    }
  }, [storePausedUntil])

  useEffect(() => {
    const fetchStatus = async () => {
      try {
        const response = await fetch('/api/tenant/status')
        if (response.ok) {
          const data = await response.json()
          setIsPaused(Boolean(data.tenant?.storePaused))
          setStorePausedUntil(data.tenant?.storePausedUntil ?? null)
        }
      } catch (error) {
        console.error('Erro ao buscar status do tenant:', error)
      } finally {
        setIsLoadingStatus(false)
      }
    }
    fetchStatus()
  }, [])

  const handlePauseStore = async () => {
    const resumeAt = new Date(resumeAtInput)
    if (Number.isNaN(resumeAt.getTime()) || resumeAt.getTime() <= Date.now()) {
      toast({
        title: 'Horário inválido',
        description: 'Informe quando a loja voltará a aceitar pedidos (horário no futuro).',
        variant: 'destructive',
      })
      return
    }
    setIsPausing(true)
    try {
      const response = await fetch('/api/tenant/status', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storePaused: true,
          storePausedUntil: resumeAt.toISOString(),
        }),
      })

      if (response.ok) {
        const data = await response.json()
        setIsPaused(true)
        setStorePausedUntil(data.tenant?.storePausedUntil ?? resumeAt.toISOString())
        setShowPauseForm(false)
        const when = new Date(resumeAt).toLocaleString('pt-BR', {
          day: '2-digit',
          month: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
        })
        toast({
          title: 'Loja pausada',
          description: `Novos pedidos pausados até ${when}.`,
        })
        router.refresh()
      } else {
        const err = await response.json().catch(() => ({}))
        throw new Error(err.error || 'Erro ao pausar loja')
      }
    } catch (error) {
      toast({
        title: 'Erro',
        description: error instanceof Error ? error.message : 'Não foi possível pausar a loja. Tente novamente.',
        variant: 'destructive',
      })
    } finally {
      setIsPausing(false)
    }
  }

  const handleResumeStore = async () => {
    setIsPausing(true)
    try {
      const response = await fetch('/api/tenant/status', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ storePaused: false }),
      })

      if (response.ok) {
        setIsPaused(false)
        setStorePausedUntil(null)
        setShowPauseForm(false)
        toast({
          title: 'Loja reativada',
          description: 'Sua loja voltou a aceitar pedidos.',
        })
        router.refresh()
      } else {
        throw new Error('Erro ao reativar loja')
      }
    } catch {
      toast({
        title: 'Erro',
        description: 'Não foi possível reativar a loja. Tente novamente.',
        variant: 'destructive',
      })
    } finally {
      setIsPausing(false)
    }
  }

  const btnBase =
    'flex items-center justify-center gap-2 text-xs md:text-sm min-h-[36px] px-4 rounded-lg border-2 bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-200 border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700'

  return (
    <>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 md:gap-3 mb-3">
        <Button
          onClick={() => {
            if (isPaused) return
            setResumeAtInput(defaultResumeLocalInput())
            setShowPauseForm((v) => !v)
          }}
          disabled={isPausing || isLoadingStatus || isPaused}
          variant="outline"
          size="sm"
          className={`${btnBase} ${
            isPaused
              ? '!bg-red-500 !border-red-500 !text-white hover:!bg-red-600 dark:!bg-red-600 dark:!border-red-600 dark:hover:!bg-red-700'
              : ''
          }`}
        >
          <Pause className="h-3 w-3 md:h-4 md:w-4 shrink-0" />
          <span className="whitespace-nowrap">{isPaused ? 'Loja Pausada' : 'Pausar Loja'}</span>
        </Button>

        <Button
          onClick={handleResumeStore}
          disabled={isPausing || isLoadingStatus || !isPaused}
          variant="outline"
          size="sm"
          className={`${btnBase} ${
            !isPaused
              ? '!bg-green-500 !border-green-500 !text-white hover:!bg-green-600 dark:!bg-green-600 dark:!border-green-600 dark:hover:!bg-green-700'
              : ''
          }`}
        >
          <Play className="h-3 w-3 md:h-4 md:w-4 shrink-0" />
          <span className="whitespace-nowrap">{!isPaused ? 'Loja Ativa' : 'Reativar Loja'}</span>
        </Button>

        <Button onClick={() => router.push('/reports')} variant="outline" size="sm" className={btnBase}>
          <FileText className="h-3 w-3 md:h-4 md:w-4 shrink-0" />
          <span className="whitespace-nowrap">Relatórios</span>
        </Button>

        <Button
          onClick={() => setShowCreateOrderModal(true)}
          variant="outline"
          size="sm"
          className={`${btnBase} !border-blue-300 dark:!border-blue-600 !bg-blue-50 dark:!bg-blue-900/20 hover:!bg-blue-100 dark:hover:!bg-blue-900/30 !text-blue-800 dark:!text-blue-200`}
        >
          <Plus className="h-3 w-3 md:h-4 md:w-4 shrink-0" />
          <span className="whitespace-nowrap">Novo Pedido</span>
        </Button>
      </div>

      {isPaused && resumeLabel && (
        <p className="text-sm text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2 mb-4">
          Loja pausada — previsão de retorno: <strong>{resumeLabel}</strong>. O assistente WhatsApp avisa os clientes automaticamente.
        </p>
      )}

      {showPauseForm && !isPaused && (
        <div className="mb-4 p-4 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-900/20 space-y-3">
          <p className="text-sm text-gray-800 dark:text-gray-200">
            A loja ficará sem aceitar novos pedidos. Informe quando pretende voltar a atender (o WhatsApp usa esse horário na mensagem automática).
          </p>
          <div>
            <Label htmlFor="storePausedUntil">Volta a atender às</Label>
            <Input
              id="storePausedUntil"
              type="datetime-local"
              value={resumeAtInput}
              onChange={(e) => setResumeAtInput(e.target.value)}
              className="mt-1 max-w-xs"
            />
          </div>
          <div className="flex gap-2">
            <Button type="button" onClick={handlePauseStore} disabled={isPausing} className="bg-amber-600 hover:bg-amber-700">
              Confirmar pausa
            </Button>
            <Button type="button" variant="outline" onClick={() => setShowPauseForm(false)} disabled={isPausing}>
              Cancelar
            </Button>
          </div>
        </div>
      )}

      <CreateOrderModal tenantId={tenantId} isOpen={showCreateOrderModal} onClose={() => setShowCreateOrderModal(false)} />
    </>
  )
}
