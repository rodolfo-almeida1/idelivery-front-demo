'use client'

import { useMemo, useEffect, useState } from 'react'
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts'
import { formatCurrency } from '@/lib/utils/format'
import { subDays } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { formatInTimeZone } from 'date-fns-tz'
import {
  APP_TIME_ZONE,
  analyticsRangeUtcFromDays,
  analyticsRangeUtcFromParams,
} from '@/lib/utils/brazil-time'

interface DashboardChartsProps {
  orders: Array<{
    id: string
    total: number
    createdAt: Date | string
    status: string
    items: Array<{
      product: {
        name: string
      }
      quantity: number
    }>
  }>
  period?: '7d' | '30d' | '90d' | 'custom'
  startDate?: Date
  endDate?: Date
}

const COLORS = ['#3b82f6', '#2563eb', '#10b981', '#8b5cf6', '#ec4899', '#f59e0b']

export function DashboardCharts({ orders, period = '30d', startDate, endDate }: DashboardChartsProps) {
  // Detecta dark mode
  const [isDarkMode, setIsDarkMode] = useState(false)
  
  useEffect(() => {
    const checkDarkMode = () => {
      const isDark = document.documentElement.classList.contains('dark') || 
                     window.matchMedia('(prefers-color-scheme: dark)').matches
      setIsDarkMode(isDark)
    }
    
    checkDarkMode()
    
    // Observa mudanças no tema
    const observer = new MutationObserver(checkDarkMode)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class']
    })
    
    // Observa mudanças na preferência do sistema
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
    mediaQuery.addEventListener('change', checkDarkMode)
    
    return () => {
      observer.disconnect()
      mediaQuery.removeEventListener('change', checkDarkMode)
    }
  }, [])

  // Calcula o período de análise
  const dateRange = useMemo(() => {
    if (startDate && endDate) {
      return analyticsRangeUtcFromParams(startDate, endDate)
    }
    const days = period === '7d' ? 7 : period === '30d' ? 30 : 90
    return analyticsRangeUtcFromDays(days, endDate || new Date())
  }, [period, startDate, endDate])

  // Filtra pedidos pelo período
  const filteredOrders = useMemo(() => {
    return orders.filter(order => {
      const orderDate = new Date(order.createdAt)
      return orderDate >= dateRange.start && orderDate <= dateRange.end && order.status !== 'CANCELLED'
    })
  }, [orders, dateRange])

  // Dados para gráfico de vendas (linha temporal)
  const salesData = useMemo(() => {
    const days = period === '7d' ? 7 : period === '30d' ? 30 : 90
    const data: Array<{ date: string; vendas: number; pedidos: number }> = []
    
    for (let i = days - 1; i >= 0; i--) {
      const date = subDays(new Date(), i)
      const dateStr = formatInTimeZone(date, APP_TIME_ZONE, 'dd/MM', { locale: ptBR })

      const dayKey = formatInTimeZone(date, APP_TIME_ZONE, 'yyyy-MM-dd')
      const dayOrders = filteredOrders.filter((order) => {
        const orderDate = new Date(order.createdAt)
        return formatInTimeZone(orderDate, APP_TIME_ZONE, 'yyyy-MM-dd') === dayKey
      })
      
      data.push({
        date: dateStr,
        vendas: dayOrders.reduce((sum, o) => sum + o.total, 0),
        pedidos: dayOrders.length,
      })
    }
    
    return data
  }, [filteredOrders, period])

  // Produtos mais vendidos
  const topProducts = useMemo(() => {
    const productMap = new Map<string, { name: string; quantity: number; revenue: number }>()
    
    filteredOrders.forEach(order => {
      const totalItemsInOrder = order.items.reduce((sum, i) => sum + i.quantity, 0)
      
      order.items.forEach(item => {
        const productName = item.product?.name ?? 'Produto'
        const existing = productMap.get(productName) || { name: productName, quantity: 0, revenue: 0 }
        
        const itemTotal = totalItemsInOrder > 0 ? (order.total / totalItemsInOrder) * item.quantity : 0
        
        productMap.set(productName, {
          name: productName,
          quantity: existing.quantity + item.quantity,
          revenue: existing.revenue + itemTotal,
        })
      })
    })
    
    return Array.from(productMap.values())
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 10)
  }, [filteredOrders])

  // Horários de pico
  const peakHours = useMemo(() => {
    const hourMap = new Map<number, number>()
    
    filteredOrders.forEach(order => {
      const hour = new Date(order.createdAt).getHours()
      hourMap.set(hour, (hourMap.get(hour) || 0) + 1)
    })
    
    return Array.from({ length: 24 }, (_, i) => ({
      hora: `${i.toString().padStart(2, '0')}:00`,
      pedidos: hourMap.get(i) || 0,
    }))
  }, [filteredOrders])

  // Status dos pedidos
  const statusData = useMemo(() => {
    const statusMap = new Map<string, number>()
    
    filteredOrders.forEach(order => {
      statusMap.set(order.status, (statusMap.get(order.status) || 0) + 1)
    })
    
    return Array.from(statusMap.entries()).map(([status, count]) => ({
      name: status,
      value: count,
    }))
  }, [filteredOrders])

  // Comparativo com período anterior
  const comparisonData = useMemo(() => {
    const currentTotal = filteredOrders.reduce((sum, o) => sum + o.total, 0)
    const currentCount = filteredOrders.length
    
    const days = period === '7d' ? 7 : period === '30d' ? 30 : 90
    const previousStart = subDays(dateRange.start, days)
    const previousEnd = subDays(dateRange.end, days)
    
    const previousOrders = orders.filter(order => {
      const orderDate = new Date(order.createdAt)
      return orderDate >= previousStart && orderDate <= previousEnd
    })
    
    const previousTotal = previousOrders.reduce((sum, o) => sum + o.total, 0)
    const previousCount = previousOrders.length

    const totalChange =
      previousTotal > 0
        ? ((currentTotal - previousTotal) / previousTotal) * 100
        : currentTotal > 0
          ? 100
          : 0
    const countChange =
      previousCount > 0
        ? ((currentCount - previousCount) / previousCount) * 100
        : currentCount > 0
          ? 100
          : 0

    return {
      current: { total: currentTotal, count: currentCount },
      previous: { total: previousTotal, count: previousCount },
      totalChange: Number.isFinite(totalChange) ? totalChange : 0,
      countChange: Number.isFinite(countChange) ? countChange : 0,
    }
  }, [filteredOrders, orders, period, dateRange])

  return (
    <div className="space-y-6">
      {/* Comparativo com período anterior */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 transition-all hover:shadow-md">
          <h3 className="text-sm font-semibold text-slate-500 dark:text-slate-400 mb-2 uppercase tracking-wider">Receita vs. Período Anterior</h3>
          <div className="flex items-baseline gap-2">
            <p className="text-3xl font-black text-slate-900 dark:text-white tracking-tight">
              {formatCurrency(comparisonData.current.total)}
            </p>
            <div className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold ${
              comparisonData.totalChange >= 0 
                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400' 
                : 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400'
            }`}>
              {comparisonData.totalChange >= 0 ? '↑' : '↓'}
              {Math.abs(comparisonData.totalChange).toFixed(1)}%
            </div>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-500 mt-2 font-medium">
            Anterior: <span className="text-slate-700 dark:text-slate-300">{formatCurrency(comparisonData.previous.total)}</span>
          </p>
        </div>
        
        <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 transition-all hover:shadow-md">
          <h3 className="text-sm font-semibold text-slate-500 dark:text-slate-400 mb-2 uppercase tracking-wider">Pedidos vs. Período Anterior</h3>
          <div className="flex items-baseline gap-2">
            <p className="text-3xl font-black text-slate-900 dark:text-white tracking-tight">
              {comparisonData.current.count}
            </p>
            <div className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold ${
              comparisonData.countChange >= 0 
                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400' 
                : 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400'
            }`}>
              {comparisonData.countChange >= 0 ? '↑' : '↓'}
              {Math.abs(comparisonData.countChange).toFixed(1)}%
            </div>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-500 mt-2 font-medium">
            Anterior: <span className="text-slate-700 dark:text-slate-300">{comparisonData.previous.count} pedidos</span>
          </p>
        </div>
      </div>

      {/* Gráfico de Vendas (Linha Temporal) */}
      <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">Vendas ao Longo do Tempo</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">Desempenho financeiro diário</p>
          </div>
        </div>
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={salesData} margin={{ top: 5, right: 20, bottom: 5, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={isDarkMode ? '#1e293b' : '#f1f5f9'} vertical={false} />
            <XAxis 
              dataKey="date" 
              axisLine={false}
              tickLine={false}
              tick={{ fill: isDarkMode ? '#94a3b8' : '#64748b', fontSize: 12 }}
              dy={10}
            />
            <YAxis 
              axisLine={false}
              tickLine={false}
              tick={{ fill: isDarkMode ? '#94a3b8' : '#64748b', fontSize: 12 }}
              tickFormatter={(value) => `R$ ${value}`}
            />
            <Tooltip
              cursor={{ stroke: isDarkMode ? '#334155' : '#e2e8f0', strokeWidth: 2 }}
              formatter={(value: number) => [formatCurrency(value), 'Receita']}
              contentStyle={{ 
                backgroundColor: isDarkMode ? '#0f172a' : '#ffffff', 
                border: 'none',
                borderRadius: '12px',
                padding: '12px',
                boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1)'
              }}
              labelStyle={{ fontWeight: 'bold', marginBottom: '4px', color: isDarkMode ? '#f8fafc' : '#0f172a' }}
            />
            <Line
              type="monotone"
              dataKey="vendas"
              stroke="#3b82f6"
              strokeWidth={4}
              dot={{ r: 4, fill: '#3b82f6', strokeWidth: 2, stroke: isDarkMode ? '#0f172a' : '#fff' }}
              activeDot={{ r: 6, strokeWidth: 0 }}
              animationDuration={1500}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Gráfico de Produtos Mais Vendidos */}
      <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">Produtos Mais Vendidos</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">Ranking por quantidade de unidades</p>
          </div>
        </div>
        {topProducts.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">
            Nenhuma venda no período para exibir o ranking.
          </p>
        ) : (
        <ResponsiveContainer width="100%" height={400}>
          <BarChart data={topProducts} layout="vertical" margin={{ top: 5, right: 30, left: 40, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={isDarkMode ? '#1e293b' : '#f1f5f9'} horizontal={false} />
            <XAxis type="number" hide />
            <YAxis 
              dataKey="name" 
              type="category" 
              axisLine={false}
              tickLine={false}
              tick={{ fill: isDarkMode ? '#f8fafc' : '#0f172a', fontSize: 12, fontWeight: 500 }}
              width={120}
            />
            <Tooltip
              cursor={{ fill: isDarkMode ? '#1e293b' : '#f8fafc' }}
              formatter={(value: number) => [`${value} unidades`, 'Vendidos']}
              contentStyle={{ 
                backgroundColor: isDarkMode ? '#0f172a' : '#ffffff', 
                border: 'none',
                borderRadius: '12px',
                padding: '12px',
                boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1)'
              }}
            />
            <Bar 
              dataKey="quantity" 
              fill="#3b82f6" 
              radius={[0, 4, 4, 0]} 
              barSize={20}
              animationDuration={1500}
            >
              {topProducts.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={index === 0 ? '#3b82f6' : '#3b82f688'} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Horários de Pico */}
        <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800">
          <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-6">Horários de Pico</h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={peakHours}>
              <CartesianGrid strokeDasharray="3 3" stroke={isDarkMode ? '#1e293b' : '#f1f5f9'} vertical={false} />
              <XAxis 
                dataKey="hora" 
                axisLine={false}
                tickLine={false}
                tick={{ fill: isDarkMode ? '#94a3b8' : '#64748b', fontSize: 10 }}
              />
              <YAxis hide />
              <Tooltip 
                cursor={{ fill: isDarkMode ? '#1e293b' : '#f8fafc' }}
                contentStyle={{ 
                  backgroundColor: isDarkMode ? '#0f172a' : '#ffffff', 
                  border: 'none',
                  borderRadius: '12px',
                  boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1)'
                }}
              />
              <Bar dataKey="pedidos" fill="#10b981" radius={[4, 4, 0, 0]} animationDuration={1500} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Status dos Pedidos */}
        <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800">
          <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-6">Distribuição por Status</h3>
          {statusData.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-12 text-center">
              Nenhum pedido no período para exibir a distribuição.
            </p>
          ) : (
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie
                data={statusData}
                cx="50%"
                cy="50%"
                innerRadius={60}
                outerRadius={80}
                paddingAngle={5}
                dataKey="value"
                animationDuration={1500}
              >
                {statusData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} stroke="none" />
                ))}
              </Pie>
              <Tooltip 
                contentStyle={{ 
                  backgroundColor: isDarkMode ? '#0f172a' : '#ffffff', 
                  border: 'none',
                  borderRadius: '12px',
                  boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1)'
                }}
              />
              <Legend verticalAlign="bottom" height={36} iconType="circle" />
            </PieChart>
          </ResponsiveContainer>
          )}
        </div>
      </div>
    </div>
  )
}

