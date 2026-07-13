'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Calendar, Plus } from 'lucide-react'

export function SeasonalCampaigns() {
  const seasonalTemplates = [
    { id: '1', name: 'Natal', date: '25 de Dezembro', icon: '🎄' },
    { id: '2', name: 'Ano Novo', date: '31 de Dezembro', icon: '🎆' },
    { id: '3', name: 'Dia das Mães', date: 'Segundo domingo de Maio', icon: '💐' },
    { id: '4', name: 'Dia dos Pais', date: 'Segundo domingo de Agosto', icon: '👔' },
    { id: '5', name: 'Páscoa', date: 'Data variável', icon: '🐰' },
    { id: '6', name: 'Dia dos Namorados', date: '12 de Junho', icon: '💕' },
  ]

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">Campanhas Sazonais</h2>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          Crie campanhas para datas comemorativas e eventos sazonais
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {seasonalTemplates.map((template) => (
          <div
            key={template.id}
            className="bg-white dark:bg-gray-800 p-6 rounded-lg border border-gray-200 dark:border-gray-700 hover:border-blue-500 dark:hover:border-blue-500 transition-colors"
          >
            <div className="text-4xl mb-3">{template.icon}</div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-1">{template.name}</h3>
            <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">{template.date}</p>
            <Button
              variant="outline"
              className="w-full dark:border-gray-600 dark:text-white dark:hover:bg-gray-700"
            >
              <Plus className="h-4 w-4 mr-2" />
              Criar Campanha
            </Button>
          </div>
        ))}
      </div>
    </div>
  )
}


