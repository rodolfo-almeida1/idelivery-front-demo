'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { MenuTemplatePicker } from '@/components/tenant/MenuTemplatePicker'
import { getMenuTemplate, type MenuTemplateKey } from '@/lib/menu/menu-templates'
import {
  builderDraftToCustomSetup,
  createEmptyGroupDraft,
  menuTemplateToBuilderDraft,
  type BulkTemplateGroupDraft,
} from '@/lib/menu/bulk-template-builder'
import { toast } from '@/hooks/useToast'
import { ChevronDown, ChevronUp, Loader2, Plus, Trash2 } from 'lucide-react'

type Props = {
  selectedCount: number
  selectedIds: string[]
  onApplied: () => void
}

export function BulkMenuTemplateBuilder({ selectedCount, selectedIds, onApplied }: Props) {
  const [templateKey, setTemplateKey] = useState<MenuTemplateKey>('burger')
  const [groups, setGroups] = useState<BulkTemplateGroupDraft[]>(() => menuTemplateToBuilderDraft('burger'))
  const [replaceExisting, setReplaceExisting] = useState(true)
  const [loading, setLoading] = useState(false)
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})

  const template = useMemo(() => getMenuTemplate(templateKey), [templateKey])

  useEffect(() => {
    setGroups(menuTemplateToBuilderDraft(templateKey))
    setCollapsed({})
  }, [templateKey])

  const updateGroup = (id: string, patch: Partial<BulkTemplateGroupDraft>) => {
    setGroups((prev) =>
      prev.map((g) => {
        if (g.id !== id) return g
        const next = { ...g, ...patch }
        if (patch.name != null) {
          next.key =
            patch.name
              .toLowerCase()
              .normalize('NFD')
              .replace(/[\u0300-\u036f]/g, '')
              .replace(/[^a-z0-9]+/g, '-')
              .replace(/^-+|-+$/g, '')
              .slice(0, 48) || g.key
        }
        return next
      })
    )
  }

  const addGroup = () => {
    setGroups((prev) => [...prev, createEmptyGroupDraft(prev.length)])
  }

  const removeGroup = (id: string) => {
    setGroups((prev) => prev.filter((g) => g.id !== id))
  }

  const addItem = (groupId: string) => {
    setGroups((prev) =>
      prev.map((g) =>
        g.id === groupId
          ? {
              ...g,
              items: [...g.items, { id: `i-${Date.now()}`, name: '', price: '' }],
            }
          : g
      )
    )
  }

  const updateItem = (
    groupId: string,
    itemId: string,
    patch: Partial<{ name: string; price: string }>
  ) => {
    setGroups((prev) =>
      prev.map((g) =>
        g.id === groupId
          ? {
              ...g,
              items: g.items.map((it) => (it.id === itemId ? { ...it, ...patch } : it)),
            }
          : g
      )
    )
  }

  const removeItem = (groupId: string, itemId: string) => {
    setGroups((prev) =>
      prev.map((g) =>
        g.id === groupId ? { ...g, items: g.items.filter((it) => it.id !== itemId) } : g
      )
    )
  }

  const handleApply = async () => {
    if (selectedIds.length === 0) {
      toast({ title: 'Selecione produtos na lista', variant: 'destructive' })
      return
    }
    const setup = builderDraftToCustomSetup(groups)
    if (!setup.groups.length) {
      toast({ title: 'Adicione ao menos uma etapa com nome', variant: 'destructive' })
      return
    }
    if (!setup.items.length) {
      toast({ title: 'Adicione ao menos um item (ex.: Bacon) em alguma etapa', variant: 'destructive' })
      return
    }

    setLoading(true)
    try {
      const response = await fetch('/api/products/bulk-apply-template', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ids: selectedIds,
          templateKey,
          customSetup: setup,
          replaceExistingGroups: replaceExisting,
        }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Erro ao aplicar')
      const created = data.extrasCreated ?? 0
      const updatedPrices = data.extrasUpdated ?? 0
      toast({
        title: data.message || 'Modelo aplicado',
        description:
          updatedPrices > 0
            ? `${created} item(ns) novo(s), ${updatedPrices} preço(s) atualizado(s) em ${data.updated ?? 0} produto(s).`
            : `${created} item(ns) criado(s) em ${data.updated ?? 0} produto(s).`,
        variant: 'success',
      })
      onApplied()
    } catch (error) {
      toast({
        title: error instanceof Error ? error.message : 'Erro ao aplicar modelo',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-4">
      {templateKey.startsWith('pizza') && (
        <p className="text-xs text-amber-800 dark:text-amber-200 rounded-lg border border-amber-200/80 bg-amber-50/80 dark:border-amber-900/50 dark:bg-amber-950/30 px-3 py-2">
          Pizza: monte aqui <strong>bordas e adicionais</strong> para os sabores selecionados. Regras de 2/3 sabores ficam na{' '}
          <Link href="/menu/editor" className="font-medium underline">
            categoria
          </Link>
          .
        </p>
      )}
      <div>
        <p className="text-sm font-medium text-gray-900 dark:text-white">1. Escolha o tipo de modelo (ponto de partida)</p>
        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
          O desenho abaixo é só um rascunho — edite nomes, preços e etapas antes de aplicar.
        </p>
        <div className="mt-2">
          <MenuTemplatePicker compact value={templateKey} onChange={setTemplateKey} />
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-medium text-gray-900 dark:text-white">2. Monte etapas e itens</p>
          <Button type="button" variant="outline" size="sm" onClick={addGroup}>
            <Plus className="mr-1 h-3.5 w-3.5" />
            Nova etapa
          </Button>
        </div>

        <div className="mt-3 space-y-3">
          {groups.length === 0 ? (
            <p className="text-sm text-gray-500">Nenhuma etapa. Clique em &quot;Nova etapa&quot; ou escolha outro modelo.</p>
          ) : (
            groups.map((group, groupIndex) => {
              const isOpen = collapsed[group.id] !== true
              return (
                <div
                  key={group.id}
                  className="rounded-xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900/80 overflow-hidden"
                >
                  <div className="flex flex-wrap items-center gap-2 border-b border-gray-100 dark:border-gray-800 bg-gray-50/80 dark:bg-gray-800/50 px-3 py-2">
                    <button
                      type="button"
                      onClick={() => setCollapsed((c) => ({ ...c, [group.id]: isOpen }))}
                      className="p-1 text-gray-500 hover:text-gray-800 dark:hover:text-gray-200"
                    >
                      {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </button>
                    <Input
                      value={group.name}
                      onChange={(e) => updateGroup(group.id, { name: e.target.value })}
                      placeholder="Nome da etapa (ex.: Ponto da carne)"
                      className="flex-1 min-w-[140px] h-9 text-sm font-semibold"
                    />
                    <select
                      value={group.selectionType}
                      onChange={(e) =>
                        updateGroup(group.id, {
                          selectionType: e.target.value as BulkTemplateGroupDraft['selectionType'],
                        })
                      }
                      className="h-9 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 px-2 text-xs"
                    >
                      <option value="RADIO">Uma opção (ex.: ponto)</option>
                      <option value="CHECKBOX">Várias (ex.: adicionais)</option>
                      <option value="QUANTITY">Quantidade</option>
                    </select>
                    <Input
                      value={group.minRequired}
                      onChange={(e) => updateGroup(group.id, { minRequired: e.target.value })}
                      placeholder="Mín"
                      className="w-14 h-9 text-xs"
                      title="Mínimo obrigatório"
                    />
                    <Input
                      value={group.maxAllowed}
                      onChange={(e) => updateGroup(group.id, { maxAllowed: e.target.value })}
                      placeholder="Máx"
                      className="w-14 h-9 text-xs"
                      title="Máximo permitido (vazio = sem limite)"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-red-600 hover:text-red-700"
                      onClick={() => removeGroup(group.id)}
                      disabled={groups.length <= 1}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>

                  {isOpen && (
                    <div className="p-3 space-y-2">
                      {group.items.map((item) => (
                        <div key={item.id} className="flex flex-wrap items-center gap-2">
                          <span className="text-xs text-gray-400 w-4">{groupIndex + 1}.</span>
                          <Input
                            value={item.name}
                            onChange={(e) => updateItem(group.id, item.id, { name: e.target.value })}
                            placeholder="Nome (ex.: Bacon)"
                            className="flex-1 min-w-[120px] h-9 text-sm"
                          />
                          <div className="flex items-center gap-1">
                            <span className="text-xs text-gray-500">R$</span>
                            <Input
                              value={item.price}
                              onChange={(e) => updateItem(group.id, item.id, { price: e.target.value })}
                              placeholder="0,00"
                              className="w-20 h-9 text-sm"
                            />
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => removeItem(group.id, item.id)}
                            disabled={group.items.length <= 1}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-gray-400" />
                          </Button>
                        </div>
                      ))}
                      <Button type="button" variant="outline" size="sm" onClick={() => addItem(group.id)}>
                        <Plus className="mr-1 h-3.5 w-3.5" />
                        Item nesta etapa
                      </Button>
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2 border-t border-gray-200 dark:border-gray-700">
        <label className="inline-flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
          <input
            type="checkbox"
            checked={replaceExisting}
            onChange={(e) => setReplaceExisting(e.target.checked)}
            className="h-4 w-4 rounded"
          />
          Substituir etapas já existentes nos produtos
        </label>
        <Button
          type="button"
          disabled={loading || selectedCount === 0}
          onClick={() => void handleApply()}
          className="bg-emerald-600 hover:bg-emerald-700 text-white w-full sm:w-auto"
        >
          {loading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Aplicando...
            </>
          ) : (
            `Aplicar em ${selectedCount} produto(s) selecionado(s)`
          )}
        </Button>
      </div>
    </div>
  )
}
