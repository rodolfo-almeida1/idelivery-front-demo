'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { X, HelpCircle, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from '@/hooks/useToast'
import { createCoupon, updateCoupon } from '@/server/actions/coupon'
import type { CouponType } from '@prisma/client'
import {
  COUPON_TYPE_OPTIONS,
  formatMoneyBrInput,
  parseMoneyBrInput,
  type CouponFormType,
} from '@/lib/coupons/coupon-types'
import { cn } from '@/lib/utils'

function BlueSwitch({
  id,
  checked,
  onChange,
  'aria-label': ariaLabel,
}: {
  id: string
  checked: boolean
  onChange: (v: boolean) => void
  'aria-label': string
}) {
  return (
    <button
      type="button"
      id={id}
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex h-8 w-[3.25rem] shrink-0 cursor-pointer rounded-full transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2',
        'dark:focus-visible:ring-offset-gray-900',
        checked ? 'bg-blue-600' : 'bg-gray-300 dark:bg-gray-600'
      )}
    >
      <span
        aria-hidden
        className={cn(
          'pointer-events-none absolute top-1 h-6 w-6 rounded-full bg-white shadow-md transition-transform duration-200',
          checked ? 'translate-x-[1.35rem]' : 'translate-x-1'
        )}
      />
    </button>
  )
}

export type CouponFormPayload = {
  code: string
  type: CouponFormType
  value: number
  minOrderValue: number | null
  status: 'ACTIVE' | 'INACTIVE'
  showOnMenu: boolean
  firstPurchaseOnly: boolean
  usageLimit: number | null
  userUsageLimit: number | null
  validUntil: Date | null
  maxDiscount: number | null
}

const defaultForm = (): Omit<CouponFormPayload, 'status'> & { status: 'ACTIVE' | 'INACTIVE' } => ({
  code: '',
  type: 'FIXED',
  value: 0,
  minOrderValue: null,
  status: 'ACTIVE',
  showOnMenu: false,
  firstPurchaseOnly: false,
  usageLimit: null,
  userUsageLimit: 1,
  validUntil: null,
  maxDiscount: null,
})

interface CouponFormModalProps {
  open: boolean
  onClose: () => void
  tenantId: string
  couponId?: string | null
  onSaved: () => void
}

