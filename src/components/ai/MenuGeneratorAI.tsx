'use client'

import { useState } from 'react'
import { Sparkles, Loader2, Check, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

interface MenuGeneratorAIProps {
  businessType: string
  existingProducts?: string[]
  onProductsGenerated: (products: Array<{
    name: string
    description: string
    price: number
    category: string
  }>) => void
  onClose: () => void
}

export function MenuGeneratorAI({ 
  businessType, 
  existingProducts = [], 
  onProductsGenerated,
  onClose 
}: MenuGeneratorAIProps) {
  const [loading, setLoading] = useState(false)
  const [generatedProducts, setGeneratedProducts] = useState<Array<{
    name: string
    description: string
    price: number
    category: string
    selected: boolean
  }>>([])
  const [customPrompt, setCustomPrompt] = useState('')

  const generateMenu = async () => {
    setLoading(true)
    try {
      const response = await fetch('/api/ai/generate-menu', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessType,
          existingProducts,
          customPrompt: customPrompt || undefined,
        }),
      })

      if (response.ok) {
        const data = await response.json()
        const products = data.products.map((p: any) => ({
          ...p,
          selected: true, // Todos selecionados por padrão
        }))
        setGeneratedProducts(products)
      } else {
        throw new Error('Erro ao gerar cardápio')
      }
    } catch (error) {
      console.error('Erro:', error)
      alert('Erro ao gerar cardápio. Tente novamente.')
    } finally {
      setLoading(false)
    }
  }

  const handleToggleProduct = (index: number) => {
    setGeneratedProducts(prev => 
      prev.map((p, i) => i === index ? { ...p, selected: !p.selected } : p)
    )
  }

  const handleAddSelected = () => {
    const selected = generatedProducts.filter(p => p.selected)
    onProductsGenerated(selected)
    onClose()
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div className="bg-blue-100 dark:bg-blue-900/30 p-3 rounded-lg">
          <Sparkles className="h-6 w-6 text-blue-600 dark:text-blue-400" />
        </div>
        <div>
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
            Gerador de Cardápio com IA
          </h3>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Deixe a IA criar seu cardápio completo em segundos
          </p>
        </div>
      </div>

      <div>
        <Label htmlFor="customPrompt" className="text-gray-700 dark:text-gray-300">
          Instruções adicionais (opcional)
        </Label>
        <Input
          id="customPrompt"
          value={customPrompt}
          onChange={(e) => setCustomPrompt(e.target.value)}
          placeholder="Ex: Foco em produtos veganos, preços entre R$15 e R$40..."
          className="dark:bg-gray-700 dark:text-white dark:border-gray-600 mt-1"
        />
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
          Descreva características específicas do seu cardápio para personalizar as sugestões
        </p>
      </div>

      {generatedProducts.length === 0 ? (
        <div className="text-center py-8">
          <Button
            onClick={generateMenu}
            disabled={loading}
            className="bg-blue-500 hover:bg-blue-600 text-white"
            size="lg"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Gerando cardápio...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4 mr-2" />
                Gerar Cardápio com IA
              </>
            )}
          </Button>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-3">
            A IA irá sugerir produtos, descrições e preços baseados no seu tipo de negócio
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-gray-700 dark:text-gray-300">
              {generatedProducts.filter(p => p.selected).length} de {generatedProducts.length} produtos selecionados
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={generateMenu}
              disabled={loading}
            >
              <Sparkles className="h-3 w-3 mr-1" />
              Gerar Novos
            </Button>
          </div>

          <div className="max-h-96 overflow-y-auto space-y-2 border rounded-lg p-4 dark:border-gray-700">
            {generatedProducts.map((product, index) => (
              <div
                key={index}
                className={`p-3 rounded-lg border transition-all cursor-pointer ${
                  product.selected
                    ? 'bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800'
                    : 'bg-gray-50 dark:bg-gray-800 border-gray-200 dark:border-gray-700'
                }`}
                onClick={() => handleToggleProduct(index)}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      {product.selected ? (
                        <Check className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                      ) : (
                        <X className="h-4 w-4 text-gray-400" />
                      )}
                      <h4 className="font-semibold text-gray-900 dark:text-white">
                        {product.name}
                      </h4>
                      <span className="text-xs px-2 py-0.5 bg-gray-200 dark:bg-gray-700 rounded text-gray-600 dark:text-gray-400">
                        {product.category}
                      </span>
                    </div>
                    <p className="text-sm text-gray-600 dark:text-gray-400 mb-2">
                      {product.description}
                    </p>
                    <p className="text-sm font-bold text-blue-600 dark:text-blue-400">
                      R$ {product.price.toFixed(2)}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="flex gap-3">
            <Button
              variant="outline"
              onClick={onClose}
              className="flex-1"
            >
              Cancelar
            </Button>
            <Button
              onClick={handleAddSelected}
              disabled={generatedProducts.filter(p => p.selected).length === 0}
              className="flex-1 bg-blue-500 hover:bg-blue-600 text-white"
            >
              Adicionar {generatedProducts.filter(p => p.selected).length} Produto(s)
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

