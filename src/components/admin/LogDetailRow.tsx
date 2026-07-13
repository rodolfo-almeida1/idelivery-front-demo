'use client'

import { useState } from 'react'
import { User, Calendar, ChevronDown, ChevronUp } from 'lucide-react'
import { AuditAction } from '@prisma/client'

interface LogRowData {
  id: string
  action: AuditAction
  entityType: string
  entityId: string | null
  userId: string | null
  ipAddress: string | null
  createdAt: Date
  changes: Record<string, unknown> | null
  userName: string | null
  userEmail: string | null
}

interface Props {
  log: LogRowData
  actionLabel: string
  entityLabel: string
  formattedDate: string
}

export function LogDetailRow({ log, actionLabel, entityLabel, formattedDate }: Props) {
  const [expanded, setExpanded] = useState(false)

  const actionColor =
    log.action === 'CREATE' ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400' :
    log.action === 'DELETE' ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400' :
    log.action === 'BLOCK' ? 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400' :
    'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400'

  const notes = typeof log.changes?.notes === 'string' ? log.changes.notes : null

  return (
    <>
      <tr className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
        <td className="px-6 py-4 whitespace-nowrap">
          <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold tracking-wider ${actionColor}`}>
            {actionLabel}
          </span>
        </td>
        <td className="px-6 py-4">
          <div className="text-sm font-medium text-slate-900 dark:text-white">{entityLabel}</div>
          {log.entityId && (
            <div className="text-[10px] text-slate-500 font-mono truncate max-w-[180px]">{log.entityId}</div>
          )}
          {notes && (
            <div className="text-[11px] text-slate-500 max-w-sm truncate mt-0.5">{notes}</div>
          )}
        </td>
        <td className="px-6 py-4 whitespace-nowrap">
          <div className="text-sm text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
            <User className="h-3.5 w-3.5 text-slate-400" />
            {log.userName ?? log.userEmail ?? log.userId ?? 'Sistema'}
          </div>
          {log.ipAddress && (
            <div className="text-[10px] text-slate-500">{log.ipAddress}</div>
          )}
        </td>
        <td className="px-6 py-4 whitespace-nowrap">
          <div className="text-xs text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5" />
            {formattedDate}
          </div>
        </td>
        <td className="px-6 py-4 whitespace-nowrap text-right">
          {log.changes && Object.keys(log.changes).length > 0 && (
            <button
              onClick={() => setExpanded(!expanded)}
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 inline-flex items-center gap-1 text-xs"
            >
              {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              {expanded ? 'Fechar' : 'Ver'}
            </button>
          )}
        </td>
      </tr>
      {expanded && log.changes && (
        <tr className="bg-slate-50 dark:bg-slate-800/30">
          <td colSpan={5} className="px-6 py-4">
            <pre className="text-[11px] text-slate-600 dark:text-slate-400 overflow-x-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 max-h-80">
              {JSON.stringify(log.changes, null, 2)}
            </pre>
          </td>
        </tr>
      )}
    </>
  )
}
