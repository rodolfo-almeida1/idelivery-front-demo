'use client'

import { useState } from 'react'
import { Save, Loader2 } from 'lucide-react'
import { updateGlobalSettings } from '@/server/actions/admin'
import { toast } from 'sonner'

export function GlobalSettingsForm({
  initialCommission = 5,
  initialWithdrawalFee = 0,
  initialAffiliateMinPayoutBrl = 50,
  initialAffiliatePayoutFeeBrl = 0,
}: {
  initialCommission?: number
  initialWithdrawalFee?: number
  initialAffiliateMinPayoutBrl?: number
  initialAffiliatePayoutFeeBrl?: number
}) {
  const [loading, setLoading] = useState(false)
  const [commission, setCommission] = useState(initialCommission)
  const [withdrawalFee, setWithdrawalFee] = useState(initialWithdrawalFee)
  const [affiliateMinPayoutBrl, setAffiliateMinPayoutBrl] = useState(initialAffiliateMinPayoutBrl)
  const [affiliatePayoutFeeBrl, setAffiliatePayoutFeeBrl] = useState(initialAffiliatePayoutFeeBrl)

  const handleSave = async () => {
    setLoading(true)
    try {
      const result = await updateGlobalSettings({
        commission,
        withdrawalFee,
        affiliateMinPayoutBrl: affiliateMinPayoutBrl,
        affiliatePayoutFeeBrl: affiliatePayoutFeeBrl,
      })
      if (result.success) {
        toast.success('Configurações salvas com sucesso!')
      } else {
        toast.error(result.error || 'Erro ao salvar configurações')
      }
    } catch (error) {
      toast.error('Erro de conexão')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3">
          <div className="p-2 bg-blue-50 dark:bg-blue-900/20 rounded-lg text-blue-600 font-bold">%</div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Taxas e Comissões</h2>
        </div>
        <div className="p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Comissão Padrão (%)</label>
              <input 
                type="number" 
                value={commission}
                onChange={(e) => setCommission(Number(e.target.value))}
                className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                Taxa fixa de saque (R$){' '}
                <span className="font-normal text-slate-500">0 = sem taxa</span>
              </label>
              <input 
                type="number" 
                value={withdrawalFee}
                onChange={(e) => setWithdrawalFee(Number(e.target.value))}
                className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all"
              />
            </div>
            <div className="space-y-2 sm:col-span-2 border-t border-slate-100 dark:border-slate-800 pt-4 mt-2">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Afiliados — saques</p>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                Valor mínimo de saque afiliado (R$)
              </label>
              <input
                type="number"
                min={1}
                step={1}
                value={affiliateMinPayoutBrl}
                onChange={(e) => setAffiliateMinPayoutBrl(Number(e.target.value))}
                className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                Taxa fixa por saque afiliado (R$){' '}
                <span className="font-normal text-slate-500">0 = sem taxa</span>
              </label>
              <input
                type="number"
                min={0}
                step={0.5}
                value={affiliatePayoutFeeBrl}
                onChange={(e) => setAffiliatePayoutFeeBrl(Number(e.target.value))}
                className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="flex justify-end">
        <button 
          onClick={handleSave}
          disabled={loading}
          className="flex items-center gap-2 px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-lg shadow-blue-900/20 transition-all transform hover:scale-105 active:scale-95 disabled:opacity-50"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Salvar Alterações
        </button>
      </div>
    </div>
  )
}
