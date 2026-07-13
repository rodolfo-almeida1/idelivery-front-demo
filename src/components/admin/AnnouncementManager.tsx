'use client'

import { useState } from 'react'
import { Bell, Save, Trash2, Loader2, AlertCircle, CheckCircle2, Info, AlertTriangle, Calendar } from 'lucide-react'
import { upsertAnnouncement, deleteAnnouncement } from '@/server/actions/admin'
import { formatDate } from '@/lib/utils/format'
import { toast } from 'sonner'

export function AnnouncementManager({
  initialAnnouncements,
  totalTenants,
  activeTenants,
}: {
  initialAnnouncements: any[]
  totalTenants?: number
  activeTenants?: number
}) {
  const [loading, setLoading] = useState(false)
  const [announcements, setAnnouncements] = useState(initialAnnouncements)
  const [formData, setFormData] = useState({
    id: '',
    title: '',
    message: '',
    type: 'INFO',
    isActive: true,
    targetPlans: [] as string[],
    targetStatuses: [] as string[],
    activityFilter: 'ALL' as 'ALL' | 'ACTIVE_7D' | 'INACTIVE_7D'
  })

  const PLAN_OPTIONS = ['FREE', 'BASIC', 'PREMIUM', 'ENTERPRISE']
  const STATUS_OPTIONS = ['ACTIVE', 'INACTIVE', 'SUSPENDED', 'BLOCKED']
const PLAN_LABELS: Record<string, string> = {
  FREE: 'Gratuito',
  BASIC: 'Básico',
  PREMIUM: 'Premium',
  ENTERPRISE: 'Empresarial',
}
const STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'Ativo',
  INACTIVE: 'Inativo',
  SUSPENDED: 'Suspenso',
  BLOCKED: 'Bloqueado',
}

  const toggleArrayValue = (field: 'targetPlans' | 'targetStatuses', value: string) => {
    setFormData((prev) => ({
      ...prev,
      [field]: prev[field].includes(value)
        ? prev[field].filter((item) => item !== value)
        : [...prev[field], value],
    }))
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      const result = await upsertAnnouncement(formData)
      if (result.success) {
        toast.success('Aviso global salvo!')
        setFormData({
          id: '',
          title: '',
          message: '',
          type: 'INFO',
          isActive: true,
          targetPlans: [],
          targetStatuses: [],
          activityFilter: 'ALL',
        })
        window.location.reload() // Recarrega para atualizar lista (server component parent)
      } else {
        toast.error(result.error)
      }
    } catch (error) {
      toast.error('Erro ao salvar')
    } finally {
      setLoading(false)
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Excluir este aviso para todos os lojistas?')) return
    try {
      const result = await deleteAnnouncement(id)
      if (result.success) {
        toast.success('Aviso removido')
        window.location.reload()
      }
    } catch (error) {
      toast.error('Erro ao excluir')
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
      <div className="lg:col-span-1">
        <form onSubmit={handleSave} className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <Bell className="h-5 w-5 text-blue-500" />
            {formData.id ? 'Editar Aviso' : 'Novo Aviso Global'}
          </h2>
          
          <div className="space-y-2">
            <label className="text-xs font-bold uppercase text-slate-500">Título</label>
            <input 
              required
              value={formData.title}
              onChange={e => setFormData({...formData, title: e.target.value})}
              className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Ex: Manutenção Programada"
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs font-bold uppercase text-slate-500">Mensagem</label>
            <textarea 
              required
              value={formData.message}
              onChange={e => setFormData({...formData, message: e.target.value})}
              className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 min-h-[100px]"
              placeholder="Descreva o aviso..."
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-xs font-bold uppercase text-slate-500">Tipo</label>
              <select 
                value={formData.type}
                onChange={e => setFormData({...formData, type: e.target.value})}
                className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="INFO">Informativo</option>
                <option value="WARNING">Aviso/Atenção</option>
                <option value="SUCCESS">Novidade/Sucesso</option>
                <option value="DANGER">Urgente/Erro</option>
              </select>
            </div>
            <div className="space-y-2">
              <label className="text-xs font-bold uppercase text-slate-500">Status</label>
              <div className="flex items-center gap-2 h-10">
                <input 
                  type="checkbox" 
                  checked={formData.isActive}
                  onChange={e => setFormData({...formData, isActive: e.target.checked})}
                  className="w-5 h-5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span className="text-sm font-medium">Ativo</span>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-bold uppercase text-slate-500">Segmentar por Plano (opcional)</label>
            <div className="grid grid-cols-2 gap-2">
              {PLAN_OPTIONS.map((plan) => (
                <label key={plan} className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={formData.targetPlans.includes(plan)}
                    onChange={() => toggleArrayValue('targetPlans', plan)}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span>{PLAN_LABELS[plan] || plan}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-bold uppercase text-slate-500">Segmentar por Status da Loja (opcional)</label>
            <div className="grid grid-cols-2 gap-2">
              {STATUS_OPTIONS.map((status) => (
                <label key={status} className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={formData.targetStatuses.includes(status)}
                    onChange={() => toggleArrayValue('targetStatuses', status)}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span>{STATUS_LABELS[status] || status}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-bold uppercase text-slate-500">Segmentar por Atividade (7 dias)</label>
            <select
              value={formData.activityFilter}
              onChange={e => setFormData({ ...formData, activityFilter: e.target.value as 'ALL' | 'ACTIVE_7D' | 'INACTIVE_7D' })}
              className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="ALL">Todas as lojas</option>
              <option value="ACTIVE_7D">Somente lojas com pedidos nos últimos 7 dias</option>
              <option value="INACTIVE_7D">Somente lojas sem pedidos nos últimos 7 dias</option>
            </select>
          </div>

          <button 
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-lg shadow-blue-900/20 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Save className="h-5 w-5" />}
            {formData.id ? 'Atualizar Aviso' : 'Publicar para Todos'}
          </button>
          
          {formData.id && (
            <button 
              type="button"
              onClick={() => setFormData({
                id: '',
                title: '',
                message: '',
                type: 'INFO',
                isActive: true,
                targetPlans: [],
                targetStatuses: [],
                activityFilter: 'ALL',
              })}
              className="w-full py-2 text-slate-500 text-sm font-medium hover:underline"
            >
              Cancelar Edição
            </button>
          )}
        </form>
      </div>

      <div className="lg:col-span-2 space-y-4">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">Avisos Ativos</h2>
        {announcements.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 p-12 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-slate-500">
            Nenhum aviso global publicado no momento.
          </div>
        ) : (
          <div className="space-y-4">
            {announcements.map((ann) => (
              <div key={ann.id} className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-start gap-4 group">
                <div className={`p-2.5 rounded-xl flex-shrink-0 ${
                  ann.type === 'DANGER' ? 'bg-red-50 text-red-600' :
                  ann.type === 'WARNING' ? 'bg-amber-50 text-amber-600' :
                  ann.type === 'SUCCESS' ? 'bg-green-50 text-green-600' :
                  'bg-blue-50 text-blue-600'
                }`}>
                  {ann.type === 'DANGER' ? <AlertCircle size={24} /> :
                   ann.type === 'WARNING' ? <AlertTriangle size={24} /> :
                   ann.type === 'SUCCESS' ? <CheckCircle2 size={24} /> :
                   <Info size={24} />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-bold text-slate-900 dark:text-white truncate">{ann.title}</h3>
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button 
                        onClick={() => setFormData({
                          id: ann.id || '',
                          title: ann.title || '',
                          message: ann.message || '',
                          type: ann.type || 'INFO',
                          isActive: typeof ann.isActive === 'boolean' ? ann.isActive : true,
                          targetPlans: Array.isArray(ann.targetPlans) ? ann.targetPlans : [],
                          targetStatuses: Array.isArray(ann.targetStatuses) ? ann.targetStatuses : [],
                          activityFilter: ann.activityFilter || 'ALL',
                        })}
                        className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                      >
                        <Save size={16} />
                      </button>
                      <button 
                        onClick={() => handleDelete(ann.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 line-clamp-2">{ann.message}</p>
                  <div className="flex items-center gap-3 mt-3">
                    <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${ann.isActive ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500'}`}>
                      {ann.isActive ? 'Visível' : 'Inativo'}
                    </span>
                    {(ann.targetPlans?.length || ann.targetStatuses?.length || (ann.activityFilter && ann.activityFilter !== 'ALL')) ? (
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-blue-100 text-blue-700">
                        Segmentado
                      </span>
                    ) : null}
                    <span className="text-[10px] text-slate-400 flex items-center gap-1">
                      <Calendar size={10} />
                      {formatDate(ann.createdAt)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
