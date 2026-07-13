'use client'

import { useState, useEffect } from 'react'
import { Sparkles, X, Lightbulb, MessageCircle, Wand2 } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface AIAssistantProps {
  page: string
  context?: {
    businessType?: string
    hasProducts?: boolean
    hasOrders?: boolean
    completionPercentage?: number
  }
  onDismiss?: () => void
}

export function AIAssistant({ page, context, onDismiss }: AIAssistantProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [tip, setTip] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [dismissed, setDismissed] = useState(false)

  // Verifica se já foi fechado antes (localStorage)
  useEffect(() => {
    const dismissedKey = `ai-assistant-dismissed-${page}`
    const wasDismissed = localStorage.getItem(dismissedKey)
    if (wasDismissed) {
      setDismissed(true)
    } else {
      // Mostra após 2 segundos
      const timer = setTimeout(() => {
        setIsOpen(true)
        loadTip()
      }, 2000)
      return () => clearTimeout(timer)
    }
  }, [page])

  const loadTip = async () => {
    setLoading(true)
    try {
      const response = await fetch('/api/ai/contextual-tip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ page, context }),
      })
      
      if (response.ok) {
        const data = await response.json()
        setTip(data.tip)
      }
    } catch (error) {
      console.error('Erro ao carregar dica:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleDismiss = () => {
    setIsOpen(false)
    setDismissed(true)
    const dismissedKey = `ai-assistant-dismissed-${page}`
    localStorage.setItem(dismissedKey, 'true')
    onDismiss?.()
  }

  if (dismissed || !isOpen) {
    // Botão flutuante para reabrir
    return (
      <button
        onClick={() => {
          setIsOpen(true)
          loadTip()
        }}
        className="fixed bottom-6 right-6 z-50 bg-blue-500 hover:bg-blue-600 text-white p-4 rounded-full shadow-lg transition-all hover:scale-110"
        aria-label="Abrir assistente de IA"
      >
        <Sparkles className="h-6 w-6" />
      </button>
    )
  }

  return (
    <div className="fixed bottom-6 right-6 z-50 max-w-sm">
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl border border-gray-200 dark:border-gray-700 p-4 animate-in slide-in-from-bottom-5">
        <div className="flex items-start justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className="bg-blue-100 dark:bg-blue-900/30 p-2 rounded-lg">
              <Sparkles className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            </div>
            <div>
              <h3 className="font-semibold text-gray-900 dark:text-white text-sm">
                Assistente IA
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Dica do momento
              </p>
            </div>
          </div>
          <button
            onClick={handleDismiss}
            className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {loading ? (
          <div className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
            <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-500"></div>
            <span>Gerando dica personalizada...</span>
          </div>
        ) : tip ? (
          <div className="space-y-3">
            <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed">
              {tip}
            </p>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={handleDismiss}
                className="flex-1 text-xs"
              >
                Entendi
              </Button>
              <Button
                size="sm"
                onClick={loadTip}
                className="flex-1 text-xs bg-blue-500 hover:bg-blue-600"
              >
                <Wand2 className="h-3 w-3 mr-1" />
                Nova dica
              </Button>
            </div>
          </div>
        ) : (
          <div className="text-sm text-gray-600 dark:text-gray-400">
            Não foi possível carregar a dica no momento.
          </div>
        )}
      </div>
    </div>
  )
}

