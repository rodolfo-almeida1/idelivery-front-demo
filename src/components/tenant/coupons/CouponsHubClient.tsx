'use client'

import { useState, useTransition } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import {
  ChevronRight,
  Plus,
  Search,
  Pencil,
  Trash2,
} from 'lucide-react'
import { formatCurrency, formatDateTime } from '@/lib/utils/format'
import { CouponStatus, CouponType } from '@prisma/client'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Pagination } from '@/components/shared/Pagination'
import { DeleteConfirmDialog } from '@/components/shared/DeleteConfirmDialog'
import { deleteCoupon } from '@/server/actions/coupon'
import { toast } from '@/hooks/useToast'
import { CouponFormModal } from '@/components/tenant/coupons/CouponFormModal'
import { couponTypeLabel, formatCouponDiscount } from '@/lib/coupons/coupon-types'
import { cn } from '@/lib/utils'

interface CouponsHubClientProps {
  initialCoupons: Array<{
    id: string
    code: string
    type: CouponType
    value: number
    description: string | null
    minOrderValue: number | null
    usageLimit: number | null
    validUntil: Date | string | null
    status: CouponStatus
    _count?: { usages: number }
  }>
  total: number
  currentPage: number
  totalPages: number
  initialType?: CouponType
  initialSearch?: string
  tenantId: string
}

const TYPE_FILTER_OPTIONS: { value: string; label: string }[] = [
  { value: '', label: 'Todos os tipos' },
  { value: 'FIXED', label: 'Desconto fixo' },
  { value: 'PERCENTAGE', label: 'Desconto percentual' },
  { value: 'FREE_SHIPPING', label: 'Frete grátis' },
]

