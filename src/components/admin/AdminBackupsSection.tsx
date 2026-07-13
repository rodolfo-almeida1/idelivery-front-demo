'use client'

import { useState, useEffect } from 'react'
import { Database, Download, RefreshCw, Loader2, HardDrive } from 'lucide-react'
import { toast } from 'sonner'
import { formatDateTime } from '@/lib/utils/format'

interface BackupItem {
  filename: string
  createdAt: string
  sizeBytes: number
  sizeFormatted: string
}

export function AdminBackupsSection() {
  const [backups, setBackups] = useState<BackupItem[]>([])
  const [loading, setLoading] = useState(true)
  const [running, setRunning] = useState(false)

  const fetchBackups = async () => {
    try {
      const res = await fetch('/api/admin/backups')
      const data = await res.json()
      if (res.ok) {
        setBackups(data.backups || [])
      } else {
        toast.error(data.error || 'Erro ao carregar backups')
      }
    } catch {
      toast.error('Erro de conexão ao carregar backups')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchBackups()
  }, [])

  const handleRunBackup = async () => {
    setRunning(true)
    try {
      const res = await fetch('/api/admin/backups', { method: 'POST' })
      const data = await res.json()
      if (res.ok) {
        toast.success(data.message || 'Backup iniciado')
        // Atualiza a lista após alguns segundos
        setTimeout(() => fetchBackups(), 3000)
      } else {
        toast.error(data.error || 'Erro ao iniciar backup')
      }
    } catch {
      toast.error('Erro de conexão')
    } finally {
      setRunning(false)
    }
  }

  const downloadUrl = (filename: string) => {
    return `/api/admin/backups/download/${encodeURIComponent(filename)}`
  }

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
      <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3">
        <div className="p-2 bg-amber-50 dark:bg-amber-900/20 rounded-lg">
          <HardDrive className="h-5 w-5 text-amber-600" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Backups do Banco</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Backup diário às 2h. Arquivos disponíveis por 3 dias.
          </p>
        </div>
      </div>
      <div className="p-6 space-y-4">
        <div className="flex flex-wrap gap-2 items-center justify-between">
          <button
            onClick={handleRunBackup}
            disabled={loading || running}
            className="flex items-center gap-2 px-4 py-2.5 bg-amber-600 hover:bg-amber-700 text-white font-semibold rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {running ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            {running ? 'Iniciando...' : 'Fazer backup agora'}
          </button>
          {!loading && (
            <button
              onClick={() => { setLoading(true); fetchBackups(); }}
              disabled={loading}
              className="flex items-center gap-2 px-3 py-2 text-sm text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Atualizar lista
            </button>
          )}
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-8 text-slate-500">
            <Loader2 className="h-8 w-8 animate-spin" />
          </div>
        ) : backups.length === 0 ? (
          <div className="py-8 text-center text-slate-500 dark:text-slate-400 rounded-xl bg-slate-50 dark:bg-slate-800/50">
            <Database className="h-12 w-12 mx-auto mb-2 opacity-50" />
            <p className="font-medium">Nenhum backup encontrado</p>
            <p className="text-sm mt-1">Clique em &quot;Fazer backup agora&quot; ou aguarde o backup diário às 2h</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700">
                  <th className="text-left py-3 px-4 font-semibold text-slate-700 dark:text-slate-300">Data</th>
                  <th className="text-left py-3 px-4 font-semibold text-slate-700 dark:text-slate-300">Arquivo</th>
                  <th className="text-left py-3 px-4 font-semibold text-slate-700 dark:text-slate-300">Tamanho</th>
                  <th className="text-right py-3 px-4 font-semibold text-slate-700 dark:text-slate-300">Ação</th>
                </tr>
              </thead>
              <tbody>
                {backups.map((b) => (
                  <tr
                    key={b.filename}
                    className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  >
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                      {formatDateTime(b.createdAt)}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-700 dark:text-slate-300">
                      {b.filename}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                      {b.sizeFormatted}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <a
                        href={downloadUrl(b.filename)}
                        download={b.filename}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 font-medium rounded-lg hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-colors"
                      >
                        <Download className="h-4 w-4" />
                        Baixar
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
