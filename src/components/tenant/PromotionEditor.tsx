'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, Megaphone } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from '@/hooks/useToast'
import { PromotionProductPicker } from '@/components/tenant/PromotionProductPicker'

type FormState = {
  name: string
  description: string
  discountType: 'PERCENTAGE' | 'FIXED'
  discountValue: string
  startDate: string
  startTime: string
  endDate: string
  endTime: string
  isActive: boolean
  productIds: string[]
}

const emptyForm = (): FormState => ({
  name: '',
  description: '',
  discountType: 'PERCENTAGE',
  discountValue: '',
  startDate: '',
  startTime: '00:00',
  endDate: '',
  endTime: '23:59',
  isActive: true,
  productIds: [],
})

export function PromotionEditor({ promotionId }: { promotionId?: string }) {
  const router = useRouter()
  const isEdit = Boolean(promotionId)
  const [loading, setLoading] = useState(isEdit)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState<FormState>(emptyForm)

  useEffect(() => {
    if (!promotionId) return
    let cancelled = false
    ;(async () => {
      try {
        const res = await fetch(`/api/promotions/${promotionId}`)
        if (!res.ok) {
          router.replace('/promotions')
          return
        }
        const data = await res.json()
        const p = data.promotion
        const start = new Date(p.startDate)
        const end = new Date(p.endDate)
        if (cancelled) return
        setForm({
          name: p.name || '',
          description: p.description || '',
          discountType: p.discountType === 'FIXED' ? 'FIXED' : 'PERCENTAGE',
          discountValue: String(p.discountValue ?? ''),
          startDate: start.toISOString().slice(0, 10),
          startTime: start.toTimeString().slice(0, 5),
          endDate: end.toISOString().slice(0, 10),
          endTime: end.toTimeString().slice(0, 5),
          isActive: p.isActive !== false,
          productIds: Array.isArray(p.productIds) ? [...p.productIds] : [],
        })
      } catch {
        router.replace('/promotions')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [promotionId, router])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.name.trim()) {
      toast({ title: 'Nome é obrigatório', variant: 'destructive' })
      return
    }
    const val = parseFloat(form.discountValue)
    if (Number.isNaN(val) || val < 0) {
      toast({ title: 'Valor do desconto inválido', variant: 'destructive' })
      return
    }
    if (form.discountType === 'PERCENTAGE' && val > 100) {
      toast({ title: 'Percentual não pode ser maior que 100', variant: 'destructive' })
      return
    }
    const start = new Date(`${form.startDate}T${form.startTime}`)
    const end = new Date(`${form.endDate}T${form.endTime}`)
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      toast({ title: 'Datas inválidas', variant: 'destructive' })
      return
    }
    if (end <= start) {
      toast({ title: 'Data fim deve ser depois da data início', variant: 'destructive' })
      return
    }
    if (form.productIds.length === 0) {
      toast({ title: 'Selecione ao menos um produto', variant: 'destructive' })
      return
    }

    setSaving(true)
    try {
      const body = {
        name: form.name.trim(),
        description: form.description.trim() || null,
        discountType: form.discountType,
        discountValue: val,
        startDate: start.toISOString(),
        endDate: end.toISOString(),
        isActive: form.isActive,
        productIds: form.productIds,
      }
      const url = isEdit ? `/api/promotions/${promotionId}` : '/api/promotions'
      const method = isEdit ? 'PUT' : 'POST'
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Erro ao salvar')
      toast({ title: isEdit ? 'Promoção atualizada!' : 'Promoção criada!', variant: 'success' })
      router.push('/promotions')
      router.refresh()
    } catch (err) {
      toast({ title: err instanceof Error ? err.message : 'Erro ao salvar', variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="flex w-full justify-center p-16">
        <div className="h-12 w-12 animate-spin rounded-full border-2 border-amber-500 border-t-transparent" />
      </div>
    )
  }

  return (
    <div className="w-full max-w-4xl">
      <div className="mb-6 mobile-title-padding">
        <Link
          href="/promotions"
          className="mb-4 inline-flex items-center gap-2 text-sm text-slate-600 hover:text-amber-600 dark:text-slate-400 dark:hover:text-amber-400"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar para promoções
        </Link>
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-lg">
            <Megaphone className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white md:text-3xl">
              {isEdit ? 'Editar promoção' : 'Nova promoção'}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Defina vigência, desconto e produtos. No cardápio público aparece o selo <strong>Promoção</strong> na
              foto dos itens incluídos (e também quando o produto tem preço &quot;De/Por&quot;).
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={submit} className="space-y-8">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-900">
          <h2 className="mb-4 text-lg font-semibold text-slate-900 dark:text-white">Dados gerais</h2>
          <div className="space-y-4">
            <div>
              <Label htmlFor="name">Nome *</Label>
              <Input
                id="name"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Ex.: Semana do Hambúrguer"
                required
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="description">Descrição</Label>
              <Input
                id="description"
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="Texto opcional para a equipa (não aparece no cardápio)"
                className="mt-1"
              />
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <Label>Tipo de desconto</Label>
                <select
                  value={form.discountType}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, discountType: e.target.value as 'PERCENTAGE' | 'FIXED' }))
                  }
                  className="mt-1 flex h-10 w-full rounded-md border border-input bg-background px-3 py-2"
                >
                  <option value="PERCENTAGE">Percentual (%)</option>
                  <option value="FIXED">Valor fixo (R$)</option>
                </select>
              </div>
              <div>
                <Label htmlFor="discountValue">Valor *</Label>
                <Input
                  id="discountValue"
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.discountValue}
                  onChange={(e) => setForm((f) => ({ ...f, discountValue: e.target.value }))}
                  placeholder={form.discountType === 'PERCENTAGE' ? '15' : '5.00'}
                  required
                  className="mt-1"
                />
              </div>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <Label htmlFor="startDate">Início *</Label>
                <div className="mt-1 flex gap-2">
                  <Input
                    id="startDate"
                    type="date"
                    value={form.startDate}
                    onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))}
                    required
                  />
                  <Input
                    type="time"
                    value={form.startTime}
                    onChange={(e) => setForm((f) => ({ ...f, startTime: e.target.value }))}
                    className="w-32 shrink-0"
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="endDate">Fim *</Label>
                <div className="mt-1 flex gap-2">
                  <Input
                    id="endDate"
                    type="date"
                    value={form.endDate}
                    onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value }))}
                    required
                  />
                  <Input
                    type="time"
                    value={form.endTime}
                    onChange={(e) => setForm((f) => ({ ...f, endTime: e.target.value }))}
                    className="w-32 shrink-0"
                  />
                </div>
              </div>
            </div>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
                className="rounded border-slate-300"
              />
              <span className="text-sm font-medium text-slate-800 dark:text-slate-200">Promoção ativa</span>
            </label>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-900">
          <h2 className="mb-1 text-lg font-semibold text-slate-900 dark:text-white">Produtos em promoção *</h2>
          <p className="mb-4 text-sm text-slate-600 dark:text-slate-400">
            Toque para marcar/desmarcar. O selo laranja <strong>Promoção</strong> aparece na imagem desses itens no
            cardápio enquanto a campanha estiver vigente.
          </p>
          <PromotionProductPicker
            selectedIds={form.productIds}
            onChange={(productIds) => setForm((f) => ({ ...f, productIds }))}
          />
        </div>

        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={saving} className="bg-gradient-to-r from-amber-500 to-orange-600 text-white">
            {saving ? 'Salvando…' : isEdit ? 'Salvar alterações' : 'Criar promoção'}
          </Button>
          <Link href="/promotions">
            <Button type="button" variant="outline">
              Cancelar
            </Button>
          </Link>
        </div>
      </form>
    </div>
  )
}
