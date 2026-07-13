'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Search, TrendingUp } from 'lucide-react'

export function KeywordAnalysis() {
  const [keyword, setKeyword] = useState('')
  const [suggestions, setSuggestions] = useState<string[]>([])

  const handleAnalyze = () => {
    if (!keyword) return

    // Simular sugestões baseadas em produtos
    const mockSuggestions = [
      `${keyword} delivery`,
      `${keyword} online`,
      `melhor ${keyword}`,
      `${keyword} perto de mim`,
      `comprar ${keyword}`,
    ]
    setSuggestions(mockSuggestions)
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">Análise de Palavras-chave</h2>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          Descubra palavras-chave relevantes para suas campanhas de Google Ads
        </p>
      </div>

      <div className="space-y-4">
        <div>
          <Label htmlFor="keyword" className="text-gray-700 dark:text-gray-300">
            Palavra-chave Base
          </Label>
          <div className="flex gap-2">
            <Input
              id="keyword"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Ex: pizza, hambúrguer, comida japonesa"
              className="dark:bg-gray-700 dark:text-white dark:border-gray-600"
            />
            <Button
              onClick={handleAnalyze}
              className="bg-blue-500 hover:bg-blue-600 text-white"
            >
              <Search className="h-4 w-4 mr-2" />
              Analisar
            </Button>
          </div>
        </div>

        {suggestions.length > 0 && (
          <div className="bg-gray-50 dark:bg-gray-900/50 p-6 rounded-lg border border-gray-200 dark:border-gray-700">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
              <TrendingUp className="h-5 w-5" />
              Sugestões de Palavras-chave
            </h3>
            <div className="space-y-2">
              {suggestions.map((suggestion, index) => (
                <div
                  key={index}
                  className="flex items-center justify-between p-3 bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700"
                >
                  <span className="text-sm text-gray-900 dark:text-white">{suggestion}</span>
                  <Button
                    variant="outline"
                    size="sm"
                    className="dark:border-gray-600 dark:text-white dark:hover:bg-gray-700"
                  >
                    Copiar
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}