export function CouponFormModal({
  open,
  onClose,
  tenantId,
  couponId,
  onSaved,
}: CouponFormModalProps) {
  const isEdit = Boolean(couponId)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState(defaultForm)
  const [valueInput, setValueInput] = useState('0,00')
  const [minOrderInput, setMinOrderInput] = useState('0,00')
  const [maxDiscountInput, setMaxDiscountInput] = useState('')
  const [limitTotalUses, setLimitTotalUses] = useState(false)
  const [limitPerCustomer, setLimitPerCustomer] = useState(true)
  const [hasExpiry, setHasExpiry] = useState(false)
  const [expiryInput, setExpiryInput] = useState('')
  const [totalUsesInput, setTotalUsesInput] = useState('100')
  const [perCustomerInput, setPerCustomerInput] = useState('1')

  const resetForm = useCallback(() => {
    setForm(defaultForm())
    setValueInput('0,00')
    setMinOrderInput('0,00')
    setMaxDiscountInput('')
    setLimitTotalUses(false)
    setLimitPerCustomer(true)
    setHasExpiry(false)
    setExpiryInput('')
    setTotalUsesInput('100')
    setPerCustomerInput('1')
  }, [])

  useEffect(() => {
    if (!open) return
    if (!couponId) {
      resetForm()
      return
    }
    let cancelled = false
    setLoading(true)
    fetch(`/api/coupons/${couponId}`)
      .then((r) => r.json())
      .then((data) => {
        if (cancelled || !data.coupon) return
        const c = data.coupon
        setForm({
          code: c.code,
          type: c.type as CouponFormType,
          value: c.value,
          minOrderValue: c.minOrderValue,
          status: c.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
          showOnMenu: Boolean(c.showOnMenu),
          firstPurchaseOnly: Boolean(c.firstPurchaseOnly),
          usageLimit: c.usageLimit,
          userUsageLimit: c.userUsageLimit ?? 1,
          validUntil: c.validUntil ? new Date(c.validUntil) : null,
          maxDiscount: c.maxDiscount,
        })
        setValueInput(
          c.type === 'PERCENTAGE' ? String(c.value) : formatMoneyBrInput(c.value)
        )
        setMinOrderInput(formatMoneyBrInput(c.minOrderValue ?? 0))
        setMaxDiscountInput(c.maxDiscount != null ? formatMoneyBrInput(c.maxDiscount) : '')
        setLimitTotalUses(c.usageLimit != null)
        setLimitPerCustomer(c.userUsageLimit != null)
        setTotalUsesInput(c.usageLimit != null ? String(c.usageLimit) : '100')
        setPerCustomerInput(String(c.userUsageLimit ?? 1))
        setHasExpiry(Boolean(c.validUntil))
        if (c.validUntil) {
          const d = new Date(c.validUntil)
          setExpiryInput(d.toISOString().slice(0, 16))
        }
      })
      .catch(() => toast({ title: 'Erro ao carregar cupom', variant: 'destructive' }))
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [open, couponId, resetForm])

  const needsValue = form.type === 'FIXED' || form.type === 'PERCENTAGE'
  const isPercent = form.type === 'PERCENTAGE'

  const canSave = useMemo(() => {
    if (!form.code.trim()) return false
    if (form.type === 'GIFT') return false
    if (needsValue) {
      const v = isPercent ? parseFloat(valueInput.replace(',', '.')) : parseMoneyBrInput(valueInput)
      if (isNaN(v) || v <= 0) return false
    }
    if (limitTotalUses && (!totalUsesInput || parseInt(totalUsesInput, 10) < 1)) return false
    if (limitPerCustomer && (!perCustomerInput || parseInt(perCustomerInput, 10) < 1)) return false
    if (hasExpiry && !expiryInput) return false
    return true
  }, [
    form.code,
    form.type,
    needsValue,
    isPercent,
    valueInput,
    limitTotalUses,
    totalUsesInput,
    limitPerCustomer,
    perCustomerInput,
    hasExpiry,
    expiryInput,
  ])

  const handleSave = async () => {
    if (!canSave || !tenantId) return
    if (form.type === 'GIFT') {
      toast({ title: 'Brinde em breve', variant: 'destructive' })
      return
    }

    const value = isPercent
      ? parseFloat(valueInput.replace(',', '.'))
      : form.type === 'FREE_SHIPPING'
        ? 0
        : parseMoneyBrInput(valueInput)

    const payload = {
      code: form.code.trim().toUpperCase(),
      type: form.type as CouponType,
      value,
      minOrderValue: parseMoneyBrInput(minOrderInput) || null,
      maxDiscount:
        form.type === 'PERCENTAGE' && maxDiscountInput
          ? parseMoneyBrInput(maxDiscountInput)
          : null,
      usageLimit: limitTotalUses ? parseInt(totalUsesInput, 10) : null,
      userUsageLimit: limitPerCustomer ? parseInt(perCustomerInput, 10) : null,
      validUntil: hasExpiry && expiryInput ? new Date(expiryInput) : null,
      status: form.status,
      showOnMenu: form.showOnMenu,
      firstPurchaseOnly: form.firstPurchaseOnly,
    }

    setSaving(true)
    try {
      const result = isEdit
        ? await updateCoupon(couponId!, tenantId, payload)
        : await createCoupon(tenantId, payload)
      if (result.success) {
        toast({
          title: isEdit ? 'Cupom atualizado!' : 'Cupom criado!',
          variant: 'success',
        })
        onSaved()
        onClose()
        resetForm()
      } else {
        toast({ title: result.error || 'Erro ao salvar', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erro ao salvar cupom', variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="coupon-modal-title"
    >
      <div
        className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xl dark:border-gray-700 dark:bg-gray-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-gray-100 px-6 py-4 dark:border-gray-800">
          <h2 id="coupon-modal-title" className="text-lg font-bold text-gray-900 dark:text-white">
            {isEdit ? 'Editar cupom' : 'Novo cupom'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
          {loading ? (
            <div className="flex justify-center py-16">
              <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <Label htmlFor="coupon-code">Código do cupom</Label>
                  <Input
                    id="coupon-code"
                    value={form.code}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))
                    }
                    placeholder="Ex: DESCONTO10"
                    className="mt-1.5 uppercase dark:bg-gray-800"
                  />
                </div>
                <div className="flex items-center gap-3 pb-1">
                  <BlueSwitch
                    id="coupon-active"
                    checked={form.status === 'ACTIVE'}
                    onChange={(v) =>
                      setForm((f) => ({ ...f, status: v ? 'ACTIVE' : 'INACTIVE' }))
                    }
                    aria-label="Cupom ativo"
                  />
                  <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                    Ativo
                  </span>
                </div>
              </div>

              <div>
                <p className="mb-3 text-sm font-semibold text-gray-900 dark:text-white">
                  Tipo do cupom
                </p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {COUPON_TYPE_OPTIONS.map((opt) => {
                    const Icon = opt.icon
                    const selected = form.type === opt.value
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        disabled={opt.disabled}
                        title={opt.hint}
                        onClick={() => {
                          if (opt.disabled) return
                          setForm((f) => ({ ...f, type: opt.value }))
                        }}
                        className={cn(
                          'flex flex-col items-center gap-2 rounded-xl border px-2 py-3 text-center text-xs font-medium transition-all',
                          selected
                            ? 'border-blue-600 bg-blue-50 text-blue-700 ring-1 ring-blue-600/30 dark:bg-blue-950/40 dark:text-blue-300'
                            : 'border-gray-200 text-gray-600 hover:border-gray-300 dark:border-gray-700 dark:text-gray-400',
                          opt.disabled && 'cursor-not-allowed opacity-50'
                        )}
                      >
                        <Icon className={cn('h-5 w-5', selected && 'text-blue-600')} />
                        {opt.label}
                        {opt.hint && (
                          <span className="text-[10px] text-amber-600 dark:text-amber-400">
                            {opt.hint}
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>

              {needsValue && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="coupon-value">
                      {isPercent ? 'Percentual do desconto' : 'Valor do desconto'}
                    </Label>
                    <Input
                      id="coupon-value"
                      value={valueInput}
                      onChange={(e) => {
                        const raw = e.target.value
                        if (isPercent) {
                          setValueInput(raw.replace(/[^\d.,]/g, ''))
                        } else {
                          setValueInput(formatMoneyBrInput(parseMoneyBrInput(raw)))
                        }
                      }}
                      placeholder={isPercent ? '10' : '0,00'}
                      className="mt-1.5 dark:bg-gray-800"
                    />
                  </div>
                  {isPercent && (
                    <div>
                      <Label htmlFor="max-discount">Desconto máximo (opcional)</Label>
                      <Input
                        id="max-discount"
                        value={maxDiscountInput}
                        onChange={(e) =>
                          setMaxDiscountInput(
                            formatMoneyBrInput(parseMoneyBrInput(e.target.value))
                          )
                        }
                        placeholder="0,00"
                        className="mt-1.5 dark:bg-gray-800"
                      />
                    </div>
                  )}
                </div>
              )}

              <div>
                <Label htmlFor="min-order">Valor mínimo da compra (sem frete)</Label>
                <Input
                  id="min-order"
                  value={minOrderInput}
                  onChange={(e) =>
                    setMinOrderInput(formatMoneyBrInput(parseMoneyBrInput(e.target.value)))
                  }
                  placeholder="0,00"
                  className="mt-1.5 dark:bg-gray-800"
                />
              </div>

              <div className="flex items-center gap-3">
                <BlueSwitch
                  id="show-on-menu"
                  checked={form.showOnMenu}
                  onChange={(v) => setForm((f) => ({ ...f, showOnMenu: v }))}
                  aria-label="Exibir cupom no cardápio"
                />
                <span className="flex items-center gap-1.5 text-sm text-gray-700 dark:text-gray-300">
                  Exibir cupom no cardápio
                  <HelpCircle className="h-4 w-4 text-gray-400" aria-hidden />
                </span>
              </div>

              <div className="border-t border-gray-100 pt-5 dark:border-gray-800">
                <p className="mb-4 text-sm font-semibold text-gray-900 dark:text-white">
                  Limites de uso do cupom
                </p>
                <div className="space-y-4">
                  <label className="flex cursor-pointer items-start gap-3">
                    <input
                      type="checkbox"
                      checked={limitTotalUses}
                      onChange={(e) => setLimitTotalUses(e.target.checked)}
                      className="mt-1 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span className="text-sm text-gray-700 dark:text-gray-300">
                      Limitar o cupom pela quantidade total de usos
                    </span>
                  </label>
                  {limitTotalUses && (
                    <Input
                      type="number"
                      min={1}
                      value={totalUsesInput}
                      onChange={(e) => setTotalUsesInput(e.target.value)}
                      placeholder="Quantidade total"
                      className="ml-7 max-w-[140px] dark:bg-gray-800"
                    />
                  )}

                  <label className="flex cursor-pointer items-start gap-3">
                    <input
                      type="checkbox"
                      checked={limitPerCustomer}
                      onChange={(e) => setLimitPerCustomer(e.target.checked)}
                      className="mt-1 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span className="text-sm text-gray-700 dark:text-gray-300">
                      Limitar o cupom pela quantidade de usos por cliente
                    </span>
                  </label>
                  {limitPerCustomer && (
                    <div className="ml-7 flex items-center gap-2">
                      <Label htmlFor="per-customer" className="text-xs text-gray-500">
                        Usos por cliente
                      </Label>
                      <Input
                        id="per-customer"
                        type="number"
                        min={1}
                        value={perCustomerInput}
                        onChange={(e) => setPerCustomerInput(e.target.value)}
                        className="max-w-[80px] dark:bg-gray-800"
                      />
                    </div>
                  )}

                  <label className="flex cursor-pointer items-start gap-3">
                    <input
                      type="checkbox"
                      checked={hasExpiry}
                      onChange={(e) => setHasExpiry(e.target.checked)}
                      className="mt-1 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span className="text-sm text-gray-700 dark:text-gray-300">
                      Cupom com data de validade
                    </span>
                  </label>
                  {hasExpiry && (
                    <Input
                      type="datetime-local"
                      value={expiryInput}
                      onChange={(e) => setExpiryInput(e.target.value)}
                      className="ml-7 max-w-xs dark:bg-gray-800"
                    />
                  )}

                  <label className="flex cursor-pointer items-start gap-3">
                    <input
                      type="checkbox"
                      checked={form.firstPurchaseOnly}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, firstPurchaseOnly: e.target.checked }))
                      }
                      className="mt-1 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span className="text-sm text-gray-700 dark:text-gray-300">
                      Cupom válido somente para primeira compra
                    </span>
                  </label>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="flex shrink-0 justify-end gap-3 border-t border-gray-100 px-6 py-4 dark:border-gray-800">
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={() => void handleSave()}
            disabled={!canSave || saving || loading}
            className="bg-blue-600 hover:bg-blue-700"
          >
            {saving ? 'Salvando...' : 'Salvar cupom'}
          </Button>
        </div>
      </div>
    </div>
  )
}
