'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from 'sonner'
import { formatCurrency } from '@/lib/utils/format'

export function AffiliatePayoutRequestForm({
  available,
  minPayoutBrl,
  feeBrl,
  hasPendingPayout,
}: {
  available: number
  minPayoutBrl: number
  feeBrl: number
  hasPendingPayout: boolean
}) {
  const router = useRouter()
  const [amount, setAmount] = useState('')
  const [pixKey, setPixKey] = useState('')
  const [pixKeyType, setPixKeyType] = useState('EMAIL')
  const [loading, setLoading] = useState(false)

  const gross = Number(amount.replace(',', '.'))
  const netPreview = Number.isFinite(gross) ? Math.max(0, gross - feeBrl) : 0

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    try {
      const res = await fetch('/api/affiliate/payouts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: gross,
          pixKey,
          pixKeyType,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || 'Erro ao solicitar')
        return
      }
      toast.success('Pedido de saque enviado. Aguarde a aprovação do financeiro.')
      setAmount('')
      setPixKey('')
      router.refresh()
    } catch {
      toast.error('Erro de rede')
    } finally {
      setLoading(false)
    }
  }

  if (hasPendingPayout) {
    return (
      <p className="text-sm text-amber-700 dark:text-amber-300 font-medium">
        Você já tem um saque em análise. Aguarde o resultado antes de solicitar outro.
      </p>
    )
  }

  if (available < minPayoutBrl) {
    return (
      <p className="text-sm text-slate-600 dark:text-slate-400">
        Disponível para saque: <strong>{formatCurrency(available)}</strong>. Acumule pelo menos{' '}
        <strong>{formatCurrency(minPayoutBrl)}</strong> (líquido de comissões provisionadas menos saques já
        pagos) para solicitar.
      </p>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 max-w-md">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label htmlFor="payout-amt">Valor (R$)</Label>
          <Input
            id="payout-amt"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0,00"
            required
            className="rounded-xl"
          />
        </div>
        <div className="space-y-1.5">
          <Label>Tipo da chave PIX</Label>
          <select
            value={pixKeyType}
            onChange={(e) => setPixKeyType(e.target.value)}
            className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
          >
            <option value="EMAIL">E-mail</option>
            <option value="CPF">CPF</option>
            <option value="CNPJ">CNPJ</option>
            <option value="PHONE">Telefone</option>
            <option value="RANDOM">Chave aleatória</option>
          </select>
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="payout-pix">Chave PIX</Label>
        <Input
          id="payout-pix"
          value={pixKey}
          onChange={(e) => setPixKey(e.target.value)}
          required
          className="rounded-xl"
        />
      </div>
      <p className="text-xs text-slate-500">
        Taxa fixa por saque: <strong>{formatCurrency(feeBrl)}</strong>. Estimativa líquida deste pedido:{' '}
        <strong>{formatCurrency(netPreview)}</strong> (se o valor informado for válido).
      </p>
      <Button type="submit" disabled={loading} className="rounded-xl font-semibold">
        {loading ? 'Enviando…' : 'Solicitar saque'}
      </Button>
    </form>
  )
}
