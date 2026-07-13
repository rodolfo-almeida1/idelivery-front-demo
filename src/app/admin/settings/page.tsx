import { Shield, Database, ExternalLink, ArrowRight } from 'lucide-react'
import { GlobalSettingsForm } from '@/components/admin/GlobalSettingsForm'
import { AdminBackupsSection } from '@/components/admin/AdminBackupsSection'
import { SuperAdminTotpCard } from '@/components/admin/SuperAdminTotpCard'
import Link from 'next/link'
import { getGlobalSettings, getSuperAdminTotpStatus } from '@/server/actions/admin'
import { execSync } from 'child_process'

function getBuildInfo() {
  try {
    const commit = execSync('git rev-parse --short HEAD 2>/dev/null', { stdio: ['pipe', 'pipe', 'pipe'] })
      .toString()
      .trim()
    const date = execSync('git log -1 --format=%ci 2>/dev/null', { stdio: ['pipe', 'pipe', 'pipe'] })
      .toString()
      .trim()
      .split(' ')[0]
    return { commit, date }
  } catch {
    return { commit: 'n/a', date: 'n/a' }
  }
}

export default async function AdminSettingsPage() {
  const settings = await getGlobalSettings()
  const totpStatus = await getSuperAdminTotpStatus()
  const initialTotpEnabled = Boolean(totpStatus.success && totpStatus.data?.totpEnabled)
  const initialSetupPending = Boolean(totpStatus.success && totpStatus.data?.setupPending)
  const initialCommission = settings.success && settings.data ? settings.data.commission : 5
  const initialWithdrawalFee = settings.success && settings.data ? settings.data.withdrawalFee : 0
  const initialAffiliateMin = settings.success && settings.data ? settings.data.affiliateMinPayoutBrl : 50
  const initialAffiliateFee = settings.success && settings.data ? settings.data.affiliatePayoutFeeBrl : 0
  const build = getBuildInfo()

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white">Configurações do Sistema</h1>
        <p className="text-slate-500 dark:text-slate-400 mt-1">Ajustes globais da plataforma iDelivery</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-6">
          <GlobalSettingsForm
            initialCommission={initialCommission}
            initialWithdrawalFee={initialWithdrawalFee}
            initialAffiliateMinPayoutBrl={initialAffiliateMin}
            initialAffiliatePayoutFeeBrl={initialAffiliateFee}
          />
        </div>

        <div className="space-y-6">
          {/* Segurança */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-6">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
              <Shield className="h-5 w-5 text-green-600" /> Segurança e Auditoria
            </h2>
            <div className="space-y-4">
              <SuperAdminTotpCard
                initialTotpEnabled={initialTotpEnabled}
                initialSetupPending={initialSetupPending}
              />
              <div className="space-y-2">
              <Link
                href="/admin/logs"
                className="w-full text-left px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors flex items-center justify-between group"
              >
                <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Logs de Auditoria</span>
                <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-blue-500" />
              </Link>
              <Link
                href="/admin/integrations"
                className="w-full text-left px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors flex items-center justify-between group"
              >
                <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  Integrações Globais
                </span>
                <ExternalLink className="h-4 w-4 text-slate-400 group-hover:text-blue-500" />
              </Link>
            </div>
            </div>
          </div>

          {/* Backups */}
          <AdminBackupsSection />

          {/* Build Info */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-6">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
              <Database className="h-5 w-5 text-amber-600" /> Informações do Build
            </h2>
            <div className="space-y-3">
              <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl">
                <p className="text-[10px] text-slate-500 uppercase font-bold mb-1">Commit Atual</p>
                <p className="text-sm font-mono font-bold text-slate-900 dark:text-white">{build.commit}</p>
              </div>
              <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl">
                <p className="text-[10px] text-slate-500 uppercase font-bold mb-1">Data do Commit</p>
                <p className="text-sm font-bold text-slate-900 dark:text-white">{build.date}</p>
              </div>
              <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl">
                <p className="text-[10px] text-slate-500 uppercase font-bold mb-1">Plataforma</p>
                <p className="text-sm font-bold text-slate-900 dark:text-white">iDelivery · Next.js 14</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
