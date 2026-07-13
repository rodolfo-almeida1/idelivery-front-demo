'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { formatCurrency, formatDateTime } from '@/lib/utils/format'
import { Button } from '@/components/ui/button'
import { DeleteConfirmDialog } from '@/components/shared/DeleteConfirmDialog'
import { toast } from '@/hooks/useToast'
import {
  Calendar,
  Package,
  Percent,
  Plus,
  Sparkles,
  Tag,
} from 'lucide-react'

type PromoProduct = {
  id: string
  name: string
  image: string | null
  price: number
  comparePrice: number | null
  isActive: boolean
}

type PromotionRow = {
  id: string
  name: string
  description: string | null
  discountType: string
  discountValue: number
  startDate: string
  endDate: string
  isActive: boolean
  productIds: string[]
  products?: PromoProduct[]
}

function PromoSeal({ className }: { className?: string }) {
  return (
    <span
      className={`pointer-events-none absolute left-1 top-1 z-10 rounded-md bg-gradient-to-r from-amber-500 to-orange-600 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wide text-white shadow ring-1 ring-white/25 ${className ?? ''}`}
    >
      Promoção
    </span>
  )
}

export function PromotionsClient() {
  const [promotions, setPromotions] = useState<PromotionRow[]>([])
  const [loading, setLoading] = useState(true)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const loadPromotions = useCallback(async () => {
    try {
      const response = await fetch('/api/promotions')
      if (response.ok) {
        const data = await response.json()
        setPromotions(data.promotions || [])
      }
    } catch (error) {
      console.error('Error loading promotions:', error)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadPromotions()
  }, [loadPromotions])

  const handleDelete = async (promotionId: string) => {
    try {
      const response = await fetch(`/api/promotions/${promotionId}`, { method: 'DELETE' })
      const result = await response.json()
      if (response.ok) {
        toast({ title: 'Promoção removida', variant: 'success' })
        loadPromotions()
      } else {
        toast({ title: 'Erro', description: result.error || 'Erro ao excluir.', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erro', description: 'Falha ao excluir.', variant: 'destructive' })
    } finally {
      setDeletingId(null)
    }
  }

  const isLive = (promotion: PromotionRow) => {
    if (!promotion.isActive) return false
    const now = new Date()
    const start = new Date(promotion.startDate)
    const end = new Date(promotion.endDate)
    return now >= start && now <= end
  }

  const stats = useMemo(() => {
    const live = promotions.filter(isLive).length
    const totalProducts = new Set(promotions.flatMap((p) => p.productIds)).size
    return { live, total: promotions.length, totalProducts }
  }, [promotions])

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-12 w-12 animate-spin rounded-full border-2 border-amber-500 border-t-transparent" />
      </div>
    )
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid grid-cols-3 gap-3 sm:max-w-lg">
          <div className="rounded-xl border border-slate-200 bg-white px-3 py-3 text-center dark:border-slate-700 dark:bg-slate-900">
            <p className="text-2xl font-black text-amber-600 dark:text-amber-400">{stats.total}</p>
            <p className="text-[10px] font-semibold uppercase text-slate-500">Campanhas</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-3 py-3 text-center dark:border-slate-700 dark:bg-slate-900">
            <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400">{stats.live}</p>
            <p className="text-[10px] font-semibold uppercase text-slate-500">No ar agora</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-3 py-3 text-center dark:border-slate-700 dark:bg-slate-900">
            <p className="text-2xl font-black text-slate-800 dark:text-slate-100">{stats.totalProducts}</p>
            <p className="text-[10px] font-semibold uppercase text-slate-500">SKUs únicos</p>
          </div>
        </div>
        <Link href="/promotions/new">
          <Button className="w-full gap-2 bg-gradient-to-r from-amber-500 to-orange-600 px-6 text-white shadow-lg hover:from-amber-600 hover:to-orange-700 sm:w-auto">
            <Plus className="h-4 w-4" />
            Nova promoção
          </Button>
        </Link>
      </div>

      {promotions.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/80 p-12 text-center dark:border-slate-600 dark:bg-slate-900/40">
          <Sparkles className="mx-auto mb-4 h-14 w-14 text-amber-500 opacity-80" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Nenhuma campanha ainda</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-600 dark:text-slate-400">
            Crie uma promoção com datas, desconto e produtos. O cardápio mostra o selo <strong>Promoção</strong> nas
            fotos dos itens enquanto a campanha estiver vigente.
          </p>
          <Link href="/promotions/new" className="mt-6 inline-block">
            <Button className="bg-gradient-to-r from-amber-500 to-orange-600 text-white">Criar primeira promoção</Button>
          </Link>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {promotions.map((promotion) => {
            const live = isLive(promotion)
            const chips = promotion.products?.length ? promotion.products : []
            return (
              <div
                key={promotion.id}
                className={`flex flex-col overflow-hidden rounded-2xl border-2 bg-white shadow-lg transition-all dark:bg-slate-900 ${
                  live
                    ? 'border-amber-400 shadow-amber-200/40 dark:border-amber-500 dark:shadow-amber-900/20'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-5 dark:border-slate-800">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate text-lg font-bold text-slate-900 dark:text-white">{promotion.name}</h3>
                      {live ? (
                        <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
                          No ar
                        </span>
                      ) : promotion.isActive ? (
                        <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                          Fora da vigência
                        </span>
                      ) : (
                        <span className="shrink-0 rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-600 dark:bg-slate-700 dark:text-slate-400">
                          Inativa
                        </span>
                      )}
                    </div>
                    {promotion.description ? (
                      <p className="mt-1 line-clamp-2 text-sm text-slate-600 dark:text-slate-400">
                        {promotion.description}
                      </p>
                    ) : null}
                  </div>
                  <Tag className="h-8 w-8 shrink-0 text-amber-500 opacity-60" />
                </div>

                <div className="space-y-3 p-5">
                  <div className="flex flex-wrap gap-3 text-sm text-slate-700 dark:text-slate-300">
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1 font-semibold text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
                      <Percent className="h-4 w-4" />
                      {promotion.discountType === 'PERCENTAGE'
                        ? `${promotion.discountValue}%`
                        : formatCurrency(promotion.discountValue)}
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
                      <Calendar className="h-4 w-4" />
                      {formatDateTime(promotion.startDate)} — {formatDateTime(promotion.endDate)}
                    </span>
                  </div>

                  <div>
                    <p className="mb-2 flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                      <Package className="h-3.5 w-3.5" />
                      Produtos ({promotion.productIds.length})
                    </p>
                    {chips.length === 0 ? (
                      <p className="text-xs text-amber-700 dark:text-amber-400">Nenhum produto vinculado — edite para adicionar.</p>
                    ) : (
                      <div className="flex gap-2 overflow-x-auto pb-1">
                        {chips.slice(0, 12).map((p) => (
                          <div
                            key={p.id}
                            className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-600 dark:bg-slate-800"
                            title={p.name}
                          >
                            {p.image ? (
                              <Image src={p.image} alt="" fill className="object-cover" sizes="64px" />
                            ) : (
                              <div className="flex h-full items-center justify-center text-xl opacity-40">🍽</div>
                            )}
                            <PromoSeal />
                          </div>
                        ))}
                        {promotion.productIds.length > 12 ? (
                          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-dashed border-slate-300 text-xs font-bold text-slate-500 dark:border-slate-600">
                            +{promotion.productIds.length - 12}
                          </div>
                        ) : null}
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-auto flex gap-2 border-t border-slate-100 p-4 dark:border-slate-800">
                  <Link href={`/promotions/${promotion.id}/edit`} className="flex-1">
                    <Button variant="outline" className="w-full dark:border-slate-600">
                      Editar
                    </Button>
                  </Link>
                  <Button variant="destructive" size="sm" onClick={() => setDeletingId(promotion.id)}>
                    Excluir
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <DeleteConfirmDialog
        open={deletingId !== null}
        onOpenChange={(open) => !open && setDeletingId(null)}
        onConfirm={() => deletingId && handleDelete(deletingId)}
        title="Excluir promoção"
        description="Esta ação remove a campanha. O selo no cardápio deixa de considerar estes vínculos."
      />
    </div>
  )
}
