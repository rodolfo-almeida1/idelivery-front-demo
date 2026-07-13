'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Copy, ExternalLink, Check } from 'lucide-react'
import { toast } from '@/hooks/useToast'
import { useSession } from 'next-auth/react'
import { useTenantUrl } from '@/hooks/useTenantUrl'

export function UTMLinkGenerator() {
  const { data: session } = useSession()
  const baseUrl = useTenantUrl()
  const [copied, setCopied] = useState(false)
  const [formData, setFormData] = useState({
    baseUrl: '',
    source: '',
    medium: '',
    campaign: '',
    term: '',
    content: '',
  })

  useEffect(() => {
    if (baseUrl) {
      setFormData(prev => ({ ...prev, baseUrl }))
    }
  }, [baseUrl])

  const generateUTMLink = () => {
    if (!formData.baseUrl) {
      toast({
        title: 'Erro',
        description: 'URL base é obrigatória',
        variant: 'destructive',
      })
      return
    }

    const url = new URL(formData.baseUrl)
    if (formData.source) url.searchParams.set('utm_source', formData.source)
    if (formData.medium) url.searchParams.set('utm_medium', formData.medium)
    if (formData.campaign) url.searchParams.set('utm_campaign', formData.campaign)
    if (formData.term) url.searchParams.set('utm_term', formData.term)
    if (formData.content) url.searchParams.set('utm_content', formData.content)

    return url.toString()
  }

  const handleCopy = () => {
    const link = generateUTMLink()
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

  const handleSave = async () => {
    const link = generateUTMLink()
    if (!link) return

    try {
      const response = await fetch('/api/marketing/utm-links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: link,
          source: formData.source,
          medium: formData.medium,
          campaign: formData.campaign,
          term: formData.term,
          content: formData.content,
        }),
      })

      if (response.ok) {
        toast({
          title: 'Sucesso!',
          description: 'Link salvo com sucesso',
        })
        // Reset form
        setFormData({
          baseUrl: '',
          source: '',
          medium: '',
          campaign: '',
          term: '',
          content: '',
        })
      } else {
        throw new Error('Erro ao salvar link')
      }
    } catch (error) {
      toast({
        title: 'Erro',
        description: 'Não foi possível salvar o link',
        variant: 'destructive',
      })
    }
  }

  const utmLink = generateUTMLink()

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">Gerador de Links UTM</h2>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          Crie links rastreáveis para suas campanhas de marketing
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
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
          <Label htmlFor="source" className="text-gray-700 dark:text-gray-300">
            Fonte (utm_source) *
          </Label>
          <Input
            id="source"
            value={formData.source}
            onChange={(e) => setFormData({ ...formData, source: e.target.value })}
            placeholder="google, facebook, instagram"
            className="dark:bg-gray-700 dark:text-white dark:border-gray-600"
          />
        </div>

        <div>
          <Label htmlFor="medium" className="text-gray-700 dark:text-gray-300">
            Meio (utm_medium) *
          </Label>
          <Input
            id="medium"
            value={formData.medium}
            onChange={(e) => setFormData({ ...formData, medium: e.target.value })}
            placeholder="cpc, email, social"
            className="dark:bg-gray-700 dark:text-white dark:border-gray-600"
          />
        </div>

        <div>
          <Label htmlFor="campaign" className="text-gray-700 dark:text-gray-300">
            Campanha (utm_campaign) *
          </Label>
          <Input
            id="campaign"
            value={formData.campaign}
            onChange={(e) => setFormData({ ...formData, campaign: e.target.value })}
            placeholder="promocao-natal-2024"
            className="dark:bg-gray-700 dark:text-white dark:border-gray-600"
          />
        </div>

        <div>
          <Label htmlFor="term" className="text-gray-700 dark:text-gray-300">
            Termo (utm_term) - Opcional
          </Label>
          <Input
            id="term"
            value={formData.term}
            onChange={(e) => setFormData({ ...formData, term: e.target.value })}
            placeholder="palavra-chave"
            className="dark:bg-gray-700 dark:text-white dark:border-gray-600"
          />
        </div>

        <div>
          <Label htmlFor="content" className="text-gray-700 dark:text-gray-300">
            Conteúdo (utm_content) - Opcional
          </Label>
          <Input
            id="content"
            value={formData.content}
            onChange={(e) => setFormData({ ...formData, content: e.target.value })}
            placeholder="banner-topo, link-texto"
            className="dark:bg-gray-700 dark:text-white dark:border-gray-600"
          />
        </div>
      </div>

      {utmLink && (
        <div className="bg-gray-50 dark:bg-gray-900/50 p-4 rounded-lg border border-gray-200 dark:border-gray-700">
          <Label className="text-gray-700 dark:text-gray-300 mb-2 block">Link Gerado:</Label>
          <div className="flex items-center gap-2">
            <Input
              value={utmLink}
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
              onClick={() => window.open(utmLink, '_blank')}
              variant="outline"
              size="sm"
              className="dark:border-gray-600 dark:text-white dark:hover:bg-gray-700"
            >
              <ExternalLink className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      <div className="flex gap-4">
        <Button
          onClick={handleSave}
          className="bg-blue-500 hover:bg-blue-600 text-white"
        >
          Salvar Link
        </Button>
        <Button
          onClick={handleCopy}
          variant="outline"
          className="dark:border-gray-600 dark:text-white dark:hover:bg-gray-700"
        >
          <Copy className="h-4 w-4 mr-2" />
          Copiar Link
        </Button>
      </div>
    </div>
  )
}