export function CouponsHubClient({
  initialCoupons,
  total,
  currentPage,
  totalPages,
  initialType,
  initialSearch,
  tenantId,
}: CouponsHubClientProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [isPending, startTransition] = useTransition()
  const [search, setSearch] = useState(initialSearch || '')
  const [typeFilter, setTypeFilter] = useState(initialType || '')
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)

  const pushFilters = (overrides?: { search?: string; type?: string; page?: string }) => {
    const params = new URLSearchParams(searchParams.toString())
    const s = overrides?.search ?? search
    const t = overrides?.type ?? typeFilter
    if (s) params.set('search', s)
    else params.delete('search')
    if (t) params.set('type', t)
    else params.delete('type')
    params.set('page', overrides?.page ?? '1')
    startTransition(() => router.push(`/coupons?${params.toString()}`))
  }

  const handlePageChange = (page: number) => {
    const params = new URLSearchParams(searchParams.toString())
    params.set('page', page.toString())
    startTransition(() => router.push(`/coupons?${params.toString()}`))
  }

  const handleDelete = async (couponId: string) => {
    const result = await deleteCoupon(couponId, tenantId)
    if (result.success) {
      toast({ title: 'Cupom excluído', variant: 'success' })
      router.refresh()
    } else {
      toast({ title: result.error || 'Erro ao excluir', variant: 'destructive' })
    }
    setDeletingId(null)
  }

  const openCreate = () => {
    setEditingId(null)
    setModalOpen(true)
  }

  const openEdit = (id: string) => {
    setEditingId(id)
    setModalOpen(true)
  }

  const getStatusBadge = (status: CouponStatus) => {
    switch (status) {
      case CouponStatus.ACTIVE:
        return 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300'
      case CouponStatus.INACTIVE:
        return 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300'
      default:
        return 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300'
    }
  }

  return (
    <>
      <div
        className={cn(
          'overflow-hidden rounded-2xl border shadow-sm',
          'border-gray-200 bg-white',
          'dark:border-gray-700 dark:bg-gray-900'
        )}
      >
        {/* —— Cupons de desconto —— */}
        <section className="border-b border-gray-100 p-5 sm:p-6 dark:border-gray-800">
          <div className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                Cupons de desconto
              </h2>
              <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                Gerencie os cupons de desconto disponíveis para os clientes.
              </p>
            </div>
            <div className="flex w-full flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center lg:w-auto lg:justify-end">
              <div className="relative min-w-0 flex-1 sm:min-w-[200px] sm:max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <Input
                  placeholder="Pesquisar cupons..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && pushFilters()}
                  className="pl-9 dark:bg-gray-800"
                />
              </div>
              <select
                value={typeFilter}
                onChange={(e) => {
                  setTypeFilter(e.target.value)
                  pushFilters({ type: e.target.value, page: '1' })
                }}
                className="h-10 rounded-lg border border-gray-200 bg-white px-3 text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-white"
              >
                <option value="">Tipo de cupom</option>
                {TYPE_FILTER_OPTIONS.filter((o) => o.value).map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              <Button
                onClick={openCreate}
                className="shrink-0 bg-blue-600 hover:bg-blue-700"
              >
                <Plus className="mr-1.5 h-4 w-4" />
                Novo Cupom
              </Button>
            </div>
          </div>

          {!initialCoupons?.length ? (
            <p className="py-12 text-center text-sm text-gray-500 dark:text-gray-400">
              Você ainda não criou nenhum cupom!
            </p>
          ) : (
            <div className="space-y-3">
              {initialCoupons.map((coupon) => (
                <div
                  key={coupon.id}
                  className="flex flex-col gap-3 rounded-xl border border-gray-100 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-gray-800 dark:bg-gray-800/30"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-gray-900 dark:text-white">
                        {coupon.code}
                      </span>
                      <span
                        className={cn(
                          'rounded-full px-2 py-0.5 text-xs font-medium',
                          getStatusBadge(coupon.status)
                        )}
                      >
                        {coupon.status === 'ACTIVE' ? 'Ativo' : coupon.status === 'INACTIVE' ? 'Inativo' : 'Expirado'}
                      </span>
                      <span className="text-xs text-gray-500 dark:text-gray-400">
                        {couponTypeLabel(coupon.type)}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">
                      {formatCouponDiscount(coupon.type, coupon.value)}
                      {coupon.minOrderValue != null && coupon.minOrderValue > 0 && (
                        <span className="text-gray-500">
                          {' '}
                          · mín. {formatCurrency(coupon.minOrderValue)}
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                      {coupon._count?.usages ?? 0} uso(s)
                      {coupon.usageLimit != null ? ` / ${coupon.usageLimit}` : ''}
                      {coupon.validUntil && (
                        <> · até {formatDateTime(coupon.validUntil)}</>
                      )}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => openEdit(coupon.id)}
                      className="gap-1"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Editar
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setDeletingId(coupon.id)}
                      className="gap-1 text-red-600 hover:text-red-700 dark:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Excluir
                    </Button>
                  </div>
                </div>
              ))}
              {totalPages > 1 && (
                <div className="pt-4">
                  <Pagination
                    currentPage={currentPage}
                    totalPages={totalPages}
                    onPageChange={handlePageChange}
                    totalItems={total}
                    itemsPerPage={20}
                  />
                </div>
              )}
            </div>
          )}

          {(search || typeFilter) && initialCoupons.length > 0 && (
            <div className="mt-4 flex justify-center">
              <Button
                variant="ghost"
                size="sm"
                disabled={isPending}
                onClick={() => {
                  setSearch('')
                  setTypeFilter('')
                  startTransition(() => router.push('/coupons'))
                }}
              >
                Limpar filtros
              </Button>
            </div>
          )}
        </section>

        {/* —— Cupons de disparos —— */}
        <section className="border-b border-gray-100 p-5 sm:p-6 dark:border-gray-800">
          <h2 className="text-lg font-bold text-gray-900 dark:text-white">
            Cupons de disparos
          </h2>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Visualize os cupons que estão sendo utilizados em disparos.
          </p>
          <p className="mt-4 text-sm text-gray-600 dark:text-gray-300">
            Você pode criar cupons de disparos na seção Disparos e Fidelização!
          </p>
          <Link
            href="/marketing/fidelidade"
            className="mt-4 flex w-full items-center justify-end rounded-xl border border-gray-200 px-4 py-3.5 text-sm font-medium text-gray-700 transition-colors hover:border-blue-300 hover:bg-blue-50/50 dark:border-gray-700 dark:text-gray-200 dark:hover:border-blue-700 dark:hover:bg-blue-950/20"
          >
            Ir para a seção de disparos
            <ChevronRight className="ml-1 h-4 w-4" />
          </Link>
        </section>

        {/* —— Cupons de anúncios —— */}
        <section className="p-5 sm:p-6">
          <h2 className="text-lg font-bold text-gray-900 dark:text-white">
            Cupons de Anúncios
          </h2>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Cupons utilizados no tráfego pago. Gerenciados na seção de Tráfego Pago.
          </p>
          <p className="mt-4 text-sm text-gray-600 dark:text-gray-300">
            Você pode criar cupons de Anúncios na seção de Tráfego Pago!
          </p>
          <Link
            href="/marketing/trafego-pago"
            className="mt-4 flex w-full items-center justify-end rounded-xl border border-gray-200 px-4 py-3.5 text-sm font-medium text-gray-700 transition-colors hover:border-blue-300 hover:bg-blue-50/50 dark:border-gray-700 dark:text-gray-200 dark:hover:border-blue-700 dark:hover:bg-blue-950/20"
          >
            Ir para Tráfego Pago
            <ChevronRight className="ml-1 h-4 w-4" />
          </Link>
        </section>
      </div>

      <CouponFormModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false)
          setEditingId(null)
        }}
        tenantId={tenantId}
        couponId={editingId}
        onSaved={() => router.refresh()}
      />

      <DeleteConfirmDialog
        open={deletingId !== null}
        onOpenChange={(open) => !open && setDeletingId(null)}
        onConfirm={() => deletingId && void handleDelete(deletingId)}
        title="Excluir cupom"
        description="Tem certeza que deseja excluir este cupom? Esta ação não pode ser desfeita."
      />
    </>
  )
}
