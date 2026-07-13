import { prisma } from '@/lib/prisma/client'
import { AnnouncementManager } from '@/components/admin/AnnouncementManager'
import { Megaphone, Users, Eye } from 'lucide-react'

export default async function AdminAnnouncementsPage() {
  const [announcements, totalTenants, activeTenants, readStats] = await Promise.all([
    prisma.globalAnnouncement.findMany({ orderBy: { createdAt: 'desc' } }),
    prisma.tenant.count(),
    prisma.tenant.count({ where: { status: 'ACTIVE' } }),
    prisma.globalAnnouncement.aggregate({
      _count: { _all: true },
    }),
  ])

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white">Avisos Globais</h1>
        <p className="text-slate-500 dark:text-slate-400 mt-1">Envie comunicados para todos os lojistas ou por segmentos (plano, status e atividade)</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-5 flex items-center gap-4">
          <div className="p-2.5 bg-blue-50 dark:bg-blue-900/20 rounded-xl">
            <Users className="h-5 w-5 text-blue-500" />
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase text-slate-500">Alcance máximo</p>
            <p className="text-xl font-bold text-slate-900 dark:text-white">{totalTenants} lojistas</p>
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-5 flex items-center gap-4">
          <div className="p-2.5 bg-green-50 dark:bg-green-900/20 rounded-xl">
            <Users className="h-5 w-5 text-green-500" />
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase text-slate-500">Lojistas ativos</p>
            <p className="text-xl font-bold text-slate-900 dark:text-white">{activeTenants}</p>
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-5 flex items-center gap-4">
          <div className="p-2.5 bg-purple-50 dark:bg-purple-900/20 rounded-xl">
            <Megaphone className="h-5 w-5 text-purple-500" />
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase text-slate-500">Avisos publicados</p>
            <p className="text-xl font-bold text-slate-900 dark:text-white">{readStats._count._all}</p>
          </div>
        </div>
      </div>

      <AnnouncementManager initialAnnouncements={announcements} totalTenants={totalTenants} activeTenants={activeTenants} />
    </div>
  )
}
