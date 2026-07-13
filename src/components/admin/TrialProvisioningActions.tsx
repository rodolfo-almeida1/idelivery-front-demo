'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { toast } from '@/hooks/useToast'
import { Loader2, RefreshCw, Bot, FileCheck, Mail } from 'lucide-react'

interface Props {
  tenantId: string
  menuSource?: string
  provisioningStatus?: string
}

export function TrialProvisioningActions({ tenantId, menuSource, provisioningStatus }: Props) {
  const [loading, setLoading] = useState<string | null>(null)

  const call = async (action: string, label: string) => {
    setLoading(action)
    try {
      const res = await fetch('/api/admin/trial-provisioning/apply-menu', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenantId, action }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro')
      toast({ title: `${label} concluído`, description: data.message || JSON.stringify(data.imported || data.draftStats || '') })
      window.location.reload()
    } catch (err: any) {
      toast({ title: 'Erro', description: err.message, variant: 'destructive' })
    } finally {
      setLoading(null)
    }
  }

  const resendInvite = async () => {
    setLoading('resend')
    try {
      const res = await fetch(`/api/admin/tenants/${tenantId}/resend-organic-invite`, { method: 'POST' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro')
      toast({ title: 'Convite reenviado', description: data.message || 'E-mail e WhatsApp enviados.' })
    } catch (err: any) {
      toast({ title: 'Erro', description: err.message, variant: 'destructive' })
    } finally {
      setLoading(null)
    }
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {/* Re-rodar import automático — para URL ou FILE */}
      {menuSource && !['SKIP', 'ASSISTED'].includes(menuSource) && (
        <Button
          size="sm"
          variant="outline"
          onClick={() => call('auto', 'Re-importar cardápio')}
          disabled={loading !== null}
          title="Re-rodar job de import da URL/arquivo original"
        >
          {loading === 'auto' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
          <span className="ml-1 hidden sm:inline">Re-importar</span>
        </Button>
      )}

      {/* Gerar rascunho IA + aplicar — para ASSISTED */}
      {menuSource === 'ASSISTED' && (
        <Button
          size="sm"
          variant="outline"
          onClick={() => call('generate_assisted', 'Gerar e aplicar rascunho IA')}
          disabled={loading !== null}
          title="Gera rascunho de cardápio com IA a partir do brief e aplica"
        >
          {loading === 'generate_assisted' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Bot className="h-3.5 w-3.5" />}
          <span className="ml-1 hidden sm:inline">IA → Aplicar</span>
        </Button>
      )}

      {/* Aplicar rascunho existente — quando há draft nas notes */}
      {provisioningStatus === 'NEEDS_ADMIN_REVIEW' && menuSource === 'ASSISTED' && (
        <Button
          size="sm"
          variant="outline"
          onClick={() => call('apply_draft', 'Aplicar rascunho existente')}
          disabled={loading !== null}
          title="Aplica o rascunho de IA já gerado e salvo nas notas"
        >
          {loading === 'apply_draft' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileCheck className="h-3.5 w-3.5" />}
          <span className="ml-1 hidden sm:inline">Aplicar draft</span>
        </Button>
      )}
      {/* Reenviar convite de senha — sempre disponível */}
      <Button
        size="sm"
        variant="outline"
        onClick={resendInvite}
        disabled={loading !== null}
        title="Reenvia e-mail e WhatsApp com link para definir senha"
      >
        {loading === 'resend' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Mail className="h-3.5 w-3.5" />}
        <span className="ml-1 hidden sm:inline">Reenviar convite</span>
      </Button>
    </div>
  )
}
