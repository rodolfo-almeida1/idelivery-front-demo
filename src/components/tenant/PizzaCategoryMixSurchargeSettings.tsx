'use client'

import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { toast } from '@/hooks/useToast'
import { Loader2, Plus, Trash2 } from 'lucide-react'
import {
  PIZZA_CATEGORY_FAMILIES,
  PIZZA_CATEGORY_FAMILY_LABELS,
  type PizzaCategoryFamily,
  type PizzaCategoryMixSurchargeRule,
} from '@/lib/menu/pizza-category-mix-surcharge'

type RuleRow = {
  familyA: PizzaCategoryFamily
  familyB: PizzaCategoryFamily
  amount: string
}

function toRows(rules: PizzaCategoryMixSurchargeRule[]): RuleRow[] {
  return rules.map((r) => ({
    familyA: r.familyA,
    familyB: r.familyB,
    amount: String(r.amount),
  }))
}

function rowsToPayload(rows: RuleRow[]): PizzaCategoryMixSurchargeRule[] {
  return rows
    .map((r) => ({
      familyA: r.familyA,
      familyB: r.familyB,
      amount: parseFloat(r.amount.replace(',', '.')),
    }))
    .filter((r) => r.familyA !== r.familyB && Number.isFinite(r.amount) && r.amount > 0)
}

export function PizzaCategoryMixSurchargeSettings() {
  const [rows, setRows] = useState<RuleRow[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const res = await fetch('/api/tenant/pizza-category-mix-surcharge')
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Falha ao carregar')
        if (!cancelled) setRows(toRows(data.rules ?? []))
      } catch (e) {
        if (!cancelled) {
          toast({
            title: 'Erro',
            description: e instanceof Error ? e.message : 'Não foi possível carregar as regras.',
            variant: 'destructive',
          })
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const addRow = () => {
    setRows((prev) => [...prev, { familyA: 'TRADICIONAL', familyB: 'ESPECIAL', amount: '' }])
  }

  const save = async () => {
    setSaving(true)
    try {
      const rules = rowsToPayload(rows)
      const res = await fetch('/api/tenant/pizza-category-mix-surcharge', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rules }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Falha ao salvar')
      setRows(toRows(data.rules ?? []))
      toast({ title: 'Salvo', description: 'Regras de acréscimo por mistura de categorias atualizadas.' })
    } catch (e) {
      toast({
        title: 'Erro ao salvar',
        description: e instanceof Error ? e.message : 'Tente novamente.',
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-gray-500 py-4">
        <Loader2 className="h-4 w-4 animate-spin" />
        Carregando regras de pizza…
      </div>
    )
  }

  return (
    <div className="rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50/80 dark:bg-amber-950/30 p-4 space-y-4 mb-6">
      <div>
        <p className="text-sm font-semibold text-amber-950 dark:text-amber-100">
          Pizza: acréscimo ao misturar categorias
        </p>
        <p className="text-xs text-amber-900/80 dark:text-amber-200/80 mt-1">
          Quando o cliente monta pizza com 2 ou 3 sabores de famílias diferentes (ex.: Tradicionais + Especiais), o
          valor extra abaixo é somado ao preço da pizza. As famílias são detectadas pelo nome da categoria (deve conter
          &quot;tradicional&quot;, &quot;especial&quot; ou &quot;doce&quot;). Ative pizza multi-sabor nas categorias e,
          para misturar entre listas, deixe desmarcado &quot;Só combinar com sabores desta categoria&quot;.
        </p>
      </div>

      {rows.length === 0 ? (
        <p className="text-xs text-gray-600 dark:text-gray-400">
          Nenhuma regra cadastrada. O cardápio não cobra acréscimo por mistura de categorias.
        </p>
      ) : (
        <div className="space-y-3">
          {rows.map((row, index) => (
            <div
              key={index}
              className="flex flex-col gap-2 sm:flex-row sm:items-end sm:gap-3 rounded-md border border-amber-200/60 dark:border-amber-800/40 bg-white/60 dark:bg-gray-900/40 p-3"
            >
              <div className="flex-1 grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-xs">Família 1</Label>
                  <select
                    className="mt-1 flex h-9 w-full rounded-md border border-input bg-background dark:bg-gray-700 dark:text-white dark:border-gray-600 px-2 text-sm"
                    value={row.familyA}
                    onChange={(e) => {
                      const familyA = e.target.value as PizzaCategoryFamily
                      setRows((prev) => {
                        const next = [...prev]
                        next[index] = { ...next[index], familyA }
                        return next
                      })
                    }}
                  >
                    {PIZZA_CATEGORY_FAMILIES.map((f) => (
                      <option key={f} value={f}>
                        {PIZZA_CATEGORY_FAMILY_LABELS[f]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label className="text-xs">Família 2</Label>
                  <select
                    className="mt-1 flex h-9 w-full rounded-md border border-input bg-background dark:bg-gray-700 dark:text-white dark:border-gray-600 px-2 text-sm"
                    value={row.familyB}
                    onChange={(e) => {
                      const familyB = e.target.value as PizzaCategoryFamily
                      setRows((prev) => {
                        const next = [...prev]
                        next[index] = { ...next[index], familyB }
                        return next
                      })
                    }}
                  >
                    {PIZZA_CATEGORY_FAMILIES.map((f) => (
                      <option key={f} value={f}>
                        {PIZZA_CATEGORY_FAMILY_LABELS[f]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="w-full sm:w-28">
                <Label className="text-xs">Acréscimo (R$)</Label>
                <Input
                  type="text"
                  inputMode="decimal"
                  className="mt-1 h-9"
                  placeholder="8,00"
                  value={row.amount}
                  onChange={(e) => {
                    const amount = e.target.value
                    setRows((prev) => {
                      const next = [...prev]
                      next[index] = { ...next[index], amount }
                      return next
                    })
                  }}
                />
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="shrink-0 text-red-600 hover:text-red-700"
                onClick={() => setRows((prev) => prev.filter((_, i) => i !== index))}
                aria-label="Remover regra"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={addRow}>
          <Plus className="h-4 w-4 mr-1" />
          Adicionar regra
        </Button>
        <Button type="button" size="sm" onClick={save} disabled={saving}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : null}
          Salvar regras
        </Button>
      </div>
    </div>
  )
}
