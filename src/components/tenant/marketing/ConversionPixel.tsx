'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Target, Copy, Check } from 'lucide-react'
import { toast } from '@/hooks/useToast'

export function ConversionPixel() {
  const [copied, setCopied] = useState(false)
  const [pixelId, setPixelId] = useState('')

  const pixelCode = pixelId
    ? `<!-- Google Ads Conversion Pixel -->
<script async src="https://www.googletagmanager.com/gtag/js?id=${pixelId}"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
  gtag('config', '${pixelId}');
</script>

<!-- Facebook Pixel -->
<script>
  !function(f,b,e,v,n,t,s)
  {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
  n.callMethod.apply(n,arguments):n.queue.push(arguments)};
  if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
  n.queue=[];t=b.createElement(e);t.async=!0;
  t.src=v;s=b.getElementsByTagName(e)[0];
  s.parentNode.insertBefore(t,s)}(window, document,'script',
  'https://connect.facebook.net/en_US/fbevents.js');
  fbq('init', '${pixelId}');
  fbq('track', 'PageView');
</script>
<noscript><img height="1" width="1" style="display:none"
  src="https://www.facebook.com/tr?id=${pixelId}&ev=PageView&noscript=1"
/></noscript>`
    : ''

  const handleCopy = () => {
    if (pixelCode) {
      navigator.clipboard.writeText(pixelCode)
      setCopied(true)
      toast({
        title: 'Sucesso!',
        description: 'Código do pixel copiado',
      })
      setTimeout(() => setCopied(false), 2000)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">Pixel de Conversão</h2>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          Configure pixels de rastreamento para Google Ads e Facebook Ads
        </p>
      </div>

      <div className="space-y-4">
        <div>
          <Label htmlFor="pixelId" className="text-gray-700 dark:text-gray-300">
            ID do Pixel
          </Label>
          <Input
            id="pixelId"
            value={pixelId}
            onChange={(e) => setPixelId(e.target.value)}
            placeholder="AW-123456789 ou 123456789012345"
            className="dark:bg-gray-700 dark:text-white dark:border-gray-600"
          />
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
            Cole o ID do seu pixel do Google Ads ou Facebook Ads
          </p>
        </div>

        {pixelCode && (
          <div className="bg-gray-50 dark:bg-gray-900/50 p-4 rounded-lg border border-gray-200 dark:border-gray-700">
            <div className="flex items-center justify-between mb-2">
              <Label className="text-gray-700 dark:text-gray-300">Código do Pixel:</Label>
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
                    Copiar
                  </>
                )}
              </Button>
            </div>
            <pre className="bg-gray-900 dark:bg-black text-green-400 p-4 rounded text-xs overflow-x-auto">
              {pixelCode}
            </pre>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-2">
              Cole este código no &lt;head&gt; do seu site ou use o Google Tag Manager
            </p>
          </div>
        )}
      </div>
    </div>
  )
}


