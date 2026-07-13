'use client'

import { useCallback, useEffect, useState } from 'react'
import { BarChart2, TrendingUp, Package, Trophy, MapPin, Download } from 'lucide-react'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  LineChart, Line,
} from 'recharts'

type Reports = {
  chart: { date: string; total: number; aceitas: number; taxas: number; canceladas: number }[]
  topPilots: { id: string; name: string; count: number; fees: number }[]
  topCities: { city: string; count: number }[]
  summary: { total: number; accepted: number; conversionRate: number; totalFees: number }
}

function SummaryCard({ label, value, sub, color }: { label: string; value: string; sub?: string; color: string }) {
  return (
    <div className={`rounded-2xl p-5 ${color}`}>
      <p className="text-xs font-semibold opacity-80 mb-1">{label}</p>
      <p className="text-2xl font-bold">{value}</p>
      {sub && <p className="text-xs opacity-70 mt-0.5">{sub}</p>}
    </div>
  )
}

export function ReportsSection() {
  const [reports, setReports] = useState<Reports | null>(null)
  const [loading, setLoading] = useState(true)
  const [range, setRange] = useState('30')

  const load = useCallback(async () => {
    setLoading(true)
    const res = await fetch(`/api/admin/driver-platform/reports?range=${range}`)
    const data = await res.json()
    setReports(data)
    setLoading(false)
  }, [range])

  useEffect(() => { void load() }, [load])

  const exportCsv = () => {
    if (!reports) return
    const headers = 'Data,Total,Aceitas,Taxa de entrega,Canceladas'
    const rows = reports.chart.map((r) =>
      `${r.date},${r.total},${r.aceitas},${r.taxas.toFixed(2)},${r.canceladas}`
    )
    const csv = [headers, ...rows].join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `relatorio-entregas-${range}d.csv`
    a.click()
  }

  const exportPdf = async () => {
    if (!reports) return
    // Gera HTML simples e abre janela de impressão
    const html = `
      <!DOCTYPE html><html lang="pt-BR">
      <head><meta charset="UTF-8"><title>Relatório Entregadores ${range}d</title>
      <style>
        body{font-family:sans-serif;padding:24px;color:#1e293b}
        h1{color:#f97316;margin-bottom:4px}
        p.sub{color:#64748b;font-size:13px;margin-bottom:24px}
        table{border-collapse:collapse;width:100%;font-size:13px;margin-bottom:24px}
        th{background:#f1f5f9;padding:8px 12px;text-align:left;font-weight:600}
        td{padding:8px 12px;border-bottom:1px solid #e2e8f0}
        .stats{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin-bottom:24px}
        .stat{background:#f8fafc;border-radius:8px;padding:16px}
        .stat h3{margin:0 0 4px;font-size:11px;color:#64748b;text-transform:uppercase}
        .stat p{margin:0;font-size:22px;font-weight:700;color:#f97316}
        @media print{body{padding:0}}
      </style></head>
      <body>
        <h1>Relatório — Plataforma Entregadores</h1>
        <p class="sub">Período: últimos ${range} dias · Gerado em ${new Date().toLocaleDateString('pt-BR')} ${new Date().toLocaleTimeString('pt-BR')}</p>
        <div class="stats">
          <div class="stat"><h3>Total de entregas</h3><p>${reports.summary.total}</p></div>
          <div class="stat"><h3>Taxa de aceite</h3><p>${reports.summary.conversionRate}%</p></div>
          <div class="stat"><h3>Aceitas</h3><p>${reports.summary.accepted}</p></div>
          <div class="stat"><h3>Taxa total (R$)</h3><p>${reports.summary.totalFees?.toFixed(2) ?? '—'}</p></div>
        </div>
        <h2>Dados diários</h2>
        <table>
          <thead><tr><th>Data</th><th>Total</th><th>Aceitas</th><th>Taxa Entrega (R$)</th><th>Expiradas</th></tr></thead>
          <tbody>
            ${reports.chart.map((r) => `<tr><td>${r.date}</td><td>${r.total}</td><td>${r.aceitas}</td><td>${r.taxas.toFixed(2)}</td><td>${r.canceladas}</td></tr>`).join('')}
          </tbody>
        </table>
        ${reports.topPilots.length > 0 ? `
        <h2>Top Pilotos</h2>
        <table>
          <thead><tr><th>#</th><th>Piloto</th><th>Entregas</th></tr></thead>
          <tbody>
            ${reports.topPilots.map((p, i) => `<tr><td>${i + 1}</td><td>${p.name}</td><td>${p.count}</td></tr>`).join('')}
          </tbody>
        </table>` : ''}
      </body></html>
    `
    const w = window.open('', '_blank', 'width=900,height=700')
    if (!w) return
    w.document.write(html)
    w.document.close()
    setTimeout(() => { w.print() }, 400)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-800 dark:text-slate-100">Relatórios</h1>
          <p className="text-sm text-slate-500 mt-0.5">Análise de desempenho da rede</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
            {(['7', '30', '90'] as const).map((r) => (
              <button
                key={r}
                onClick={() => setRange(r)}
                className={`px-3 py-1.5 text-xs font-medium transition-all ${
                  range === r ? 'bg-orange-500 text-white' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50'
                }`}
              >
                {r}d
              </button>
            ))}
          </div>
          <button
            onClick={exportCsv}
            disabled={loading || !reports}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 disabled:opacity-40 transition-all"
          >
            <Download className="h-3.5 w-3.5" /> CSV
          </button>
          <button
            onClick={() => void exportPdf()}
            disabled={loading || !reports}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-orange-500 text-white border border-orange-500 text-xs font-medium hover:bg-orange-600 disabled:opacity-40 transition-all"
          >
            <Download className="h-3.5 w-3.5" /> PDF
          </button>
        </div>
      </div>

      {loading || !reports ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="rounded-2xl h-24 animate-pulse bg-slate-100 dark:bg-slate-800" />
          ))}
        </div>
      ) : (
        <>
          {/* Summary Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <SummaryCard
              label="Total de ofertas"
              value={String(reports.summary.total)}
              sub={`últimos ${range} dias`}
              color="bg-blue-500 text-white"
            />
            <SummaryCard
              label="Aceitas"
              value={String(reports.summary.accepted)}
              sub={`${reports.summary.conversionRate}% de conversão`}
              color="bg-orange-500 text-white"
            />
            <SummaryCard
              label="Taxa total gerada"
              value={`R$ ${reports.summary.totalFees.toFixed(2)}`}
              sub="somas das taxas de entrega"
              color="bg-emerald-500 text-white"
            />
            <SummaryCard
              label="Taxa de conversão"
              value={`${reports.summary.conversionRate}%`}
              sub="aceitas / total"
              color="bg-violet-500 text-white"
            />
          </div>

          {/* Main Chart */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-200 mb-4 flex items-center gap-2">
              <BarChart2 className="h-4 w-4 text-orange-500" /> Ofertas por dia
            </h2>
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={reports.chart} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 10 }} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip contentStyle={{ borderRadius: 10, fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="total" name="Total" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                <Bar dataKey="aceitas" name="Aceitas" fill="#f97316" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Revenue Chart */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-200 mb-4 flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-emerald-500" /> Taxas de entrega geradas (R$)
            </h2>
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={reports.chart} margin={{ top: 4, right: 8, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={{ borderRadius: 10, fontSize: 12 }} formatter={(v) => `R$ ${Number(v).toFixed(2)}`} />
                <Line type="monotone" dataKey="taxas" name="Taxas (R$)" stroke="#16a34a" strokeWidth={2.5} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Rankings */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Top Pilots */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
              <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-200 mb-4 flex items-center gap-2">
                <Trophy className="h-4 w-4 text-amber-500" /> Top pilotos
              </h2>
              <div className="space-y-2.5">
                {reports.topPilots.length === 0 && <p className="text-xs text-slate-400">Sem dados.</p>}
                {reports.topPilots.map((pilot, idx) => (
                  <div key={pilot.id} className="flex items-center gap-3">
                    <span className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                      idx === 0 ? 'bg-amber-400 text-white' : idx === 1 ? 'bg-slate-300 text-slate-700' : idx === 2 ? 'bg-amber-700 text-white' : 'bg-slate-100 text-slate-500 dark:bg-slate-800'
                    }`}>{idx + 1}</span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-slate-700 dark:text-slate-300 truncate">{pilot.name}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold text-orange-600">{pilot.count} entrega{pilot.count !== 1 ? 's' : ''}</p>
                      <p className="text-xs text-slate-400">R$ {pilot.fees.toFixed(2)}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Top Cities */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
              <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-200 mb-4 flex items-center gap-2">
                <MapPin className="h-4 w-4 text-blue-500" /> Cidades mais ativas
              </h2>
              <div className="space-y-2.5">
                {reports.topCities.length === 0 && <p className="text-xs text-slate-400">Sem dados.</p>}
                {reports.topCities.map((city, idx) => (
                  <div key={city.city} className="flex items-center gap-3">
                    <span className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                      idx === 0 ? 'bg-blue-500 text-white' : 'bg-slate-100 text-slate-500 dark:bg-slate-800'
                    }`}>{idx + 1}</span>
                    <p className="flex-1 text-sm text-slate-700 dark:text-slate-300">{city.city}</p>
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 rounded-full bg-blue-200 dark:bg-blue-900 w-20 overflow-hidden">
                        <div
                          className="h-full bg-blue-500 rounded-full"
                          style={{ width: `${Math.min(100, (city.count / (reports.topCities[0]?.count || 1)) * 100)}%` }}
                        />
                      </div>
                      <p className="text-sm font-semibold text-blue-600 w-8 text-right">{city.count}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
