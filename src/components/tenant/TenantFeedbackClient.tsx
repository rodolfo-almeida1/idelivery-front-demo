'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Bug, Lightbulb, Send } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { formatDateTime } from '@/lib/utils/format'

export type TenantFeedbackListItem = {
  id: string
  kind: 'BUG' | 'SUGGESTION'
  title: string | null
  body: string
  pageUrl: string | null
  status: string
  tenantReply: string | null
  createdAt: string
}

type TabKind = 'BUG' | 'SUGGESTION'

export function TenantFeedbackClient({ initialItems }: { initialItems: TenantFeedbackListItem[] }) {
  const router = useRouter()
  const [tab, setTab] = useState<TabKind>('BUG')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [pageUrl, setPageUrl] = useState('')
  const [loading, setLoading] = useState(false)

  const kindLabel = useMemo(
    () => ({
      BUG: 'Bug',
      SUGGESTION: 'Sugestão',
    }),
    []
  )

  const statusLabel = (s: string) => {
    if (s === 'ACKNOWLEDGED') return 'Em análise'
    if (s === 'CLOSED') return 'Encerrado'
    return 'Recebido'
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    try {
      const res = await fetch('/api/tenant/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: tab,
          title: title.trim() || undefined,
          body: body.trim(),
          pageUrl: pageUrl.trim() || undefined,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || 'Não foi possível enviar')
        return
      }
      toast.success('Enviado com sucesso. Obrigado!')
      setTitle('')
      setBody('')
      setPageUrl('')
      router.refresh()
    } catch {
      toast.error('Erro de rede')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="max-w-3xl mx-auto space-y-8 pb-10">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Bugs e sugestões</h1>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
          Ajude-nos a melhorar: reporte algo que quebrou ou envie ideias para o painel e o app.
        </p>
      </div>

      <div className="flex rounded-xl border border-gray-200 dark:border-gray-700 p-1 bg-gray-50 dark:bg-gray-800/50">
        <button
          type="button"
          onClick={() => setTab('BUG')}
          className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-sm font-semibold transition-colors ${
            tab === 'BUG'
              ? 'bg-white text-blue-600 shadow-sm dark:bg-gray-900 dark:text-blue-400'
              : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
          }`}
        >
          <Bug className="h-4 w-4 shrink-0" />
          Reportar bug
        </button>
        <button
          type="button"
          onClick={() => setTab('SUGGESTION')}
          className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-sm font-semibold transition-colors ${
            tab === 'SUGGESTION'
              ? 'bg-white dark:bg-gray-900 text-amber-600 dark:text-amber-400 shadow-sm'
              : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
          }`}
        >
          <Lightbulb className="h-4 w-4 shrink-0" />
          Sugestão de melhoria
        </button>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 p-6 space-y-4 shadow-sm"
      >
        <div className="space-y-1.5">
          <Label htmlFor="fb-title">Assunto (opcional)</Label>
          <Input
            id="fb-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={tab === 'BUG' ? 'Ex.: erro ao salvar horário' : 'Ex.: filtro de pedidos por bairro'}
            className="rounded-xl"
            maxLength={200}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="fb-body">{tab === 'BUG' ? 'O que aconteceu?' : 'Sua ideia'}</Label>
          <Textarea
            id="fb-body"
            required
            minLength={10}
            rows={6}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={
              tab === 'BUG'
                ? 'Passos para reproduzir, mensagem de erro, o que esperava… (mín. 10 caracteres)'
                : 'Descreva a melhoria e por que ajudaria na operação da loja (mín. 10 caracteres)'
            }
            className="rounded-xl resize-y min-h-[120px]"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="fb-url">Página ou tela (opcional)</Label>
          <Input
            id="fb-url"
            value={pageUrl}
            onChange={(e) => setPageUrl(e.target.value)}
            placeholder="Cole o endereço do painel onde notou o problema"
            className="rounded-xl"
          />
        </div>
        <Button type="submit" disabled={loading} className="rounded-xl font-semibold gap-2">
          <Send className="h-4 w-4" />
          {loading ? 'Enviando…' : 'Enviar'}
        </Button>
      </form>

      <div>
        <h2 className="text-lg font-bold text-gray-900 dark:text-white mb-3">Seus envios recentes</h2>
        {initialItems.length === 0 ? (
          <p className="text-sm text-gray-500 dark:text-gray-400">Ainda não há registros.</p>
        ) : (
          <ul className="space-y-3">
            {initialItems.map((row) => (
              <li
                key={row.id}
                className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 p-4 text-sm"
              >
                <div className="flex flex-wrap items-center gap-2 justify-between">
                  <span className="font-semibold text-gray-900 dark:text-white">
                    {kindLabel[row.kind]}
                    {row.title ? ` · ${row.title}` : ''}
                  </span>
                  <span className="text-xs text-gray-500">{formatDateTime(row.createdAt)}</span>
                </div>
                <p className="text-xs font-medium text-blue-600 dark:text-blue-400 mt-1">{statusLabel(row.status)}</p>
                {row.tenantReply ? (
                  <div className="mt-2 rounded-lg border border-blue-200 dark:border-blue-900/50 bg-blue-50/80 dark:bg-blue-950/30 p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-blue-800 dark:text-blue-300">
                      Resposta da equipa iDelivery
                    </p>
                    <p className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap mt-1">{row.tenantReply}</p>
                  </div>
                ) : null}
                <p className="text-gray-600 dark:text-gray-300 mt-2 whitespace-pre-wrap line-clamp-4">{row.body}</p>
                {row.pageUrl ? (
                  <p className="text-xs text-gray-500 mt-2 truncate" title={row.pageUrl}>
                    {row.pageUrl}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
