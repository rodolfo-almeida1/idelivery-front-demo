'use client'

import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Plus, Trash2 } from 'lucide-react'
import { toast } from '@/hooks/useToast'
import { useTenantSettings } from '@/hooks/useTenantSettings'
import {
  brandVisitPhrase,
  normalizeBrandArticlePreposition,
  type BrandArticlePreposition,
} from '@/lib/menu/brand-article'
import { cn } from '@/lib/utils'

type PhrasebookItem = {
  id: string
  intent: string
  label: string
  synonyms: string[]
}

type AiMemory = {
  ordersAnalyzed: number
  behaviorSummary: string | null
  lastAnalyzedAt: string | null
  topItems: Array<{ name?: string; count?: number }>
}

export function AtendimentoInformacoesClient() {
  const { settings, setSettings, loading, saving, saveSettings } = useTenantSettings()
  const [items, setItems] = useState<PhrasebookItem[]>([])
  const [loadingPb, setLoadingPb] = useState(true)
  const [memory, setMemory] = useState<AiMemory | null>(null)
  const [newLabel, setNewLabel] = useState('')
  const [newSynonyms, setNewSynonyms] = useState('')

  const brandPrep = normalizeBrandArticlePreposition(settings?.brandArticlePreposition)

  const loadPhrasebook = useCallback(async () => {
    setLoadingPb(true)
    try {
      const res = await fetch('/api/tenant/ai-phrasebook', { cache: 'no-store' })
      if (res.ok) {
        const data = await res.json()
        setItems(data.items || [])
      }
    } finally {
      setLoadingPb(false)
    }
  }, [])

  const loadMemory = useCallback(async () => {
    try {
      const res = await fetch('/api/tenant/ai-memory', { cache: 'no-store' })
      if (res.ok) setMemory(await res.json())
    } catch {
      /* opcional */
    }
  }, [])

  useEffect(() => {
    void loadPhrasebook()
    void loadMemory()
  }, [loadPhrasebook, loadMemory])

  const addPhrase = async () => {
    const label = newLabel.trim()
    const synonyms = newSynonyms
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    if (!label || synonyms.length === 0) {
      toast({ title: 'Informe o termo e ao menos um sinônimo (separados por vírgula)', variant: 'destructive' })
      return
    }
    const res = await fetch('/api/tenant/ai-phrasebook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label, synonyms, intent: 'geral' }),
    })
    if (res.ok) {
      setNewLabel('')
      setNewSynonyms('')
      void loadPhrasebook()
      toast({ title: 'Entrada adicionada' })
    } else {
      const err = await res.json().catch(() => ({}))
      toast({ title: err.error || 'Erro ao salvar', variant: 'destructive' })
    }
  }

  const removePhrase = async (id: string) => {
    const res = await fetch(`/api/tenant/ai-phrasebook/${id}`, { method: 'DELETE' })
    if (res.ok) {
      void loadPhrasebook()
      toast({ title: 'Removido' })
    }
  }

  const setBrandPrep = (prep: BrandArticlePreposition) => {
    if (!settings) return
    setSettings({ ...settings, brandArticlePreposition: prep })
  }

  if (loading || !settings) {
    return <p className="py-8 text-center text-gray-500">Carregando…</p>
  }

  return (
    <div className="mx-auto max-w-3xl space-y-10">
      <div>
        <h2 className="text-xl font-semibold text-gray-900 dark:text-white">Informações para o agente</h2>
        <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
          Tom de voz, sinônimos locais e aprendizado da loja usados nas respostas do WhatsApp.
        </p>
      </div>

      <section className="space-y-3 border-b border-gray-200 pb-8 dark:border-gray-700">
        <h3 className="font-medium text-gray-900 dark:text-white">Como seus clientes falam da marca?</h3>
        <p className="text-xs text-gray-500">
          O agente usa &quot;na/no&quot; e &quot;da/do&quot; ao falar da loja (ex.: na Tapioca / no Tapioca).
        </p>
        <div className="flex flex-wrap gap-2">
          {(['na', 'no'] as const).map((prep) => (
            <button
              key={prep}
              type="button"
              onClick={() => setBrandPrep(prep)}
              className={cn(
                'rounded-full border px-4 py-2.5 text-sm font-medium transition-all duration-200',
                brandPrep === prep
                  ? 'border-blue-500 bg-blue-50 text-blue-700 shadow-sm shadow-blue-500/10 dark:border-blue-400 dark:bg-blue-950/50 dark:text-blue-300'
                  : 'border-gray-200/80 bg-white text-gray-700 hover:border-blue-200 dark:border-gray-600 dark:bg-gray-800/80 dark:text-gray-300'
              )}
            >
              {brandVisitPhrase(settings.name, prep)}
            </button>
          ))}
        </div>
        <Button
          type="button"
          size="sm"
          disabled={saving}
          className="bg-blue-600 shadow-sm hover:bg-blue-700"
          onClick={() => saveSettings({ brandArticlePreposition: brandPrep })}
        >
          {saving ? 'Salvando…' : 'Salvar tom da marca'}
        </Button>
      </section>

      {memory ? (
        <section className="space-y-2 border-b border-gray-200 pb-8 dark:border-gray-700">
          <h3 className="font-medium text-gray-900 dark:text-white">Aprendizado da loja</h3>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            {memory.ordersAnalyzed > 0
              ? `Baseado em ${memory.ordersAnalyzed} pedidos analisados.`
              : 'Ainda sem histórico suficiente — o agente aprende conforme os pedidos chegam.'}
          </p>
          {memory.behaviorSummary ? (
            <p className="rounded-lg bg-gray-50 p-3 text-sm dark:bg-gray-800">{memory.behaviorSummary}</p>
          ) : null}
          {Array.isArray(memory.topItems) && memory.topItems.length > 0 ? (
            <ul className="list-inside list-disc text-sm text-gray-600 dark:text-gray-400">
              {memory.topItems.slice(0, 5).map((it, i) => (
                <li key={i}>
                  {it.name} ({it.count} pedidos)
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      <section className="space-y-4">
        <h3 className="font-medium text-gray-900 dark:text-white">Sinônimos e jeitos de falar</h3>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          Ex.: cliente diz &quot;refri&quot; e o agente entende &quot;refrigerante&quot;.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label>Termo oficial</Label>
            <Input value={newLabel} onChange={(e) => setNewLabel(e.target.value)} className="mt-1" placeholder="Refrigerante" />
          </div>
          <div>
            <Label>Sinônimos (vírgula)</Label>
            <Input
              value={newSynonyms}
              onChange={(e) => setNewSynonyms(e.target.value)}
              className="mt-1"
              placeholder="refri, coca, gelada"
            />
          </div>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={addPhrase}>
          <Plus className="mr-1 h-4 w-4" />
          Adicionar
        </Button>

        {loadingPb ? (
          <p className="text-sm text-gray-500">Carregando…</p>
        ) : items.length === 0 ? (
          <p className="text-sm text-gray-500">Nenhum sinônimo cadastrado ainda.</p>
        ) : (
          <ul className="divide-y divide-gray-200 rounded-lg border border-gray-200 dark:divide-gray-700 dark:border-gray-700">
            {items.map((item) => (
              <li key={item.id} className="flex items-start justify-between gap-3 px-4 py-3">
                <div>
                  <p className="font-medium text-gray-900 dark:text-white">{item.label}</p>
                  <p className="text-xs text-gray-500">{item.synonyms.join(', ')}</p>
                </div>
                <Button type="button" size="icon" variant="ghost" onClick={() => removePhrase(item.id)}>
                  <Trash2 className="h-4 w-4 text-red-500" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
