'use client'

import { useCallback, useEffect, useState } from 'react'
import { ChevronDown, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { MenuEditorMoneyInput } from '@/components/tenant/menu-editor/MenuEditorMoneyInput'
import { toast } from '@/hooks/useToast'
import { formatNumberToMoneyMask, parseMoneyMaskDisplay } from '@/lib/utils/currency-input-mask'
import type { QuantityFlavorLimitTier, QuantityUnitPriceTier } from '@/lib/menu/bulk-quantity-pricing'
import { cn } from '@/lib/utils'

type BulkGroupRow = {
  id: string
  name: string
  mixFlavors: boolean
  quantityPriceTiers: QuantityUnitPriceTier[]
  quantityFlavorLimits: QuantityFlavorLimitTier[]
  variantsCount: number
}

type TierDraft = { minQuantity: string; unitPrice: string }
type FlavorTierDraft = { minQuantity: string; maxFlavors: string }

function tiersToDraft(tiers: QuantityUnitPriceTier[]): TierDraft[] {
  if (!tiers.length) return [{ minQuantity: '30', unitPrice: '0,70' }]
  return tiers.map((t) => ({
    minQuantity: String(t.minQuantity),
    unitPrice: formatNumberToMoneyMask(t.unitPrice),
  }))
}

function flavorTiersToDraft(tiers: QuantityFlavorLimitTier[]): FlavorTierDraft[] {
  if (!tiers.length) return []
  return tiers.map((t) => ({
    minQuantity: String(t.minQuantity),
    maxFlavors: String(t.maxFlavors),
  }))
}

function draftToTiers(drafts: TierDraft[]): QuantityUnitPriceTier[] {
  return drafts
    .map((d) => ({
      minQuantity: Math.floor(Number(d.minQuantity)),
      unitPrice: parseMoneyMaskDisplay(d.unitPrice),
    }))
    .filter((t) => t.minQuantity >= 1 && Number.isFinite(t.unitPrice) && t.unitPrice >= 0)
    .sort((a, b) => a.minQuantity - b.minQuantity)
}

function draftToFlavorTiers(drafts: FlavorTierDraft[]): QuantityFlavorLimitTier[] {
  return drafts
    .map((d) => ({
      minQuantity: Math.floor(Number(d.minQuantity)),
      maxFlavors: Math.floor(Number(d.maxFlavors)),
    }))
    .filter((t) => t.minQuantity >= 1 && t.maxFlavors >= 1)
    .sort((a, b) => a.minQuantity - b.minQuantity)
}

function TierTable({
  label,
  hint,
  children,
}: {
  label: string
  hint?: string
  children: React.ReactNode
}) {
  return (
    <div className="mt-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
        {label}
      </p>
      {hint ? <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">{hint}</p> : null}
      <div className="mt-2 space-y-1.5">{children}</div>
    </div>
  )
}

export function MenuEditorBulkPricingPanel() {
  const [groups, setGroups] = useState<BulkGroupRow[]>([])
  const [loading, setLoading] = useState(true)
  const [savingId, setSavingId] = useState<string | null>(null)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [showNewForm, setShowNewForm] = useState(false)
  const [newName, setNewName] = useState('')
  const [newMixFlavors, setNewMixFlavors] = useState(true)
  const [newTiers, setNewTiers] = useState<TierDraft[]>([
    { minQuantity: '30', unitPrice: '0,70' },
    { minQuantity: '100', unitPrice: '0,60' },
  ])
  const [newFlavorTiers, setNewFlavorTiers] = useState<FlavorTierDraft[]>([
    { minQuantity: '30', maxFlavors: '1' },
    { minQuantity: '50', maxFlavors: '2' },
    { minQuantity: '100', maxFlavors: '4' },
    { minQuantity: '150', maxFlavors: '6' },
  ])
  const [drafts, setDrafts] = useState<Record<string, TierDraft[]>>({})
  const [flavorDrafts, setFlavorDrafts] = useState<Record<string, FlavorTierDraft[]>>({})

  const loadGroups = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/menu-editor/bulk-pricing-groups', { cache: 'no-store' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Erro ao carregar')
      const rows = (data.groups || []) as BulkGroupRow[]
      setGroups(rows)
      setDrafts(Object.fromEntries(rows.map((g) => [g.id, tiersToDraft(g.quantityPriceTiers)])))
      setFlavorDrafts(
        Object.fromEntries(rows.map((g) => [g.id, flavorTiersToDraft(g.quantityFlavorLimits ?? [])]))
      )
      if (rows.length > 0) {
        setExpandedId((prev) => prev ?? rows[0].id)
      }
    } catch (e) {
      toast({
        title: 'Erro ao carregar',
        description: e instanceof Error ? e.message : 'Tente novamente',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadGroups()
  }, [loadGroups])

  const createGroup = async () => {
    const tiers = draftToTiers(newTiers)
    if (!newName.trim() || tiers.length === 0) {
      toast({ title: 'Preencha nome e preços', variant: 'destructive' })
      return
    }
    setSavingId('new')
    try {
      const res = await fetch('/api/menu-editor/bulk-pricing-groups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newName.trim(),
          mixFlavors: newMixFlavors,
          quantityPriceTiers: tiers,
          quantityFlavorLimits: draftToFlavorTiers(newFlavorTiers),
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Erro ao criar')
      toast({ title: 'Grupo criado', variant: 'success' })
      setNewName('')
      setShowNewForm(false)
      await loadGroups()
    } catch (e) {
      toast({
        title: 'Erro ao criar',
        description: e instanceof Error ? e.message : 'Tente novamente',
        variant: 'destructive',
      })
    } finally {
      setSavingId(null)
    }
  }

  const saveGroup = async (group: BulkGroupRow) => {
    const tierDraft = drafts[group.id] ?? tiersToDraft(group.quantityPriceTiers)
    const tiers = draftToTiers(tierDraft)
    if (tiers.length === 0) {
      toast({ title: 'Informe ao menos um preço', variant: 'destructive' })
      return
    }
    setSavingId(group.id)
    try {
      const res = await fetch(`/api/menu-editor/bulk-pricing-groups/${group.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: group.name,
          mixFlavors: group.mixFlavors,
          quantityPriceTiers: tiers,
          quantityFlavorLimits: draftToFlavorTiers(flavorDrafts[group.id] ?? []),
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Erro ao salvar')
      toast({ title: 'Salvo', variant: 'success' })
      await loadGroups()
    } catch (e) {
      toast({
        title: 'Erro ao salvar',
        description: e instanceof Error ? e.message : 'Tente novamente',
        variant: 'destructive',
      })
    } finally {
      setSavingId(null)
    }
  }

  const deleteGroup = async (id: string) => {
    if (!window.confirm('Excluir este grupo?')) return
    setSavingId(id)
    try {
      const res = await fetch(`/api/menu-editor/bulk-pricing-groups/${id}`, { method: 'DELETE' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro ao excluir')
      toast({ title: 'Grupo excluído', variant: 'success' })
      await loadGroups()
    } catch (e) {
      toast({
        title: 'Erro ao excluir',
        description: e instanceof Error ? e.message : 'Tente novamente',
        variant: 'destructive',
      })
    } finally {
      setSavingId(null)
    }
  }

  const updateTier = (groupId: string, idx: number, field: keyof TierDraft, value: string) => {
    setDrafts((prev) => {
      const current = [...(prev[groupId] ?? [])]
      current[idx] = { ...current[idx], [field]: value }
      return { ...prev, [groupId]: current }
    })
  }

  const updateFlavorTier = (
    groupId: string,
    idx: number,
    field: keyof FlavorTierDraft,
    value: string
  ) => {
    setFlavorDrafts((prev) => {
      const current = [...(prev[groupId] ?? [])]
      current[idx] = { ...current[idx], [field]: value }
      return { ...prev, [groupId]: current }
    })
  }

  const renderPriceTiers = (
    groupId: string,
    tiers: TierDraft[],
    onAdd: () => void,
    onRemove: (idx: number) => void,
    onTierChange?: (idx: number, field: keyof TierDraft, value: string) => void
  ) => (
    <TierTable label="Preço por unidade" hint="Quanto custa cada salgado conforme a quantidade total.">
      {tiers.map((tier, idx) => (
        <div key={idx} className="flex flex-wrap items-center gap-2 rounded-lg bg-gray-50 px-2 py-1.5 dark:bg-gray-800/50">
          <span className="text-xs text-gray-500">A partir de</span>
          <Input
            type="number"
            min={1}
            value={tier.minQuantity}
            onChange={(e) =>
              onTierChange
                ? onTierChange(idx, 'minQuantity', e.target.value)
                : updateTier(groupId, idx, 'minQuantity', e.target.value)
            }
            className="h-8 w-20"
          />
          <span className="text-xs text-gray-500">un →</span>
          <MenuEditorMoneyInput
            value={tier.unitPrice}
            onChange={(next) =>
              onTierChange
                ? onTierChange(idx, 'unitPrice', next)
                : updateTier(groupId, idx, 'unitPrice', next)
            }
          />
          {tiers.length > 1 ? (
            <Button type="button" variant="ghost" size="sm" className="h-8 w-8 p-0" onClick={() => onRemove(idx)}>
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          ) : null}
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" onClick={onAdd}>
        <Plus className="mr-1 h-3.5 w-3.5" />
        Faixa de preço
      </Button>
    </TierTable>
  )

  const renderFlavorTiers = (
    groupId: string,
    tiers: FlavorTierDraft[],
    onAdd: () => void,
    onRemove: (idx: number) => void,
    onTierChange?: (idx: number, field: keyof FlavorTierDraft, value: string) => void
  ) => (
    <TierTable
      label="Limite de sabores"
      hint="Quantos sabores o cliente pode misturar (ex.: 30 un = 1 sabor, 100 un = 4 sabores)."
    >
      {tiers.length === 0 ? (
        <p className="text-xs text-gray-500">Sem limite — cliente pode misturar quantos sabores quiser.</p>
      ) : (
        tiers.map((tier, idx) => (
          <div key={idx} className="flex flex-wrap items-center gap-2 rounded-lg bg-violet-50/60 px-2 py-1.5 dark:bg-violet-950/20">
            <span className="text-xs text-gray-500">A partir de</span>
            <Input
              type="number"
              min={1}
              value={tier.minQuantity}
              onChange={(e) =>
                onTierChange
                  ? onTierChange(idx, 'minQuantity', e.target.value)
                  : updateFlavorTier(groupId, idx, 'minQuantity', e.target.value)
              }
              className="h-8 w-20"
            />
            <span className="text-xs text-gray-500">un → máx.</span>
            <Input
              type="number"
              min={1}
              value={tier.maxFlavors}
              onChange={(e) =>
                onTierChange
                  ? onTierChange(idx, 'maxFlavors', e.target.value)
                  : updateFlavorTier(groupId, idx, 'maxFlavors', e.target.value)
              }
              className="h-8 w-16"
            />
            <span className="text-xs text-gray-500">sabores</span>
            <Button type="button" variant="ghost" size="sm" className="h-8 w-8 p-0" onClick={() => onRemove(idx)}>
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        ))
      )}
      <Button type="button" variant="outline" size="sm" onClick={onAdd}>
        <Plus className="mr-1 h-3.5 w-3.5" />
        Faixa de sabores
      </Button>
    </TierTable>
  )

  if (loading) {
    return <div className="p-6 text-sm text-gray-500">Carregando…</div>
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4 sm:p-6">
      <div className="mb-4">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Pedidos de festa</h2>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Configure preços e limites de sabores para pedidos com quantidade livre (Cru / Frito).
        </p>
      </div>

      <details className="mb-5 rounded-lg border border-gray-200 bg-gray-50/50 dark:border-gray-700 dark:bg-gray-800/30">
        <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-gray-700 dark:text-gray-300">
          Como cadastrar os produtos
        </summary>
        <ol className="list-decimal space-y-1.5 px-4 pb-4 pl-8 text-xs text-gray-600 dark:text-gray-400">
          <li>Crie um produto para cada sabor (Coxinha, Kibe, Risole…).</li>
          <li>Em cada produto, adicione variações <strong>Cru</strong> e <strong>Frito</strong>.</li>
          <li>Vincule o grupo correto em cada variação (ex.: &quot;Salgados fritos&quot; na variação Frito).</li>
          <li>No cardápio, o cliente usa &quot;Montar pedido de festa&quot; para digitar a quantidade e escolher os sabores.</li>
        </ol>
      </details>

      <div className="space-y-2">
        {groups.map((group) => {
          const isOpen = expandedId === group.id
          const priceTiers = drafts[group.id] ?? tiersToDraft(group.quantityPriceTiers)
          const flavorTiers = flavorDrafts[group.id] ?? flavorTiersToDraft(group.quantityFlavorLimits ?? [])

          return (
            <div key={group.id} className="rounded-xl border border-gray-200 dark:border-gray-700">
              <button
                type="button"
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
                onClick={() => setExpandedId(isOpen ? null : group.id)}
              >
                <div className="min-w-0">
                  <p className="font-semibold text-gray-900 dark:text-white">{group.name}</p>
                  <p className="text-xs text-gray-500">
                    {group.variantsCount} variação(ões) · {priceTiers.length} faixa(s) de preço
                    {flavorTiers.length > 0 ? ` · ${flavorTiers.length} limite(s) de sabores` : ''}
                  </p>
                </div>
                <ChevronDown
                  className={cn('h-5 w-5 shrink-0 text-gray-400 transition-transform', isOpen && 'rotate-180')}
                />
              </button>

              {isOpen ? (
                <div className="border-t border-gray-200 px-4 pb-4 dark:border-gray-700">
                  <div className="mt-3">
                    <Label>Nome do grupo</Label>
                    <Input
                      value={group.name}
                      onChange={(e) =>
                        setGroups((prev) =>
                          prev.map((g) => (g.id === group.id ? { ...g, name: e.target.value } : g))
                        )
                      }
                      className="mt-1"
                    />
                  </div>
                  <label className="mt-3 flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={group.mixFlavors}
                      onChange={(e) =>
                        setGroups((prev) =>
                          prev.map((g) =>
                            g.id === group.id ? { ...g, mixFlavors: e.target.checked } : g
                          )
                        )
                      }
                    />
                    Misturar sabores no carrinho
                  </label>

                  {renderPriceTiers(
                    group.id,
                    priceTiers,
                    () =>
                      setDrafts((prev) => ({
                        ...prev,
                        [group.id]: [...(prev[group.id] ?? []), { minQuantity: '100', unitPrice: '0,00' }],
                      })),
                    (idx) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [group.id]: (prev[group.id] ?? []).filter((_, i) => i !== idx),
                      }))
                  )}

                  {renderFlavorTiers(
                    group.id,
                    flavorTiers,
                    () =>
                      setFlavorDrafts((prev) => ({
                        ...prev,
                        [group.id]: [...(prev[group.id] ?? []), { minQuantity: '100', maxFlavors: '2' }],
                      })),
                    (idx) =>
                      setFlavorDrafts((prev) => ({
                        ...prev,
                        [group.id]: (prev[group.id] ?? []).filter((_, i) => i !== idx),
                      }))
                  )}

                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      disabled={savingId === group.id}
                      onClick={() => void saveGroup(group)}
                    >
                      Salvar
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      disabled={savingId === group.id}
                      onClick={() => void deleteGroup(group.id)}
                    >
                      Excluir
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>
          )
        })}
      </div>

      {groups.length === 0 ? (
        <p className="mt-4 text-sm text-gray-500">Nenhum grupo cadastrado. Crie Cru e Frito abaixo.</p>
      ) : null}

      <div className="mt-6 border-t border-gray-200 pt-4 dark:border-gray-700">
        {!showNewForm ? (
          <Button type="button" variant="outline" onClick={() => setShowNewForm(true)}>
            <Plus className="mr-1 h-4 w-4" />
            Novo grupo (ex.: Salgados fritos)
          </Button>
        ) : (
          <div className="rounded-xl border border-dashed border-gray-300 p-4 dark:border-gray-600">
            <h3 className="text-sm font-semibold text-gray-900 dark:text-white">Novo grupo</h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <Label>Nome</Label>
                <Input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Ex.: Salgados fritos"
                  className="mt-1"
                />
              </div>
              <label className="mt-6 flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={newMixFlavors}
                  onChange={(e) => setNewMixFlavors(e.target.checked)}
                />
                Misturar sabores
              </label>
            </div>
            {renderPriceTiers(
              'new',
              newTiers,
              () => setNewTiers((p) => [...p, { minQuantity: '100', unitPrice: '0,00' }]),
              (idx) => setNewTiers((p) => p.filter((_, i) => i !== idx)),
              (idx, field, value) =>
                setNewTiers((prev) =>
                  prev.map((t, i) => (i === idx ? { ...t, [field]: value } : t))
                )
            )}
            {renderFlavorTiers(
              'new',
              newFlavorTiers,
              () => setNewFlavorTiers((p) => [...p, { minQuantity: '100', maxFlavors: '2' }]),
              (idx) => setNewFlavorTiers((p) => p.filter((_, i) => i !== idx)),
              (idx, field, value) =>
                setNewFlavorTiers((prev) =>
                  prev.map((t, i) => (i === idx ? { ...t, [field]: value } : t))
                )
            )}
            <div className="mt-4 flex gap-2">
              <Button type="button" disabled={savingId === 'new'} onClick={() => void createGroup()}>
                Criar
              </Button>
              <Button type="button" variant="outline" onClick={() => setShowNewForm(false)}>
                Cancelar
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
