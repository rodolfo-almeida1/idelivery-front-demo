'use client'

import { useState, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Search, Filter, X, Calendar, Store, CreditCard, CheckCircle2 } from 'lucide-react'

export function TenantFilters() {
  const router = useRouter()
  const searchParams = useSearchParams()
  
  const [isExpanded, setIsExpanded] = useState(false)
  const [filters, setFormData] = useState({
    search: searchParams.get('search') || '',
    status: searchParams.get('status') || '',
    plan: searchParams.get('plan') || '',
    dateFrom: searchParams.get('dateFrom') || '',
    dateTo: searchParams.get('dateTo') || '',
  })

  // Debounce search
  useEffect(() => {
    const timer = setTimeout(() => {
      applyFilters()
    }, 500)
    return () => clearTimeout(timer)
  }, [filters.search])

  const applyFilters = () => {
    const params = new URLSearchParams()
    if (filters.search) params.set('search', filters.search)
    if (filters.status) params.set('status', filters.status)
    if (filters.plan) params.set('plan', filters.plan)
    if (filters.dateFrom) params.set('dateFrom', filters.dateFrom)
    if (filters.dateTo) params.set('dateTo', filters.dateTo)
    
    router.push(`/admin/tenants?${params.toString()}`)
  }

  const clearFilters = () => {
    setFormData({
      search: '',
      status: '',
      plan: '',
      dateFrom: '',
      dateTo: '',
    })
    router.push('/admin/tenants')
  }

  const hasActiveFilters = filters.status || filters.plan || filters.dateFrom || filters.dateTo

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input 
            type="text" 
            placeholder="Buscar por nome ou slug..." 
            value={filters.search}
            onChange={(e) => setFormData({ ...filters, search: e.target.value })}
            className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all shadow-sm"
          />
        </div>
        <button 
          onClick={() => setIsExpanded(!isExpanded)}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-bold transition-all ${
            isExpanded || hasActiveFilters
              ? 'bg-blue-50 border-blue-200 text-blue-600 dark:bg-blue-900/20 dark:border-blue-800 dark:text-blue-400'
              : 'bg-white border-slate-200 text-slate-600 dark:bg-slate-900 dark:border-slate-800 dark:text-slate-400 hover:bg-slate-50'
          }`}
        >
          <Filter size={18} />
          Filtros Avançados
          {hasActiveFilters && (
            <span className="flex h-2 w-2 rounded-full bg-blue-600 animate-pulse" />
          )}
        </button>
      </div>

      {isExpanded && (
        <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl animate-in fade-in slide-in-from-top-2 duration-300">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {/* Status */}
            <div className="space-y-2">
              <label className="text-[10px] font-bold uppercase text-slate-500 flex items-center gap-1.5">
                <CheckCircle2 size={12} /> Status da Loja
              </label>
              <select 
                value={filters.status}
                onChange={(e) => {
                  const newFilters = { ...filters, status: e.target.value }
                  setFormData(newFilters)
                  const params = new URLSearchParams(searchParams.toString())
                  if (e.target.value) params.set('status', e.target.value); else params.delete('status')
                  router.push(`/admin/tenants?${params.toString()}`)
                }}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Todos os Status</option>
                <option value="ACTIVE">Ativos</option>
                <option value="INACTIVE">Inativos</option>
                <option value="SUSPENDED">Suspensos</option>
                <option value="BLOCKED">Bloqueados</option>
              </select>
            </div>

            {/* Plano */}
            <div className="space-y-2">
              <label className="text-[10px] font-bold uppercase text-slate-500 flex items-center gap-1.5">
                <CreditCard size={12} /> Plano de Assinatura
              </label>
              <select 
                value={filters.plan}
                onChange={(e) => {
                  const newFilters = { ...filters, plan: e.target.value }
                  setFormData(newFilters)
                  const params = new URLSearchParams(searchParams.toString())
                  if (e.target.value) params.set('plan', e.target.value); else params.delete('plan')
                  router.push(`/admin/tenants?${params.toString()}`)
                }}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Todos os Planos</option>
                <option value="FREE">Gratuito</option>
                <option value="BASIC">Básico</option>
                <option value="PREMIUM">Premium</option>
                <option value="ENTERPRISE">Empresarial</option>
              </select>
            </div>

            {/* Data Inicial */}
            <div className="space-y-2">
              <label className="text-[10px] font-bold uppercase text-slate-500 flex items-center gap-1.5">
                <Calendar size={12} /> Cadastrados Desde
              </label>
              <input 
                type="date"
                value={filters.dateFrom}
                onChange={(e) => {
                  const newFilters = { ...filters, dateFrom: e.target.value }
                  setFormData(newFilters)
                  const params = new URLSearchParams(searchParams.toString())
                  if (e.target.value) params.set('dateFrom', e.target.value); else params.delete('dateFrom')
                  router.push(`/admin/tenants?${params.toString()}`)
                }}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* Data Final */}
            <div className="space-y-2">
              <label className="text-[10px] font-bold uppercase text-slate-500 flex items-center gap-1.5">
                <Calendar size={12} /> Cadastrados Até
              </label>
              <input 
                type="date"
                value={filters.dateTo}
                onChange={(e) => {
                  const newFilters = { ...filters, dateTo: e.target.value }
                  setFormData(newFilters)
                  const params = new URLSearchParams(searchParams.toString())
                  if (e.target.value) params.set('dateTo', e.target.value); else params.delete('dateTo')
                  router.push(`/admin/tenants?${params.toString()}`)
                }}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="mt-6 pt-6 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-3">
            <button 
              onClick={clearFilters}
              className="px-4 py-2 text-sm font-bold text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 transition-colors"
            >
              Limpar Filtros
            </button>
            <button 
              onClick={() => setIsExpanded(false)}
              className="px-6 py-2 bg-slate-900 dark:bg-slate-700 text-white text-sm font-bold rounded-xl hover:opacity-90 transition-all"
            >
              Fechar
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
