'use client'

import { useState, useTransition } from 'react'
import { Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { toast } from 'sonner'
import { sendTenantPanelNotification } from '@/server/actions/admin'

export function TenantPanelNotificationForm({ tenantId, tenantName }: { tenantId: string; tenantName: string }) {
  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('')
  const [pending, startTransition] = useTransition()

  return (
    <div className="rounded-2xl border border-indigo-200 dark:border-indigo-900/50 bg-indigo-50/40 dark:bg-indigo-950/20 p-5">
      <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
        <Send className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
        Aviso no painel da loja
      </h3>
      <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
        Aparece no sininho de notificações de <strong>{tenantName}</strong>, como mensagem da equipa iDelivery.
      </p>
      <form
        className="mt-4 space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          startTransition(async () => {
            const res = await sendTenantPanelNotification(tenantId, title, message)
            if (!res.success) {
              toast.error(res.error || 'Erro ao enviar')
              return
            }
            toast.success('Aviso enviado ao painel do lojista.')
            setTitle('')
            setMessage('')
          })
        }}
      >
        <div className="space-y-1">
          <Label htmlFor="panel-notif-title">Título</Label>
          <Input
            id="panel-notif-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            maxLength={160}
            placeholder="Ex.: Manutenção programada"
            className="rounded-xl text-sm"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="panel-notif-body">Mensagem</Label>
          <Textarea
            id="panel-notif-body"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            required
            maxLength={4000}
            rows={4}
            placeholder="Texto que o lojista verá nas notificações."
            className="rounded-xl text-sm resize-y"
          />
        </div>
        <Button type="submit" disabled={pending} className="rounded-xl text-sm font-semibold">
          {pending ? 'A enviar…' : 'Enviar ao painel'}
        </Button>
      </form>
    </div>
  )
}
