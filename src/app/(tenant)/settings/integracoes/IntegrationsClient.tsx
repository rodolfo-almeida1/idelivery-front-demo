'use client';

import { useState } from 'react';
import { 
  Key, 
  Webhook as WebhookIcon, 
  Plus, 
  Trash2, 
  Copy, 
  Check, 
  RefreshCw,
  ExternalLink,
  ShieldCheck,
  Zap,
  Power,
  FileText
} from 'lucide-react';
import { toast } from 'sonner';
import { 
  generateApiKey, 
  createWebhook, 
  deleteWebhook, 
  toggleWebhook 
} from '@/app/actions/integrations';

interface Webhook {
  id: string;
  url: string;
  name: string | null;
  isActive: boolean;
  secret: string;
  events: string[];
}

interface IntegrationsClientProps {
  apiKey: string | null;
  webhooks: Webhook[];
}

export default function IntegrationsClient({ apiKey, webhooks }: IntegrationsClientProps) {
  const [isGeneratingKey, setIsGeneratingKey] = useState(false);
  const [isCreatingWebhook, setIsCreatingWebhook] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  
  // Form state
  const [webhookUrl, setWebhookUrl] = useState('');
  const [webhookName, setWebhookName] = useState('');

  const handleCopyKey = () => {
    if (apiKey) {
      navigator.clipboard.writeText(apiKey);
      setCopiedKey(true);
      toast.success('Chave de API copiada!');
      setTimeout(() => setCopiedKey(false), 2000);
    }
  };

  const handleGenerateKey = async () => {
    if (apiKey && !confirm('Gerar uma nova chave invalidará a chave atual. Deseja continuar?')) {
      return;
    }

    setIsGeneratingKey(true);
    const result = await generateApiKey();
    setIsGeneratingKey(false);

    if (result.success) {
      toast.success('Chave de API gerada com sucesso!');
    } else {
      toast.error(result.error || 'Erro ao gerar chave');
    }
  };

  const handleCreateWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!webhookUrl) return;

    setIsCreatingWebhook(true);
    const result = await createWebhook({
      url: webhookUrl,
      name: webhookName || undefined,
      events: ['ORDER_CREATED', 'ORDER_STATUS_CHANGED']
    });
    setIsCreatingWebhook(false);

    if (result.success) {
      toast.success('Webhook criado com sucesso!');
      setWebhookUrl('');
      setWebhookName('');
    } else {
      toast.error(result.error || 'Erro ao criar webhook');
    }
  };

  const handleDeleteWebhook = async (id: string) => {
    if (!confirm('Tem certeza que deseja excluir este webhook?')) return;

    const result = await deleteWebhook(id);
    if (result.success) {
      toast.success('Webhook excluído');
    } else {
      toast.error(result.error || 'Erro ao excluir');
    }
  };

  const handleToggleWebhook = async (id: string, currentStatus: boolean) => {
    const result = await toggleWebhook(id, !currentStatus);
    if (result.success) {
      toast.success(currentStatus ? 'Webhook desativado' : 'Webhook ativado');
    } else {
      toast.error(result.error || 'Erro ao alterar status');
    }
  };

  return (
    <div className="space-y-10">
      {/* API Key Section */}
      <section className="space-y-4">
        <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400">
          <Key className="h-5 w-5" />
          <h3 className="font-semibold">Chave de API (Acesso Programático)</h3>
        </div>
        
        <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl p-5">
          <p className="text-sm text-slate-600 dark:text-slate-400 mb-4">
            Use esta chave para autenticar requisições de sistemas externos à nossa API. 
            <span className="font-bold text-red-500 dark:text-red-400"> Nunca compartilhe sua chave privada.</span>
          </p>

          <div className="flex flex-col sm:flex-row gap-3">
            <div className="flex-1 relative">
              <input
                type="text"
                readOnly
                value={apiKey || 'Nenhuma chave gerada'}
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-4 py-2.5 font-mono text-sm pr-10"
              />
              {apiKey && (
                <button
                  onClick={handleCopyKey}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors"
                >
                  {copiedKey ? <Check className="h-4 w-4 text-green-500" /> : <Copy className="h-4 w-4 text-slate-400" />}
                </button>
              )}
            </div>
            <button
              onClick={handleGenerateKey}
              disabled={isGeneratingKey}
              className="flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-5 py-2.5 rounded-lg font-medium transition-all"
            >
              <RefreshCw className={`h-4 w-4 ${isGeneratingKey ? 'animate-spin' : ''}`} />
              {apiKey ? 'Regerar Chave' : 'Gerar Chave'}
            </button>
          </div>
        </div>
      </section>

      {/* Webhooks Section */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-purple-600 dark:text-purple-400">
            <WebhookIcon className="h-5 w-5" />
            <h3 className="font-semibold">Webhooks (Notificações em Tempo Real)</h3>
          </div>
        </div>

        <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl p-5">
          <p className="text-sm text-slate-600 dark:text-slate-400 mb-6">
            Configure URLs para receber notificações automáticas sempre que um novo pedido for criado ou mudar de status.
          </p>

          <form onSubmit={handleCreateWebhook} className="grid grid-cols-1 md:grid-cols-12 gap-4 mb-8">
            <div className="md:col-span-4">
              <label className="block text-xs font-medium text-slate-500 uppercase mb-1.5 ml-1">Nome (Opcional)</label>
              <input
                type="text"
                placeholder="Ex: Meu PDV Físico"
                value={webhookName}
                onChange={(e) => setWebhookName(e.target.value)}
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-4 py-2.5 text-sm"
              />
            </div>
            <div className="md:col-span-6">
              <label className="block text-xs font-medium text-slate-500 uppercase mb-1.5 ml-1">URL de Destino</label>
              <input
                type="url"
                required
                placeholder="https://seu-sistema.com/api/webhook"
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-4 py-2.5 text-sm"
              />
            </div>
            <div className="md:col-span-2 flex items-end">
              <button
                type="submit"
                disabled={isCreatingWebhook}
                className="w-full flex items-center justify-center gap-2 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white px-4 py-2.5 rounded-lg font-medium transition-all"
              >
                <Plus className="h-4 w-4" />
                Adicionar
              </button>
            </div>
          </form>

          {/* Webhooks List */}
          <div className="space-y-3">
            {webhooks.length === 0 ? (
              <div className="text-center py-8 border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-xl">
                <WebhookIcon className="h-8 w-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                <p className="text-sm text-slate-400">Nenhum webhook configurado ainda.</p>
              </div>
            ) : (
              webhooks.map((wh) => (
                <div 
                  key={wh.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-semibold text-sm text-slate-900 dark:text-white">
                        {wh.name || 'Webhook sem nome'}
                      </span>
                      {!wh.isActive && (
                        <span className="bg-slate-100 dark:bg-slate-800 text-slate-500 text-[10px] font-bold px-1.5 py-0.5 rounded uppercase">
                          Inativo
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <ExternalLink className="h-3 w-3" />
                      <span className="truncate">{wh.url}</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {wh.events.map(event => (
                        <span key={event} className="bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 text-[10px] px-2 py-0.5 rounded-full border border-blue-100 dark:border-blue-800/30">
                          {event}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    <button
                      onClick={() => handleToggleWebhook(wh.id, wh.isActive)}
                      className={`p-2 rounded-lg transition-colors ${
                        wh.isActive 
                          ? 'text-green-600 hover:bg-green-50 dark:hover:bg-green-900/20' 
                          : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                      title={wh.isActive ? 'Desativar' : 'Ativar'}
                    >
                      <Power className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => handleDeleteWebhook(wh.id)}
                      className="p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors"
                      title="Excluir"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Documentation Link Section */}
      <section className="bg-blue-50 dark:bg-blue-900/10 border border-blue-100 dark:border-blue-900/30 rounded-2xl p-6">
        <div className="flex items-start gap-4">
          <div className="bg-blue-600 rounded-xl p-3 text-white shrink-0">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <h3 className="font-bold text-blue-900 dark:text-blue-100 mb-1">Como integrar meu sistema?</h3>
            <p className="text-sm text-blue-700 dark:text-blue-300 mb-4">
              Nossa API segue padrões REST universais. Você pode baixar nossa especificação técnica para entregar ao desenvolvedor do seu sistema atual.
            </p>
            <div className="flex flex-wrap gap-3">
              <button className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-2">
                <FileText className="h-4 w-4" />
                Documentação API (PDF)
              </button>
              <button className="bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-700 px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-2">
                <Zap className="h-4 w-4" />
                Exemplo de Payload JSON
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
