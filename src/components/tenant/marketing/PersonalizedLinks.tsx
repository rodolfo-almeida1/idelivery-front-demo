'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Share2, Copy, Check, ExternalLink } from 'lucide-react'
import { toast } from '@/hooks/useToast'
import { useTenantUrl } from '@/hooks/useTenantUrl'

export function PersonalizedLinks() {
  const baseUrl = useTenantUrl()
  const [copied, setCopied] = useState(false)
  const [formData, setFormData] = useState({
    baseUrl: '',
    customPath: '',
    couponCode: '',
  })

  useEffect(() => {
    if (baseUrl) {
      setFormData(prev => ({ ...prev, baseUrl }))
    }
  }, [baseUrl])

  const generateLink = () => {
    if (!formData.baseUrl) return ''

    let link = formData.baseUrl
    if (formData.customPath) {
      link += `/${formData.customPath}`
    }
    if (formData.couponCode) {
      link += `?coupon=${formData.couponCode}`
    }

    return link
  }

  const handleCopy = () => {
    const link = generateLink()
    if (link) {
      navigator.clipboard.writeText(link)
      setCopied(true)
      toast({
        title: 'Sucesso!',
        description: 'Link copiado para a área de transferência',
      })
      setTimeout(() => setCopied(false), 2000)
    }
  }

  const personalizedLink = generateLink()

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">Links Personalizados</h2>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          Crie links curtos e personalizados para compartilhar com cupons pré-aplicados
        </p>
      </div>

      <div className="space-y-4">
        <div>
          <Label htmlFor="baseUrl" className="text-gray-700 dark:text-gray-300">
            URL Base *
          </Label>
          <Input
            id="baseUrl"
            value={formData.baseUrl}
            onChange={(e) => setFormData({ ...formData, baseUrl: e.target.value })}
            placeholder="https://menu.idelivery.app/sua-loja"
            className="dark:bg-gray-700 dark:text-white dark:border-gray-600"
          />
        </div>

        <div>
          <Label htmlFor="customPath" className="text-gray-700 dark:text-gray-300">
            Caminho Personalizado (opcional)
          </Label>
          <Input
            id="customPath"
            value={formData.customPath}
            onChange={(e) => setFormData({ ...formData, customPath: e.target.value })}
            placeholder="promocao-natal"
            className="dark:bg-gray-700 dark:text-white dark:border-gray-600"
          />
        </div>

        <div>
          <Label htmlFor="couponCode" className="text-gray-700 dark:text-gray-300">
            Cupom (opcional)
          </Label>
          <Input
            id="couponCode"
            value={formData.couponCode}
            onChange={(e) => setFormData({ ...formData, couponCode: e.target.value })}
            placeholder="NATAL2024"
            className="dark:bg-gray-700 dark:text-white dark:border-gray-600"
          />
        </div>
      </div>

      {personalizedLink && (
        <div className="bg-gray-50 dark:bg-gray-900/50 p-4 rounded-lg border border-gray-200 dark:border-gray-700">
          <Label className="text-gray-700 dark:text-gray-300 mb-2 block">Link Personalizado:</Label>
          <div className="flex items-center gap-2">
            <Input
              value={personalizedLink}
              readOnly
              className="flex-1 dark:bg-gray-700 dark:text-white dark:border-gray-600 font-mono text-sm"
            />
            <Button
              onClick={handleCopy}
              variant="outline"
              size="sm"
              className="dark:border-gray-600 dark:text-white dark:hover:bg-gray-700"
            >
              {copied ? (
                <Check className="h-4 w-4 text-green-500" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
            </Button>
            <Button
              onClick={() => window.open(personalizedLink, '_blank')}
              variant="outline"
              size="sm"
              className="dark:border-gray-600 dark:text-white dark:hover:bg-gray-700"
            >
              <ExternalLink className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

