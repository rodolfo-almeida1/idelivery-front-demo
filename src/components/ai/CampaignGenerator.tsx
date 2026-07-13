'use client'

import { useState } from 'react'
import { Megaphone, Sparkles, Loader2, Copy, Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export function CampaignGenerator() {
  const [loading, setLoading] = useState(false)
  const [campaign, setCampaign] = useState<any>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState<string | null>(null)
  const [formData, setFormData] = useState({
    goal: 'increase_sales',
    targetAudience: 'all',
    specialDate: '',
    budget: '',
  })

  const generateCampaign = async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await fetch('/api/ai/generate-campaign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          goal: formData.goal,
          targetAudience: formData.targetAudience,
          specialDate: formData.specialDate || undefined,
          budget: formData.budget ? parseFloat(formData.budget) : undefined,
        }),
      })

      if (!response.ok) {
        throw new Error('Erro ao gerar campanha')
      }

      const data = await response.json()
      setCampaign(data.campaign)
    } catch (err: any) {
      setError(err.message || 'Erro ao gerar campanha')
    } finally {
      setLoading(false)
    }
  }

  const copyToClipboard = (text: string, type: string) => {
    navigator.clipboard.writeText(text)
    setCopied(type)
    setTimeout(() => setCopied(null), 2000)
  }

  if (!campaign && !loading) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center gap-3 mb-6">
          <div className="bg-blue-100 dark:bg-blue-900/30 p-2 rounded-lg">
            <Megaphone className="h-5 w-5 text-blue-600 dark:text-blue-400" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
              Gerador de Campanhas com IA
            </h3>
            <p className="text-sm text-gray-600 dark:text-gray-400">
              Crie campanhas de marketing personalizadas
            </p>
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <Label htmlFor="goal">Objetivo da Campanha</Label>
            <select
              id="goal"
              value={formData.goal}
              onChange={(e) => setFormData({ ...formData, goal: e.target.value })}
              className="w-full h-10 rounded-md border border-input bg-background dark:bg-gray-700 dark:text-white dark:border-gray-600 px-3 py-2 text-sm mt-1"
            >
              <option value="increase_sales">Aumentar Vendas</option>
              <option value="reactivate">Reativar Clientes Inativos</option>
              <option value="promote_product">Promover Produtos Específicos</option>
              <option value="seasonal">Campanha Sazonal/Comemorativa</option>
            </select>
          </div>

          <div>
            <Label htmlFor="targetAudience">Público-Alvo</Label>
            <select
              id="targetAudience"
              value={formData.targetAudience}
              onChange={(e) => setFormData({ ...formData, targetAudience: e.target.value })}
              className="w-full h-10 rounded-md border border-input bg-background dark:bg-gray-700 dark:text-white dark:border-gray-600 px-3 py-2 text-sm mt-1"
            >
              <option value="all">Todos os Clientes</option>
              <option value="new">Novos Clientes</option>
              <option value="returning">Clientes Recorrentes</option>
              <option value="inactive">Clientes Inativos</option>
            </select>
          </div>

          <div>
            <Label htmlFor="specialDate">Data Especial (opcional)</Label>
            <Input
              id="specialDate"
              value={formData.specialDate}
              onChange={(e) => setFormData({ ...formData, specialDate: e.target.value })}
              placeholder="Ex: Dia das Mães, Natal, Black Friday..."
              className="dark:bg-gray-700 dark:text-white dark:border-gray-600 mt-1"
            />
          </div>

          <div>
            <Label htmlFor="budget">Orçamento (opcional)</Label>
            <Input
              id="budget"
              type="number"
              step="0.01"
              value={formData.budget}
              onChange={(e) => setFormData({ ...formData, budget: e.target.value })}
              placeholder="R$ 0,00"
              className="dark:bg-gray-700 dark:text-white dark:border-gray-600 mt-1"
            />
          </div>

          <Button
            onClick={generateCampaign}
            className="w-full bg-blue-500 hover:bg-blue-600 text-white"
          >
            <Sparkles className="h-4 w-4 mr-2" />
            Gerar Campanha com IA
          </Button>
        </div>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center justify-center py-8">
          <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
          <span className="ml-3 text-gray-600 dark:text-gray-400">Gerando campanha...</span>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow border border-red-200 dark:border-red-800 p-6">
        <div className="flex items-center gap-2 text-red-600 dark:text-red-400">
          <AlertCircle className="h-5 w-5" />
          <span>{error}</span>
        </div>
      </div>
    )
  }

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg shadow border border-gray-200 dark:border-gray-700 p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="bg-blue-100 dark:bg-blue-900/30 p-2 rounded-lg">
            <Megaphone className="h-5 w-5 text-blue-600 dark:text-blue-400" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
              {campaign.title}
            </h3>
            <p className="text-sm text-gray-600 dark:text-gray-400">
              {campaign.description}
            </p>
          </div>
        </div>
        <Button
          onClick={generateCampaign}
          variant="outline"
          size="sm"
        >
          Nova Campanha
        </Button>
      </div>

      {/* Cupom */}
      {campaign.coupon && (
        <div className="bg-gradient-to-r from-blue-50 to-purple-50 dark:from-blue-900/20 dark:to-purple-900/20 rounded-lg p-4 border border-blue-200 dark:border-blue-800">
          <div className="flex items-center justify-between mb-2">
            <h4 className="font-semibold text-gray-900 dark:text-white">Cupom Gerado</h4>
            {campaign.coupon.code && (
              <span className="text-2xl font-bold text-blue-600 dark:text-blue-400">
                {campaign.coupon.code}
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <p className="text-gray-600 dark:text-gray-400">Desconto</p>
              <p className="font-semibold text-gray-900 dark:text-white">
                {campaign.coupon.discountType === 'percentage'
                  ? `${campaign.coupon.discountValue}%`
                  : `R$ ${campaign.coupon.discountValue.toFixed(2)}`}
              </p>
            </div>
            {campaign.coupon.minOrderValue && (
              <div>
                <p className="text-gray-600 dark:text-gray-400">Pedido Mínimo</p>
                <p className="font-semibold text-gray-900 dark:text-white">
                  R$ {campaign.coupon.minOrderValue.toFixed(2)}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mensagens */}
      <div className="space-y-4">
        {campaign.message?.whatsapp && (
          <div>
            <div className="flex items-center justify-between mb-2">
              <Label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                Mensagem para WhatsApp
              </Label>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => copyToClipboard(campaign.message.whatsapp, 'whatsapp')}
              >
                {copied === 'whatsapp' ? (
                  <Check className="h-4 w-4 text-green-500" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
              </Button>
            </div>
            <div className="bg-gray-50 dark:bg-gray-700 rounded-lg p-3 border border-gray-200 dark:border-gray-600">
              <p className="text-sm text-gray-700 dark:text-gray-300 whitespace-pre-wrap">
                {campaign.message.whatsapp}
              </p>
            </div>
          </div>
        )}

        {campaign.message?.socialMedia && (
          <div>
            <div className="flex items-center justify-between mb-2">
              <Label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                Post para Redes Sociais
              </Label>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => copyToClipboard(campaign.message.socialMedia, 'social')}
              >
                {copied === 'social' ? (
                  <Check className="h-4 w-4 text-green-500" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
              </Button>
            </div>
            <div className="bg-gray-50 dark:bg-gray-700 rounded-lg p-3 border border-gray-200 dark:border-gray-600">
              <p className="text-sm text-gray-700 dark:text-gray-300 whitespace-pre-wrap">
                {campaign.message.socialMedia}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Resultados Esperados */}
      {campaign.expectedResults && (
        <div className="bg-green-50 dark:bg-green-900/20 rounded-lg p-4 border border-green-200 dark:border-green-800">
          <h4 className="font-semibold text-gray-900 dark:text-white mb-3">Resultados Esperados</h4>
          <div className="grid grid-cols-3 gap-3 text-sm">
            <div>
              <p className="text-gray-600 dark:text-gray-400">Pedidos</p>
              <p className="font-bold text-gray-900 dark:text-white">
                {campaign.expectedResults.orders}
              </p>
            </div>
            <div>
              <p className="text-gray-600 dark:text-gray-400">Receita</p>
              <p className="font-bold text-gray-900 dark:text-white">
                {campaign.expectedResults.revenue}
              </p>
            </div>
            <div>
              <p className="text-gray-600 dark:text-gray-400">ROI</p>
              <p className="font-bold text-gray-900 dark:text-white">
                {campaign.expectedResults.roi}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Dicas */}
      {campaign.tips && campaign.tips.length > 0 && (
        <div>
          <h4 className="font-semibold text-gray-900 dark:text-white mb-3">Dicas de Implementação</h4>
          <ul className="space-y-2">
            {campaign.tips.map((tip: string, idx: number) => (
              <li key={idx} className="flex items-start gap-2 text-sm text-gray-600 dark:text-gray-400">
                <span className="text-blue-500 mt-1">•</span>
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

function AlertCircle({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
    </svg>
  )
}

