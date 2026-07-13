'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { QrCode, Download, Copy, Check } from 'lucide-react'
import { toast } from '@/hooks/useToast'
import { useSession } from 'next-auth/react'
import { useTenantUrl } from '@/hooks/useTenantUrl'

export function QRCodeGenerator() {
  const { data: session } = useSession()
  const baseUrl = useTenantUrl()
  const [url, setUrl] = useState('')
  const [qrCodeUrl, setQrCodeUrl] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (baseUrl) {
      setUrl(baseUrl)
    }
  }, [baseUrl])

  const generateQRCode = () => {
    if (!url) {
      toast({
        title: 'Erro',
        description: 'URL é obrigatória',
        variant: 'destructive',
      })
      return
    }

    // Usar API pública de QR Code
    const encodedUrl = encodeURIComponent(url)
    const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodedUrl}`
    setQrCodeUrl(qrUrl)
  }

  const handleDownload = () => {
    if (!qrCodeUrl) return

    const link = document.createElement('a')
    link.href = qrCodeUrl
    link.download = 'qrcode.png'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)

    toast({
      title: 'Sucesso!',
      description: 'QR Code baixado com sucesso',
    })
  }

  const handleCopy = () => {
    if (!qrCodeUrl) return

    navigator.clipboard.writeText(qrCodeUrl)
    setCopied(true)
    toast({
      title: 'Sucesso!',
      description: 'URL do QR Code copiada',
    })
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">Gerador de QR Code</h2>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          Crie QR codes para compartilhar seu cardápio ou links de campanhas
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-4">
          <div>
            <Label htmlFor="url" className="text-gray-700 dark:text-gray-300">
              URL ou Link *
            </Label>
            <Input
              id="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://menu.idelivery.app/sua-loja"
              className="dark:bg-gray-700 dark:text-white dark:border-gray-600"
            />
          </div>

          <Button
            onClick={generateQRCode}
            className="bg-blue-500 hover:bg-blue-600 text-white w-full"
          >
            <QrCode className="h-4 w-4 mr-2" />
            Gerar QR Code
          </Button>
        </div>

        <div className="flex flex-col items-center justify-center bg-gray-50 dark:bg-gray-900/50 p-6 rounded-lg border border-gray-200 dark:border-gray-700 min-h-[300px]">
          {qrCodeUrl ? (
            <div className="space-y-4">
              <img
                src={qrCodeUrl}
                alt="QR Code"
                className="w-64 h-64 mx-auto border-4 border-white dark:border-gray-800 rounded-lg shadow-lg"
              />
              <div className="flex gap-2">
                <Button
                  onClick={handleDownload}
                  variant="outline"
                  size="sm"
                  className="dark:border-gray-600 dark:text-white dark:hover:bg-gray-700"
                >
                  <Download className="h-4 w-4 mr-2" />
                  Baixar
                </Button>
                <Button
                  onClick={handleCopy}
                  variant="outline"
                  size="sm"
                  className="dark:border-gray-600 dark:text-white dark:hover:bg-gray-700"
                >
                  {copied ? (
                    <>
                      <Check className="h-4 w-4 mr-2 text-green-500" />
                      Copiado!
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4 mr-2" />
                      Copiar URL
                    </>
                  )}
                </Button>
              </div>
            </div>
          ) : (
            <div className="text-center text-gray-500 dark:text-gray-400">
              <QrCode className="h-16 w-16 mx-auto mb-4 opacity-50" />
              <p>Insira uma URL e clique em &quot;Gerar QR Code&quot;</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

