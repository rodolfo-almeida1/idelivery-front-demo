'use client'

import { useEffect, useMemo, useState } from 'react'
import { Copy, Gift, Loader2, Share2, ShieldCheck, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'

type ReferralReward = {
  id: string
  status: 'PENDING' | 'APPROVED' | 'CANCELLED' | 'REVERSED'
  rewardDays: number
  eligibleAt: string | null
  qualifiedAt: string | null
  creditedAt: string | null
  reversedAt: string | null
  notes: string | null
  referredTenant: {
    name: string
    slug: string
    subscriptionPlan: string
    status: string
    createdAt: string
  }
}

type ReferralData = {
  code: string
  referralLink: string
  rules: {
    rewardDays: number
    qualificationDelayDays: number
    maxAccumulatedDays: number
  }
  counts: {
    pending: number
    approved: number
    cancelled: number
    reversed: number
    creditedDays: number
  }
  rewards: ReferralReward[]
}

function statusLabel(status: ReferralReward['status']) {
  if (status === 'APPROVED') return 'Bônus liberado'
  if (status === 'PENDING') return 'Aguardando validação'
  if (status === 'REVERSED') return 'Revertido'
  return 'Cancelado'
}

function statusClass(status: ReferralReward['status']) {
  if (status === 'APPROVED') return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
  if (status === 'PENDING') return 'border-amber-500/30 bg-amber-500/10 text-amber-300'
  if (status === 'REVERSED') return 'border-orange-500/30 bg-orange-500/10 text-orange-300'
  return 'border-slate-600 bg-slate-800 text-slate-300'
}

function formatDate(value: string | null) {
  if (!value) return '-'
  return new Date(value).toLocaleDateString('pt-BR')
}

export default function TenantReferralsPage() {
  const [data, setData] = useState<ReferralData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    async function load() {
      setLoading(true)
      setError('')
      try {
        const res = await fetch('/api/tenant/referrals', { cache: 'no-store' })
        const json = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(json.error || 'Não foi possível carregar indicações.')
        setData(json)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Não foi possível carregar indicações.')
      } finally {
        setLoading(false)
      }
    }
    void load()
  }, [])

  const whatsappText = useMemo(() => {
    if (!data?.referralLink) return ''
    return encodeURIComponent(
      `Conhece o iDelivery? Estou usando na minha loja. Se você assinar por este link, eu ganho 30 dias de plano: ${data.referralLink}`
    )
  }, [data?.referralLink])

  async function copyLink() {
    if (!data?.referralLink) return
    await navigator.clipboard.writeText(data.referralLink)
    toast.success('Link de indicação copiado.')
  }

  return (
    <div className="w-full space-y-6">
      <div className="mobile-title-padding">
        <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-gray-900 dark:text-white">
          Indique e Ganhe
        </h1>
        <p className="mt-1 text-xs sm:text-sm text-gray-600 dark:text-gray-400">
          Indique outra loja para usar o iDelivery. Quando ela assinar qualquer plano e passar pela validação, você ganha 30 dias.
        </p>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-700 bg-slate-900 p-6 text-slate-300">
          <Loader2 className="mr-2 inline h-4 w-4 animate-spin" />
          Carregando seu link...
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
          {error}
        </div>
      ) : data ? (
        <>
          <section className="relative overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-xl sm:p-6">
            <div className="pointer-events-none absolute -right-20 -top-24 h-60 w-60 rounded-full bg-blue-500/20 blur-3xl" />
            <div className="relative grid gap-5 lg:grid-cols-[1.3fr_0.7fr]">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-xs font-bold uppercase tracking-wide text-blue-200">
                  <Gift className="h-3.5 w-3.5" />
                  30 dias por indicação aprovada
                </div>
                <h2 className="mt-4 text-2xl font-black text-white">Seu link de indicação</h2>
                <p className="mt-2 text-sm text-slate-300">
                  Compartilhe com outro lojista. O bônus só é liberado depois do primeiro pagamento aprovado e uma janela de 7 dias sem estorno.
                </p>
                <div className="mt-4 rounded-xl border border-slate-700 bg-slate-950/60 p-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Código</p>
                  <p className="mt-1 font-mono text-lg font-bold text-white">{data.code}</p>
                  <p className="mt-3 break-all text-sm text-blue-200">{data.referralLink}</p>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button onClick={copyLink}>
                    <Copy className="mr-2 h-4 w-4" />
                    Copiar link
                  </Button>
                  <a
                    href={`https://wa.me/?text=${whatsappText}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center rounded-md border border-emerald-500/40 px-4 py-2 text-sm font-semibold text-emerald-200 hover:bg-emerald-500/10"
                  >
                    <Share2 className="mr-2 h-4 w-4" />
                    Compartilhar no WhatsApp
                  </a>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1">
                <div className="rounded-xl border border-slate-700 bg-slate-800/80 p-4">
                  <p className="text-xs uppercase tracking-wide text-slate-400">Pendentes</p>
                  <p className="mt-1 text-2xl font-black text-amber-300">{data.counts.pending}</p>
                </div>
                <div className="rounded-xl border border-slate-700 bg-slate-800/80 p-4">
                  <p className="text-xs uppercase tracking-wide text-slate-400">Aprovadas</p>
                  <p className="mt-1 text-2xl font-black text-emerald-300">{data.counts.approved}</p>
                </div>
                <div className="rounded-xl border border-slate-700 bg-slate-800/80 p-4">
                  <p className="text-xs uppercase tracking-wide text-slate-400">Dias ganhos</p>
                  <p className="mt-1 text-2xl font-black text-blue-300">{data.counts.creditedDays}</p>
                </div>
              </div>
            </div>
          </section>

          <section className="grid gap-4 lg:grid-cols-3">
            <div className="rounded-2xl border border-slate-700 bg-slate-900 p-5">
              <ShieldCheck className="h-5 w-5 text-emerald-300" />
              <h3 className="mt-3 font-bold text-white">Regras antiabuso</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                Mesmo telefone, e-mail, documento ou loja relacionada bloqueia o bônus. Estorno ou cancelamento também reverte.
              </p>
            </div>
            <div className="rounded-2xl border border-slate-700 bg-slate-900 p-5">
              <Users className="h-5 w-5 text-blue-300" />
              <h3 className="mt-3 font-bold text-white">Quando libera?</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                Após o indicado pagar qualquer plano e completar {data.rules.qualificationDelayDays} dias de validação.
              </p>
            </div>
            <div className="rounded-2xl border border-slate-700 bg-slate-900 p-5">
              <Gift className="h-5 w-5 text-amber-300" />
              <h3 className="mt-3 font-bold text-white">Limite</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                O sistema limita acúmulo em até {data.rules.maxAccumulatedDays} dias futuros para manter a campanha saudável.
              </p>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-xl sm:p-6">
            <h2 className="text-lg font-bold text-white">Minhas indicações</h2>
            <div className="mt-4 overflow-hidden rounded-xl border border-slate-700">
              {data.rewards.length === 0 ? (
                <div className="p-5 text-sm text-slate-300">
                  Você ainda não tem indicações registradas. Compartilhe seu link para começar.
                </div>
              ) : (
                <div className="divide-y divide-slate-800">
                  {data.rewards.map((reward) => (
                    <div key={reward.id} className="grid gap-3 p-4 sm:grid-cols-[1fr_auto]">
                      <div>
                        <p className="font-semibold text-white">{reward.referredTenant.name}</p>
                        <p className="mt-1 text-xs text-slate-400">
                          Cadastro em {formatDate(reward.referredTenant.createdAt)} • Plano {reward.referredTenant.subscriptionPlan}
                        </p>
                        {reward.notes ? <p className="mt-2 text-xs text-slate-400">{reward.notes}</p> : null}
                      </div>
                      <div className="text-left sm:text-right">
                        <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-bold ${statusClass(reward.status)}`}>
                          {statusLabel(reward.status)}
                        </span>
                        <p className="mt-2 text-xs text-slate-400">
                          {reward.status === 'APPROVED'
                            ? `Creditado em ${formatDate(reward.creditedAt)}`
                            : reward.eligibleAt
                              ? `Elegível em ${formatDate(reward.eligibleAt)}`
                              : 'Aguardando assinatura'}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </>
      ) : null}
    </div>
  )
}
