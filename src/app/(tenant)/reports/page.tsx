'use client'

import { useState } from 'react'
import { Download, FileSpreadsheet, Calendar, PieChart } from 'lucide-react'
import { toast } from 'sonner'

export default function ReportsPage() {
  const [loading, setLoading] = useState(false)
  const [reportType, setReportType] = useState<
    'sales' | 'products' | 'presencial' | 'channels'
  >('sales')
  const [period, setPeriod] = useState<'7d' | '30d' | '90d' | 'custom'>('30d')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')

  const handleGenerateReport = async () => {
    if (period === 'custom' && (!startDate || !endDate)) {
      toast.error('Selecione as datas inicial e final')
      return
    }

    setLoading(true)
    try {
      const params = new URLSearchParams({
        type: reportType,
        format: 'xlsx',
        period: period === 'custom' ? 'custom' : period,
      })

      if (period === 'custom') {
        params.append('startDate', startDate)
        params.append('endDate', endDate)
      }

      const response = await fetch(`/api/reports/generate?${params.toString()}`)

      if (!response.ok) {
        throw new Error('Erro ao gerar relatório')
      }

      const blob = await response.blob()
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `relatorio-${
        reportType === 'presencial'
          ? 'presencial'
          : reportType === 'channels'
            ? 'canais'
            : reportType
      }-${new Date().toISOString().split('T')[0]}.xlsx`
      document.body.appendChild(a)
      a.click()
      window.URL.revokeObjectURL(url)
      document.body.removeChild(a)

      toast.success('Relatório gerado com sucesso!')
    } catch (error) {
      console.error('Erro ao gerar relatório:', error)
      toast.error('Erro ao gerar relatório. Tente novamente.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="w-full">
      <div className="mb-4 md:mb-6 mobile-title-padding">
        <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-gray-900 dark:text-white">Relatórios</h1>
        <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 mt-1">Gere relatórios detalhados das suas vendas</p>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 p-4 md:p-8">
          <div className="space-y-6 md:space-y-8">
            {/* Tipo de Relatório */}
            <div>
              <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-4">
                1. Tipo de Relatório
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <button
                  onClick={() => setReportType('sales')}
                  className={`p-6 border-2 rounded-2xl transition-all text-center group relative overflow-hidden ${
                    reportType === 'sales'
                      ? 'border-blue-500 bg-blue-50/30 dark:bg-blue-900/20 ring-4 ring-blue-500/5'
                      : 'border-slate-100 dark:border-slate-800 hover:border-blue-200 dark:hover:border-blue-900/50 bg-slate-50/50 dark:bg-slate-800/50'
                  }`}
                >
                  <div className={`w-14 h-14 mx-auto mb-4 rounded-2xl flex items-center justify-center transition-all duration-300 ${
                    reportType === 'sales' 
                      ? 'bg-blue-500 text-white shadow-lg shadow-blue-500/30 scale-110' 
                      : 'bg-white dark:bg-slate-800 text-slate-400 dark:text-slate-500 group-hover:text-blue-500 group-hover:scale-105'
                  }`}>
                    <FileSpreadsheet className="w-7 h-7" />
                  </div>
                  <h3 className={`font-bold transition-colors ${reportType === 'sales' ? 'text-blue-600 dark:text-blue-400' : 'text-slate-700 dark:text-slate-300'}`}>Vendas</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-500 mt-1 px-4">
                    Pedidos, coluna Canal (site, WhatsApp, iFood, Quero Delivery…), clientes e faturamento
                  </p>
                </button>
                <button
                  onClick={() => setReportType('products')}
                  className={`p-6 border-2 rounded-2xl transition-all text-center group relative overflow-hidden ${
                    reportType === 'products'
                      ? 'border-blue-500 bg-blue-50/30 dark:bg-blue-900/20 ring-4 ring-blue-500/5'
                      : 'border-slate-100 dark:border-slate-800 hover:border-blue-200 dark:hover:border-blue-900/50 bg-slate-50/50 dark:bg-slate-800/50'
                  }`}
                >
                  <div className={`w-14 h-14 mx-auto mb-4 rounded-2xl flex items-center justify-center transition-all duration-300 ${
                    reportType === 'products' 
                      ? 'bg-blue-500 text-white shadow-lg shadow-blue-500/30 scale-110' 
                      : 'bg-white dark:bg-slate-800 text-slate-400 dark:text-slate-500 group-hover:text-blue-500 group-hover:scale-105'
                  }`}>
                    <FileSpreadsheet className="w-7 h-7" />
                  </div>
                  <h3 className={`font-bold transition-colors ${reportType === 'products' ? 'text-blue-600 dark:text-blue-400' : 'text-slate-700 dark:text-slate-300'}`}>Produtos</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-500 mt-1 px-4">
                    Ranking de itens mais vendidos e receita
                  </p>
                </button>
                <button
                  onClick={() => setReportType('presencial')}
                  className={`p-6 border-2 rounded-2xl transition-all text-center group relative overflow-hidden ${
                    reportType === 'presencial'
                      ? 'border-blue-500 bg-blue-50/30 dark:bg-blue-900/20 ring-4 ring-blue-500/5'
                      : 'border-slate-100 dark:border-slate-800 hover:border-blue-200 dark:hover:border-blue-900/50 bg-slate-50/50 dark:bg-slate-800/50'
                  }`}
                >
                  <div className={`w-14 h-14 mx-auto mb-4 rounded-2xl flex items-center justify-center transition-all duration-300 ${
                    reportType === 'presencial' 
                      ? 'bg-blue-500 text-white shadow-lg shadow-blue-500/30 scale-110' 
                      : 'bg-white dark:bg-slate-800 text-slate-400 dark:text-slate-500 group-hover:text-blue-500 group-hover:scale-105'
                  }`}>
                    <FileSpreadsheet className="w-7 h-7" />
                  </div>
                  <h3 className={`font-bold transition-colors ${reportType === 'presencial' ? 'text-blue-600 dark:text-blue-400' : 'text-slate-700 dark:text-slate-300'}`}>Presencial</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-500 mt-1 px-4">
                    Comandas fechadas, mesas e faturamento presencial
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setReportType('channels')}
                  className={`p-6 border-2 rounded-2xl transition-all text-center group relative overflow-hidden ${
                    reportType === 'channels'
                      ? 'border-orange-500 bg-orange-50/30 dark:bg-orange-900/20 ring-4 ring-orange-500/5'
                      : 'border-slate-100 dark:border-slate-800 hover:border-orange-200 dark:hover:border-orange-900/50 bg-slate-50/50 dark:bg-slate-800/50'
                  }`}
                >
                  <div
                    className={`w-14 h-14 mx-auto mb-4 rounded-2xl flex items-center justify-center transition-all duration-300 ${
                      reportType === 'channels'
                        ? 'bg-orange-500 text-white shadow-lg shadow-orange-500/30 scale-110'
                        : 'bg-white dark:bg-slate-800 text-slate-400 dark:text-slate-500 group-hover:text-orange-500 group-hover:scale-105'
                    }`}
                  >
                    <PieChart className="w-7 h-7" />
                  </div>
                  <h3
                    className={`font-bold transition-colors ${
                      reportType === 'channels'
                        ? 'text-orange-600 dark:text-orange-400'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    Canais
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-500 mt-1 px-4">
                    Vendas por origem (site, WhatsApp, iFood, Quero Delivery, etc.)
                  </p>
                </button>
              </div>
            </div>

            {/* Período */}
            <div>
              <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-4">
                2. Período de Análise
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <button
                  onClick={() => setPeriod('7d')}
                  className={`px-4 py-3 rounded-xl border-2 transition-all text-sm font-bold ${
                    period === '7d'
                      ? 'border-blue-500 bg-blue-500 text-white shadow-lg shadow-blue-500/20'
                      : 'border-slate-100 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-blue-200 dark:hover:border-blue-900/50 bg-slate-50/50 dark:bg-slate-800/50'
                  }`}
                >
                  7 dias
                </button>
                <button
                  onClick={() => setPeriod('30d')}
                  className={`px-4 py-3 rounded-xl border-2 transition-all text-sm font-bold ${
                    period === '30d'
                      ? 'border-blue-500 bg-blue-500 text-white shadow-lg shadow-blue-500/20'
                      : 'border-slate-100 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-blue-200 dark:hover:border-blue-900/50 bg-slate-50/50 dark:bg-slate-800/50'
                  }`}
                >
                  30 dias
                </button>
                <button
                  onClick={() => setPeriod('90d')}
                  className={`px-4 py-3 rounded-xl border-2 transition-all text-sm font-bold ${
                    period === '90d'
                      ? 'border-blue-500 bg-blue-500 text-white shadow-lg shadow-blue-500/20'
                      : 'border-slate-100 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-blue-200 dark:hover:border-blue-900/50 bg-slate-50/50 dark:bg-slate-800/50'
                  }`}
                >
                  90 dias
                </button>
                <button
                  onClick={() => setPeriod('custom')}
                  className={`px-4 py-3 rounded-xl border-2 transition-all text-sm font-bold ${
                    period === 'custom'
                      ? 'border-blue-500 bg-blue-500 text-white shadow-lg shadow-blue-500/20'
                      : 'border-slate-100 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-blue-200 dark:hover:border-blue-900/50 bg-slate-50/50 dark:bg-slate-800/50'
                  }`}
                >
                  Personalizado
                </button>
              </div>
            </div>

            {/* Datas Personalizadas */}
            {period === 'custom' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-100 dark:border-slate-800 animate-in fade-in slide-in-from-top-2">
                <div>
                  <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase mb-2">
                    Data Inicial
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-4 py-2.5 border-2 border-slate-200 dark:border-slate-700 rounded-xl focus:border-blue-500 focus:outline-none bg-white dark:bg-slate-800 text-slate-900 dark:text-white transition-all"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase mb-2">
                    Data Final
                  </label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full px-4 py-2.5 border-2 border-slate-200 dark:border-slate-700 rounded-xl focus:border-blue-500 focus:outline-none bg-white dark:bg-slate-800 text-slate-900 dark:text-white transition-all"
                  />
                </div>
              </div>
            )}

            {/* Botão Gerar */}
            <button
              onClick={handleGenerateReport}
              disabled={loading}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white py-4 px-6 rounded-2xl font-bold transition-all shadow-lg shadow-blue-600/20 hover:shadow-xl hover:shadow-blue-600/30 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-3 transform active:scale-[0.98]"
            >
              {loading ? (
                <>
                  <div className="w-5 h-5 border-3 border-white/30 border-t-white rounded-full animate-spin" />
                  Gerando Relatório...
                </>
              ) : (
                <>
                  <Download className="w-5 h-5" />
                  Gerar Relatório em Excel
                </>
              )}
            </button>
          </div>
        </div>

        {/* Informações */}
        <div className="mt-6 bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
          <h3 className="font-bold text-slate-900 dark:text-slate-300 mb-4 flex items-center gap-2 text-sm uppercase tracking-wider">
            <div className="w-1.5 h-4 bg-blue-500 rounded-full" />
            Sobre os Relatórios
          </h3>
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3">
            <li className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-400">
              <span className="text-blue-500 font-bold">•</span>
              Gerados em formato Excel (.xlsx) de alta compatibilidade.
            </li>
            <li className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-400">
              <span className="text-blue-500 font-bold">•</span>
              O download inicia automaticamente após o processamento.
            </li>
            <li className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-400">
              <span className="text-blue-500 font-bold">•</span>
              Relatório de Vendas: pedidos, canal de origem, clientes, valores e pagamentos.
            </li>
            <li className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-400">
              <span className="text-blue-500 font-bold">•</span>
              Relatório de Produtos: quantidade vendida e receita por item.
            </li>
            <li className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-400">
              <span className="text-blue-500 font-bold">•</span>
              Relatório Presencial: comandas fechadas, mesas, faturamento e ticket médio.
            </li>
            <li className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-400">
              <span className="text-blue-500 font-bold">•</span>
              Relatório Canais: totais agregados por canal (inclui iFood e Quero Delivery quando integrados).
            </li>
          </ul>
        </div>
    </div>
  )
}

