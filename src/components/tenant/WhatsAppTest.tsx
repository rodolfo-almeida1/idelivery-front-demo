'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { toast } from '@/hooks/useToast'
import { MessageSquare, Send } from 'lucide-react'

interface WhatsAppTestProps {
  tenantId: string
}

export function WhatsAppTest({ tenantId }: WhatsAppTestProps) {
  const [phone, setPhone] = useState('')
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)

  const handleTest = async () => {
    if (!phone || !message) {
      toast({
        title: 'Erro',
        description: 'Preencha o telefone e a mensagem',
        variant: 'destructive',
      })
      return
    }

    setSending(true)
    try {
      const response = await fetch('/api/whatsapp/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, message }),
      })

      const result = await response.json()

      if (result.success) {
        toast({
          title: 'Sucesso!',
          description: 'Mensagem de teste enviada com sucesso!',
          variant: 'success',
        })
        setMessage('')
      } else {
        toast({
          title: 'Erro',
          description: result.error || 'Erro ao enviar mensagem',
          variant: 'destructive',
        })
      }
    } catch (error) {
      console.error('Error testing WhatsApp:', error)
      toast({
        title: 'Erro',
        description: 'Ocorreu um erro ao enviar a mensagem',
        variant: 'destructive',
      })
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="bg-white rounded-xl shadow-lg p-6 border border-gray-100">
      <div className="flex items-center gap-3 mb-4">
        <MessageSquare className="w-6 h-6 text-green-600" />
        <h3 className="text-lg font-bold text-gray-900">Testar Integração WhatsApp</h3>
      </div>
      <p className="text-sm text-gray-600 mb-4">
        Envie uma mensagem de teste para verificar se a integração com o bot está funcionando.
      </p>

      <div className="space-y-4">
        <div>
          <Label htmlFor="test-phone">Número do Telefone</Label>
          <Input
            id="test-phone"
            type="tel"
            placeholder="5511999999999"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="mt-1"
          />
          <p className="text-xs text-gray-500 mt-1">
            Formato: 5511999999999 (código do país + DDD + número)
          </p>
        </div>

        <div>
          <Label htmlFor="test-message">Mensagem</Label>
          <Textarea
            id="test-message"
            placeholder="Digite sua mensagem de teste aqui..."
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={4}
            className="mt-1"
          />
        </div>

        <Button
          onClick={handleTest}
          disabled={sending || !phone || !message}
          className="w-full bg-gradient-to-r from-green-500 to-green-600 hover:from-green-600 hover:to-green-700"
        >
          <Send className="w-4 h-4 mr-2" />
          {sending ? 'Enviando...' : 'Enviar Mensagem de Teste'}
        </Button>
      </div>
    </div>
  )
}

