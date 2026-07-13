'use client'

import { useState } from 'react'
import { FileText, X, Download, Printer, CreditCard, Truck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatCurrency, formatDateTime } from '@/lib/utils/format'
import { toast } from '@/hooks/useToast'

interface CashReportModalProps {
  isOpen: boolean
  onClose: () => void
  data: {
    todayOrders: number
    todayRevenue: number
    subtotal: number
    deliveryFees: number
    discounts: number
    avgTicket: number
    byPaymentMethod: Record<string, number>
    byType: Record<string, number>
    topProducts: Array<{ name: string, quantity: number, revenue: number }>
  }
}

export function CashReportModal({ isOpen, onClose, data }: CashReportModalProps) {
  if (!isOpen) return null

  const handlePrint = () => {
    const printWindow = window.open('', '_blank')
    if (!printWindow) {
      toast({ title: 'Permita pop-ups para imprimir', variant: 'destructive' })
      return
    }

    const now = formatDateTime(new Date())
    const line = '─'.repeat(32)

    let content = `FECHAMENTO DE CAIXA\n`
    content += `${line}\n`
    content += `DATA: ${now}\n`
    content += `${line}\n\n`
    
    content += `RESUMO FINANCEIRO:\n`
    content += `PEDIDOS: ${data.todayOrders}\n`
    content += `SUBTOTAL: ${formatCurrency(data.subtotal)}\n`
    content += `TAXAS ENTREGA: ${formatCurrency(data.deliveryFees)}\n`
    content += `DESCONTOS: -${formatCurrency(data.discounts)}\n`
    content += `TOTAL GERAL: ${formatCurrency(data.todayRevenue)}\n`
    content += `TICKET MÉDIO: ${formatCurrency(data.avgTicket)}\n\n`
    
    content += `POR FORMA DE PAGAMENTO:\n`
    Object.entries(data.byPaymentMethod).forEach(([method, total]) => {
      content += `${method}: ${formatCurrency(total)}\n`
    })

    content += `\nPOR TIPO DE PEDIDO:\n`
    Object.entries(data.byType).forEach(([type, count]) => {
      content += `${type}: ${count}\n`
    })

    if (data.topProducts.length > 0) {
      content += `\nTOP PRODUTOS (QTD):\n`
      data.topProducts.forEach((p) => {
        content += `${p.quantity}x ${p.name}\n`
      })
    }
    
    content += `\n${line}\n`
    content += `FIM DO RELATÓRIO\n`

    printWindow.document.write(`
      <html>
        <head>
          <title>Fechamento de Caixa</title>
          <style>
            body { font-family: monospace; padding: 20px; white-space: pre-wrap; width: 80mm; font-size: 12px; }
            @media print { body { padding: 0; } }
          </style>
        </head>
        <body>${content}</body>
      </html>
    `)
    printWindow.document.close()
    setTimeout(() => {
      printWindow.print()
      printWindow.close()
    }, 500)
  }

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-gray-800 rounded-xl max-w-lg w-full shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="p-6 border-b dark:border-gray-700 flex justify-between items-center bg-gray-50 dark:bg-gray-900/50">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-blue-500" />
            <h2 className="text-xl font-bold dark:text-white">Fechamento de Caixa</h2>
          </div>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200">
            <X className="h-6 w-6" />
          </button>
        </div>
        
        <div className="p-6 space-y-6 overflow-y-auto">
          {/* Métricas Principais */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-blue-50 dark:bg-blue-900/20 p-3 rounded-lg border border-blue-100 dark:border-blue-800">
              <p className="text-[10px] text-blue-600 dark:text-blue-400 font-bold uppercase">Pedidos</p>
              <p className="text-xl font-bold text-blue-700 dark:text-blue-300">{data.todayOrders}</p>
            </div>
            <div className="bg-green-50 dark:bg-green-900/20 p-3 rounded-lg border border-green-100 dark:border-green-800">
              <p className="text-[10px] text-green-600 dark:text-green-400 font-bold uppercase">Total</p>
              <p className="text-xl font-bold text-green-700 dark:text-green-300">{formatCurrency(data.todayRevenue)}</p>
            </div>
            <div className="bg-amber-50 dark:bg-amber-900/20 p-3 rounded-lg border border-amber-100 dark:border-amber-800">
              <p className="text-[10px] text-amber-600 dark:text-amber-400 font-bold uppercase">Ticket Médio</p>
              <p className="text-xl font-bold text-amber-700 dark:text-amber-300">{formatCurrency(data.avgTicket)}</p>
            </div>
            <div className="bg-purple-50 dark:bg-purple-900/20 p-3 rounded-lg border border-purple-100 dark:border-purple-800">
              <p className="text-[10px] text-purple-600 dark:text-purple-400 font-bold uppercase">Entrega</p>
              <p className="text-xl font-bold text-purple-700 dark:text-purple-300">{formatCurrency(data.deliveryFees)}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Pagamentos */}
            <div>
              <h3 className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase mb-3 tracking-wider flex items-center gap-2">
                <CreditCard className="h-3 w-3" /> Forma de Pagamento
              </h3>
              <div className="space-y-1">
                {Object.entries(data.byPaymentMethod).map(([method, total]) => (
                  <div key={method} className="flex justify-between items-center p-2 hover:bg-gray-50 dark:hover:bg-gray-700/50 rounded-md transition-colors text-sm">
                    <span className="text-gray-600 dark:text-gray-400">{method}</span>
                    <span className="font-semibold text-gray-900 dark:text-white">{formatCurrency(total)}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Tipos de Pedido */}
            <div>
              <h3 className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase mb-3 tracking-wider flex items-center gap-2">
                <Truck className="h-3 w-3" /> Tipo de Pedido
              </h3>
              <div className="space-y-1">
                {Object.entries(data.byType).map(([type, count]) => (
                  <div key={type} className="flex justify-between items-center p-2 hover:bg-gray-50 dark:hover:bg-gray-700/50 rounded-md transition-colors text-sm">
                    <span className="text-gray-600 dark:text-gray-400">{type}</span>
                    <span className="font-semibold text-gray-900 dark:text-white">{count} {count === 1 ? 'pedido' : 'pedidos'}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Top Produtos */}
          {data.topProducts.length > 0 && (
            <div className="pt-2">
              <h3 className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase mb-3 tracking-wider flex items-center gap-2">
                <Download className="h-3 w-3 rotate-180" /> Produtos mais vendidos hoje
              </h3>
              <div className="bg-gray-50 dark:bg-gray-900/30 rounded-lg overflow-hidden border border-gray-100 dark:border-gray-700">
                {data.topProducts.map((p, idx) => (
                  <div key={p.name} className={`flex justify-between items-center p-3 text-sm ${idx !== data.topProducts.length - 1 ? 'border-b border-gray-100 dark:border-gray-700' : ''}`}>
                    <div className="flex items-center gap-3">
                      <span className="flex items-center justify-center w-6 h-6 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 text-[10px] font-bold">
                        {idx + 1}º
                      </span>
                      <span className="text-gray-700 dark:text-gray-300 font-medium">{p.name}</span>
                    </div>
                    <div className="text-right">
                      <span className="block font-bold text-gray-900 dark:text-white">{p.quantity} un</span>
                      <span className="text-[10px] text-gray-500">{formatCurrency(p.revenue)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="p-6 border-t dark:border-gray-700 flex gap-3 bg-gray-50 dark:bg-gray-900/50">
          <Button onClick={handlePrint} className="flex-1 bg-gray-800 hover:bg-gray-900 text-white shadow-md">
            <Printer className="h-4 w-4 mr-2" />
            Imprimir Relatório
          </Button>
          <Button onClick={onClose} variant="outline" className="flex-1 dark:border-gray-600">
            Fechar
          </Button>
        </div>
      </div>
    </div>
  )
}
