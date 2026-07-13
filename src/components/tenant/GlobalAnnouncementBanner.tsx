'use client'

import { useState } from 'react'
import { Info, AlertTriangle, CheckCircle2, AlertCircle, X } from 'lucide-react'

export function GlobalAnnouncementBanner({ announcements }: { announcements: any[] }) {
  const [closedIds, setClosedIds] = useState<string[]>([])

  const visibleAnnouncements = announcements.filter(ann => !closedIds.includes(ann.id))

  if (visibleAnnouncements.length === 0) return null

  return (
    <div className="space-y-2 mb-6">
      {visibleAnnouncements.map((ann) => (
        <div 
          key={ann.id}
          className={`relative p-4 rounded-xl border flex items-start gap-3 shadow-sm animate-in fade-in slide-in-from-top-2 duration-500 ${
            ann.type === 'DANGER' ? 'bg-red-50 border-red-100 text-red-800 dark:bg-red-900/20 dark:border-red-800 dark:text-red-300' :
            ann.type === 'WARNING' ? 'bg-amber-50 border-amber-100 text-amber-800 dark:bg-amber-900/20 dark:border-amber-800 dark:text-amber-300' :
            ann.type === 'SUCCESS' ? 'bg-green-50 border-green-100 text-green-800 dark:bg-green-900/20 dark:border-green-800 dark:text-green-300' :
            'bg-blue-50 border-blue-100 text-blue-800 dark:bg-blue-900/20 dark:border-blue-800 dark:text-blue-300'
          }`}
        >
          <div className="flex-shrink-0 mt-0.5">
            {ann.type === 'DANGER' ? <AlertCircle size={18} /> :
             ann.type === 'WARNING' ? <AlertTriangle size={18} /> :
             ann.type === 'SUCCESS' ? <CheckCircle2 size={18} /> :
             <Info size={18} />}
          </div>
          <div className="flex-1 pr-8">
            <h4 className="font-bold text-sm">{ann.title}</h4>
            <p className="text-xs mt-1 leading-relaxed opacity-90">{ann.message}</p>
          </div>
          <button 
            onClick={() => setClosedIds([...closedIds, ann.id])}
            className="absolute top-3 right-3 p-1 hover:bg-black/5 dark:hover:bg-white/5 rounded-lg transition-colors"
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  )
}
