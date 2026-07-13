'use client'

import { useState } from 'react'
import { Sparkles, Wand2, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface AIProductHelperProps {
  productName: string
  businessType: string
  onDescriptionGenerated: (description: string) => void
  onPriceSuggested: (price: number) => void
}

export function AIProductHelper({
  productName,
  businessType,
  onDescriptionGenerated,
  onPriceSuggested,
}: AIProductHelperProps) {
  const [loadingDescription, setLoadingDescription] = useState(false)
  const [loadingPrice, setLoadingPrice] = useState(false)

  const generateDescription = async () => {
    if (!productName.trim()) return
    
    setLoadingDescription(true)
    try {
      const response = await fetch('/api/ai/generate-description', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productName, businessType }),
      })

      if (response.ok) {
        const data = await response.json()
        onDescriptionGenerated(data.description)
      }
    } catch (error) {
      console.error('Erro ao gerar descrição:', error)
    } finally {
      setLoadingDescription(false)
    }
  }

  const suggestPrice = async () => {
    if (!productName.trim()) return
    
    setLoadingPrice(true)
    try {
      const response = await fetch('/api/ai/suggest-price', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productName, businessType }),
      })

      if (response.ok) {
        const data = await response.json()
        if (data.price) {
          onPriceSuggested(data.price)
        }
      }
    } catch (error) {
      console.error('Erro ao sugerir preço:', error)
    } finally {
      setLoadingPrice(false)
    }
  }

  return (
    <div className="flex gap-2 p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-200 dark:border-blue-800">
      <div className="flex-1">
        <p className="text-xs font-medium text-gray-700 dark:text-gray-300 mb-2">
          💡 Precisa de ajuda? Use a IA para:
        </p>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={generateDescription}
            disabled={loadingDescription || !productName.trim()}
            className="text-xs"
          >
            {loadingDescription ? (
              <>
                <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                Gerando...
              </>
            ) : (
              <>
                <Wand2 className="h-3 w-3 mr-1" />
                Gerar Descrição
              </>
            )}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={suggestPrice}
            disabled={loadingPrice || !productName.trim()}
            className="text-xs"
          >
            {loadingPrice ? (
              <>
                <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                Calculando...
              </>
            ) : (
              <>
                <Sparkles className="h-3 w-3 mr-1" />
                Sugerir Preço
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  )
}

