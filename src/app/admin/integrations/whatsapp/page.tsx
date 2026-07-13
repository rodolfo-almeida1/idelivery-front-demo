import { MessageCircle } from 'lucide-react'
import { SalesWhatsAppAutomationCard } from '@/components/admin/SalesWhatsAppAutomationCard'

export default function AdminIntegrationsWhatsAppPage() {
  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3">
          <MessageCircle className="h-5 w-5 text-green-600" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">WhatsApp central iDelivery</h2>
        </div>
        <div className="p-6 space-y-3 text-sm text-slate-700 dark:text-slate-300">
          <p>
            O canal comercial usa a <strong>Evolution API</strong> (mesma infra dos bots das lojas, instância
            separada). Configure e conecte pelo card abaixo.
          </p>
          <p>
            Webhook de entrada: <strong>https://painel.idelivery.app/api/whatsapp/webhook</strong>
          </p>
        </div>
      </div>

      <SalesWhatsAppAutomationCard />
    </div>
  )
}
