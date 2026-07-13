'use client'

import Link from 'next/link'
import { useState, useEffect } from 'react'
import { Wallet, Plus, RefreshCw, Clock, CheckCircle, XCircle, AlertCircle } from 'lucide-react'
import { toast } from 'sonner'

const STATUS_LABELS: Record<string, string> = {
  PENDING: 'Pendente',
  APPROVED: 'Aprovado',
  PROCESSING: 'Em processamento',
  COMPLETED: 'Concluído',
  REJECTED: 'Rejeitado',
  CANCELLED: 'Cancelado',
}

const STATUS_COLORS: Record<string, string> = {
  PENDING: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400',
  APPROVED: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400',
  PROCESSING: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/30 dark:text-indigo-400',
  COMPLETED: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400',
  REJECTED: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400',
  CANCELLED: 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-400',
}

const STATUS_ICONS: Record<string, typeof Clock> = {
  PENDING: Clock,
  APPROVED: AlertCircle,
  PROCESSING: RefreshCw,
  COMPLETED: CheckCircle,
  REJECTED: XCircle,
  CANCELLED: XCircle,
}

interface Withdrawal {
  id: string
  amount: number
  fee: number
  netAmount: number
  status: string
  pixKey?: string
  pixKeyType?: string
  requestedAt: string
  completedAt?: string | null
  rejectionReason?: string | null
}

