'use client'

import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from '@/hooks/useToast'
import { INGREDIENT_UNITS, formatIngredientQty } from '@/lib/inventory/ingredient-units'
import { cn } from '@/lib/utils'
import { Loader2, Plus, Trash2 } from 'lucide-react'

type RecipeRow = {
  ingredientId: string
  ingredientName: string
  ingredientUnit: string
  quantity: number
}

type AvailableIngredient = {
  id: string
  name: string
  unit: string
}

type Props = {
  productId: string
  fieldClass?: string
}

export function MenuEditorRecipeSection({ productId, fieldClass }: Props) {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [rows, setRows] = useState<RecipeRow[]>([])
  const [available, setAvailable] = useState<AvailableIngredient[]>([])
  const [selectedIngredientId, setSelectedIngredientId] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/menu-editor/products/${productId}/recipe`)
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro')
      setRows(
        Array.isArray(data.recipeItems)
          ? data.recipeItems.map(
              (r: {
                ingredientId: string
                ingredientName: string
                ingredientUnit: string
                quantity: number
              }) => ({
                ingredientId: r.ingredientId,
                ingredientName: r.ingredientName,
                ingredientUnit: r.ingredientUnit,
                quantity: r.quantity,
              })
            )
          : []
      )
      setAvailable(Array.isArray(data.availableIngredients) ? data.availableIngredients : [])
    } catch (e) {
      toast({ title: e instanceof Error ? e.message : 'Erro ao carregar ficha técnica', variant: 'destructive' })
    } finally {
      setLoading(false)
    }
  }, [productId])

  useEffect(() => {
    void load()
  }, [load])

  const saveRecipe = async (nextRows: RecipeRow[]) => {
    setSaving(true)
    try {
      const res = await fetch(`/api/menu-editor/products/${productId}/recipe`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: nextRows.map((r) => ({ ingredientId: r.ingredientId, quantity: r.quantity })),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro')
      setRows(
        Array.isArray(data.recipeItems)
          ? data.recipeItems.map(
              (r: {
                ingredientId: string
                ingredientName: string
                ingredientUnit: string
                quantity: number
              }) => ({
                ingredientId: r.ingredientId,
                ingredientName: r.ingredientName,
                ingredientUnit: r.ingredientUnit,
                quantity: r.quantity,
              })
            )
          : nextRows
      )
    } catch (e) {
      toast({ title: e instanceof Error ? e.message : 'Erro ao salvar ficha técnica', variant: 'destructive' })
      void load()
    } finally {
      setSaving(false)
    }
  }

  const addRow = () => {
    if (!selectedIngredientId) return
    const ing = available.find((a) => a.id === selectedIngredientId)
    if (!ing) return
    if (rows.some((r) => r.ingredientId === ing.id)) {
      toast({ title: 'Esse insumo já está na ficha técnica', variant: 'destructive' })
      return
    }
    const next = [...rows, { ingredientId: ing.id, ingredientName: ing.name, ingredientUnit: ing.unit, quantity: 1 }]
    setRows(next)
    setSelectedIngredientId('')
    void saveRecipe(next)
  }

  const updateQty = (ingredientId: string, quantity: number) => {
    const next = rows.map((r) =>
      r.ingredientId === ingredientId ? { ...r, quantity: Math.max(0.001, quantity) } : r
    )
    setRows(next)
  }

  const commitQty = (ingredientId: string, quantity: number) => {
    void saveRecipe(
      rows.map((r) =>
        r.ingredientId === ingredientId ? { ...r, quantity: Math.max(0.001, quantity) } : r
      )
    )
  }

  const removeRow = (ingredientId: string) => {
    const next = rows.filter((r) => r.ingredientId !== ingredientId)
    setRows(next)
    void saveRecipe(next)
  }

  const unusedIngredients = available.filter((a) => !rows.some((r) => r.ingredientId === a.id))

  return (
    <div className="rounded-lg border border-amber-100 bg-amber-50/40 p-3 dark:border-amber-900/40 dark:bg-amber-950/20">
      <div className="mb-2 flex items-center justify-between gap-2">
        <Label className="text-sm font-semibold text-amber-950 dark:text-amber-100">
          Ficha técnica (insumos por unidade vendida)
        </Label>
        {saving ? <Loader2 className="h-4 w-4 animate-spin text-amber-700" /> : null}
      </div>
      <p className="mb-3 text-xs text-amber-900/80 dark:text-amber-200/80">
        Ao vender 1 unidade deste produto, o sistema desconta automaticamente os insumos
        listados abaixo.
      </p>

      {loading ? (
        <div className="flex justify-center py-6">
          <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
        </div>
      ) : (
        <>
          {rows.length === 0 ? (
            <p className="mb-3 text-sm text-gray-500">Nenhum insumo vinculado ainda.</p>
          ) : (
            <ul className="mb-3 space-y-2">
              {rows.map((row) => (
                <li
                  key={row.ingredientId}
                  className="flex flex-wrap items-center gap-2 rounded-md border border-amber-100 bg-white px-2 py-2 dark:border-amber-900/30 dark:bg-gray-900/40"
                >
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-gray-900 dark:text-white">
                    {row.ingredientName}
                  </span>
                  <Input
                    type="number"
                    min={0.001}
                    step={0.001}
                    value={row.quantity}
                    onChange={(e) =>
                      updateQty(row.ingredientId, Number.parseFloat(e.target.value) || 0.001)
                    }
                    onBlur={() => commitQty(row.ingredientId, row.quantity)}
                    className={cn('h-9 w-24', fieldClass)}
                  />
                  <span className="text-xs text-gray-500">
                    {INGREDIENT_UNITS.find((u) => u.value === row.ingredientUnit)?.label ??
                      row.ingredientUnit}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeRow(row.ingredientId)}
                    className="rounded p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600"
                    aria-label="Remover insumo"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {unusedIngredients.length > 0 ? (
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-[160px] flex-1">
                <Label className="text-xs text-gray-500">Adicionar insumo</Label>
                <select
                  value={selectedIngredientId}
                  onChange={(e) => setSelectedIngredientId(e.target.value)}
                  className={cn('mt-1 h-10 w-full rounded-md border px-2 text-sm', fieldClass)}
                >
                  <option value="">Selecione…</option>
                  {unusedIngredients.map((ing) => (
                    <option key={ing.id} value={ing.id}>
                      {ing.name} ({formatIngredientQty(1, ing.unit).replace(/^1/, '').trim() || ing.unit})
                    </option>
                  ))}
                </select>
              </div>
              <Button type="button" variant="outline" size="sm" disabled={!selectedIngredientId || saving} onClick={addRow}>
                <Plus className="mr-1 h-4 w-4" />
                Adicionar
              </Button>
            </div>
          ) : available.length === 0 ? (
            <p className="text-xs text-gray-500">
              Cadastre insumos na aba Estoque → Insumos para montar a ficha técnica.
            </p>
          ) : null}
        </>
      )}
    </div>
  )
}
