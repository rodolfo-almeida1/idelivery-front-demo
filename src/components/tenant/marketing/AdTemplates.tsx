'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ImageIcon, Download, Copy } from 'lucide-react'
import { toast } from '@/hooks/useToast'

export function AdTemplates() {
  const [selectedTemplate, setSelectedTemplate] = useState<string | null>(null)

  const templates = [
    { id: '1', name: 'Promoção de Lançamento', type: 'promotion' },
    { id: '2', name: 'Desconto Especial', type: 'discount' },
    { id: '3', name: 'Produto em Destaque', type: 'featured' },
    { id: '4', name: 'Campanha Sazonal', type: 'seasonal' },
  ]

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">Templates de Anúncios</h2>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          Use templates prontos para criar anúncios profissionais para suas redes sociais
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {templates.map((template) => (
          <div
            key={template.id}
            className="bg-white dark:bg-gray-800 p-4 rounded-lg border border-gray-200 dark:border-gray-700 cursor-pointer hover:border-blue-500 dark:hover:border-blue-500 transition-colors"
            onClick={() => setSelectedTemplate(template.id)}
          >
            <div className="bg-gray-100 dark:bg-gray-700 h-32 rounded mb-3 flex items-center justify-center">
              <ImageIcon className="h-8 w-8 text-gray-400 dark:text-gray-500" />
            </div>
            <h3 className="text-sm font-semibold text-gray-900 dark:text-white">{template.name}</h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Template {template.type}</p>
          </div>
        ))}
      </div>

      {selectedTemplate && (
        <div className="bg-gray-50 dark:bg-gray-900/50 p-6 rounded-lg border border-gray-200 dark:border-gray-700">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Personalizar Template</h3>
          <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
            Funcionalidade de personalização será implementada em breve
          </p>
          <div className="flex gap-4">
            <Button variant="outline" className="dark:border-gray-600 dark:text-white dark:hover:bg-gray-700">
              <Download className="h-4 w-4 mr-2" />
              Baixar Template
            </Button>
            <Button variant="outline" className="dark:border-gray-600 dark:text-white dark:hover:bg-gray-700">
              <Copy className="h-4 w-4 mr-2" />
              Copiar Texto
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}