export default function WithdrawalsPage() {
  const [balance, setBalance] = useState(0)
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [amount, setAmount] = useState('')
  const [pixKey, setPixKey] = useState('')
  const [pixKeyType, setPixKeyType] = useState('CPF')
  const [pixBeneficiaryTaxId, setPixBeneficiaryTaxId] = useState('')

  const loadWithdrawals = async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/withdrawals')
      if (!res.ok) throw new Error('Erro ao carregar')
      const data = await res.json()
      setBalance(data.balance ?? 0)
      setWithdrawals(data.withdrawals || [])
    } catch (err) {
      toast.error('Erro ao carregar saques')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadWithdrawals()
  }, [])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const value = parseFloat(amount.replace(',', '.'))
    if (isNaN(value) || value < 10) {
      toast.error('Valor mínimo é R$ 10,00')
      return
    }
    if (!pixKey.trim()) {
      toast.error('Informe a chave PIX')
      return
    }
    const needsBeneficiary = ['EMAIL', 'PHONE', 'RANDOM'].includes(pixKeyType)
    const beneficiaryDigits = pixBeneficiaryTaxId.replace(/\D/g, '')
    if (needsBeneficiary && beneficiaryDigits.length !== 11 && beneficiaryDigits.length !== 14) {
      toast.error('Informe o CPF (11 dígitos) ou CNPJ (14 dígitos) do titular da chave PIX.')
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch('/api/withdrawals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: value,
          pixKey: pixKey.trim(),
          pixKeyType,
          ...(needsBeneficiary ? { pixBeneficiaryTaxId: beneficiaryDigits } : {}),
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Erro ao solicitar')
      toast.success('Solicitação de saque enviada!')
      setAmount('')
      setPixKey('')
      setPixKeyType('CPF')
      setPixBeneficiaryTaxId('')
      setShowForm(false)
      loadWithdrawals()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao solicitar saque')
    } finally {
      setSubmitting(false)
    }
  }

  const formatCurrency = (value: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)

  const formatDate = (dateStr: string) =>
    new Date(dateStr).toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })

  return (
    <div className="w-full">
      <div className="mb-4 md:mb-6 mobile-title-padding flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-gray-900 dark:text-white">Saques</h1>
          <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 mt-1">
            Solicite saques para sua conta PIX
          </p>
          <p className="text-xs text-gray-500 dark:text-gray-500 mt-2 max-w-xl">
            O saldo reflete vendas no modo <strong className="text-gray-700 dark:text-gray-300">centralizado</strong>:{' '}
            <strong className="text-gray-700 dark:text-gray-300">PIX</strong> (líquido após{' '}
            <span className="text-gray-700 dark:text-gray-300">1%</span>) e{' '}
            <strong className="text-gray-700 dark:text-gray-300">cartão online</strong> (líquido após{' '}
            <span className="text-gray-700 dark:text-gray-300">5%</span>). Dinheiro e cartão na entrega não entram aqui.{' '}
            <span className="text-gray-700 dark:text-gray-300">Não há taxa sobre o saque.</span>
          </p>
        </div>
        <div className="flex items-center gap-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 px-4 py-3">
            <p className="text-xs text-gray-500 dark:text-gray-400">Saldo disponível</p>
            <p className="text-xl font-bold text-green-600 dark:text-green-400">{formatCurrency(balance)}</p>
          </div>
          <button
          onClick={() => setShowForm(!showForm)}
          className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium text-sm"
        >
          <Plus className="h-4 w-4" />
          Novo saque
        </button>
        </div>
      </div>

      {showForm && (
        <div className="mb-6 bg-white dark:bg-gray-800 rounded-xl shadow-lg border border-gray-100 dark:border-gray-700 p-6">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Solicitar saque</h2>
          <form onSubmit={handleSubmit} className="space-y-4 max-w-md">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Valor (R$)</label>
              <input
                type="text"
                value={amount}
                onChange={(e) => setAmount(e.target.value.replace(/[^\d,]/g, ''))}
                placeholder="0,00"
                className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                required
              />
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                Valor mínimo: R$ 10,00. Sem taxa de processamento no saque.
              </p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Chave PIX</label>
              <select
                value={pixKeyType}
                onChange={(e) => setPixKeyType(e.target.value)}
                className="w-full sm:w-32 px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white mb-2 sm:mb-0 sm:mr-2"
              >
                <option value="CPF">CPF</option>
                <option value="CNPJ">CNPJ</option>
                <option value="EMAIL">E-mail</option>
                <option value="PHONE">Telefone</option>
                <option value="RANDOM">Chave aleatória</option>
              </select>
              <input
                type="text"
                value={pixKey}
                onChange={(e) => setPixKey(e.target.value)}
                placeholder={
                  pixKeyType === 'CPF'
                    ? '000.000.000-00'
                    : pixKeyType === 'EMAIL'
                    ? 'email@exemplo.com'
                    : pixKeyType === 'PHONE'
                    ? '(00) 00000-0000'
                    : 'Informe a chave PIX'
                }
                className="w-full mt-2 sm:mt-0 sm:inline-block sm:w-[calc(100%-8rem)] px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                required
              />
            </div>
            {['EMAIL', 'PHONE', 'RANDOM'].includes(pixKeyType) && (
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  CPF ou CNPJ do titular da chave
                </label>
                <input
                  type="text"
                  value={pixBeneficiaryTaxId}
                  onChange={(e) => setPixBeneficiaryTaxId(e.target.value)}
                  placeholder="Somente números — exigido para envio automático de PIX"
                  className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  required
                />
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  Obrigatório para chave e-mail, telefone ou aleatória: o Mercado Pago exige o documento de quem recebe.
                </p>
              </div>
            )}
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 font-medium"
              >
                {submitting ? 'Enviando...' : 'Solicitar saque'}
              </button>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700"
              >
                Cancelar
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="mb-6">
        <Link
          href="/withdrawals/transactions"
          className="text-sm text-blue-600 dark:text-blue-400 hover:underline"
        >
          Ver histórico de transações →
        </Link>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg border border-gray-100 dark:border-gray-700 overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-gray-500 dark:text-gray-400">
            <RefreshCw className="h-8 w-8 animate-spin mx-auto mb-2" />
            Carregando...
          </div>
        ) : withdrawals.length === 0 ? (
          <div className="p-12 text-center">
            <Wallet className="h-16 w-16 text-gray-400 dark:text-gray-500 mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">Nenhum saque realizado</h3>
            <p className="text-gray-600 dark:text-gray-400 mb-4">Solicite seu primeiro saque usando o botão acima.</p>
            <button
              onClick={() => setShowForm(true)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              Solicitar saque
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50">
                  <th className="text-left py-3 px-4 text-sm font-semibold text-gray-700 dark:text-gray-300">Data</th>
                  <th className="text-left py-3 px-4 text-sm font-semibold text-gray-700 dark:text-gray-300">Valor</th>
                  <th className="text-left py-3 px-4 text-sm font-semibold text-gray-700 dark:text-gray-300">Líquido</th>
                  <th className="text-left py-3 px-4 text-sm font-semibold text-gray-700 dark:text-gray-300">Status</th>
                </tr>
              </thead>
              <tbody>
                {withdrawals.map((w) => {
                  const StatusIcon = STATUS_ICONS[w.status] || Clock
                  return (
                    <tr key={w.id} className="border-b border-gray-100 dark:border-gray-700/50 hover:bg-gray-50/50 dark:hover:bg-gray-700/30">
                      <td className="py-3 px-4 text-sm text-gray-600 dark:text-gray-400">{formatDate(w.requestedAt)}</td>
                      <td className="py-3 px-4 font-medium text-gray-900 dark:text-white">{formatCurrency(w.amount)}</td>
                      <td className="py-3 px-4 text-gray-700 dark:text-gray-300">{formatCurrency(w.netAmount)}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${STATUS_COLORS[w.status] || STATUS_COLORS.PENDING}`}
                        >
                          <StatusIcon className="h-3 w-3" />
                          {STATUS_LABELS[w.status] || w.status}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
