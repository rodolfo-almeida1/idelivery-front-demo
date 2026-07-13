'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useSession } from 'next-auth/react'
import { FolderOpen, ImageIcon, Layers, Sparkles, Trash2 } from 'lucide-react'
import { StudioShell } from '@/components/studio/StudioShell'
import { useStudioWallet } from '@/components/studio/StudioWalletContext'
import { Button } from '@/components/ui/button'
import { toast } from '@/hooks/useToast'
import { formatStudioLongDate } from '@/lib/studio/datetime'
import { cn } from '@/lib/utils'

export type StudioProjectSummary = {
  id: string
  title: string
  createdAt: string
  updatedAt: string
  creativesCount: number
  lastCreative: { id: string; imageUrl: string | null; aspectRatio: string; createdAt: string } | null
}

export function StudioProjectsPageClient() {
  return (
    <StudioShell>
      <StudioProjectsInner />
    </StudioShell>
  )
}

function StudioProjectsInner() {
  const { data: session } = useSession()
  const { wallet, loading: walletLoading } = useStudioWallet()
  const [projects, setProjects] = useState<StudioProjectSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)

  const firstName =
    session?.user?.name?.trim().split(/\s+/)[0] ||
    session?.user?.email?.split('@')[0] ||
    'Lojista'
  const creditLabel =
    walletLoading && !wallet ? '…' : wallet != null ? String(wallet.disposable) : '—'

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/tenant/studio/projects')
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Erro ao carregar')
      setProjects(data.projects || [])
    } catch (e) {
      toast({ title: e instanceof Error ? e.message : 'Erro ao carregar projetos', variant: 'destructive' })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function handleNew() {
    setCreating(true)
    try {
      const res = await fetch('/api/tenant/studio/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Erro ao criar')
      window.location.href = `/studio/${data.project.id}`
    } catch (e) {
      toast({ title: e instanceof Error ? e.message : 'Erro', variant: 'destructive' })
    } finally {
      setCreating(false)
    }
  }

  async function handleDelete(id: string, ev: React.MouseEvent) {
    ev.preventDefault()
    ev.stopPropagation()
    if (!confirm('Excluir este projeto e todas as artes salvas nele?')) return
    try {
      const res = await fetch(`/api/tenant/studio/projects/${id}`, { method: 'DELETE' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro ao excluir')
      toast({ title: 'Projeto excluído.', variant: 'success' })
      setProjects((p) => p.filter((x) => x.id !== id))
    } catch (e) {
      toast({ title: e instanceof Error ? e.message : 'Erro', variant: 'destructive' })
    }
  }

  function formatStamp(iso: string) {
    const d = new Date(iso)
    return formatStudioLongDate(d)
  }

  return (
      <div className="flex-1 overflow-auto">
        <div
          className="border-b border-zinc-800/90 bg-black/40 px-4 py-6 sm:px-8"
          style={{
            backgroundImage:
              'radial-gradient(circle at 1px 1px, rgb(63 63 70 / 0.25) 1px, transparent 0)',
            backgroundSize: '20px 20px',
          }}
        >
          <div className="mx-auto max-w-5xl rounded-2xl border border-zinc-800/80 bg-zinc-950/70 px-4 py-4 sm:flex sm:items-center sm:justify-between sm:px-6">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-blue-500/40 bg-blue-500/10 text-sm font-bold text-blue-200">
                {(firstName.charAt(0) || '?').toUpperCase()}
              </div>
              <div>
                <p className="text-lg font-semibold text-white">Olá, {firstName}</p>
                <p className="mt-0.5 flex items-center gap-1.5 text-sm text-zinc-400">
                  <Sparkles className="h-3.5 w-3.5 text-blue-400" aria-hidden />
                  <span className="tabular-nums font-medium text-blue-300/90">{creditLabel}</span>
                  <span>créditos disponíveis</span>
                </p>
              </div>
            </div>
            <div className="mt-4 flex gap-2 sm:mt-0">
              <Link
                href="/perfil"
                className="inline-flex h-9 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-900/80 px-3 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
              >
                Identidade da loja
              </Link>
            </div>
          </div>

          <div className="mx-auto mt-8 max-w-5xl">
            <h2 className="text-center text-lg font-semibold text-white sm:text-xl">O que deseja fazer?</h2>
            <div className="mt-6 grid gap-5 sm:grid-cols-3">
              <div className="flex flex-col overflow-hidden rounded-2xl border border-zinc-800/90 bg-[#121214] shadow-lg">
                <div className="flex h-28 items-center justify-center bg-gradient-to-br from-zinc-900 to-zinc-950">
                  <Layers className="h-14 w-14 text-zinc-600" aria-hidden />
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-blue-400">Branding</span>
                  <h3 className="mt-2 text-sm font-semibold text-white">Perfis de marca</h3>
                  <p className="mt-2 flex-1 text-xs leading-relaxed text-zinc-500">
                    Presets de campanha e direção visual em cima da identidade já cadastrada — cada projeto pode
                    usar um perfil no editor.
                  </p>
                  <Link
                    href="/studio/brands"
                    className="mt-4 block w-full rounded-xl bg-gradient-to-r from-blue-700 to-blue-500 py-2.5 text-center text-sm font-semibold text-white hover:from-blue-600 hover:to-blue-400"
                  >
                    Gerenciar perfis
                  </Link>
                </div>
              </div>

              <div className="flex flex-col overflow-hidden rounded-2xl border border-zinc-800/90 bg-[#121214] shadow-lg">
                <div className="flex h-28 items-center justify-center bg-gradient-to-br from-blue-950/50 to-zinc-950">
                  <FolderOpen className="h-14 w-14 text-blue-500/50" aria-hidden />
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-blue-400">Criativos</span>
                  <h3 className="mt-2 text-sm font-semibold text-white">Projetos</h3>
                  <p className="mt-2 flex-1 text-xs leading-relaxed text-zinc-500">
                    Gere artes organizadas por projeto — stories, posts e peças para divulgação.
                  </p>
                  <a
                    href="#projetos"
                    className="mt-4 block w-full rounded-xl bg-gradient-to-r from-blue-700 to-blue-500 py-2.5 text-center text-sm font-semibold text-white hover:from-blue-600 hover:to-blue-400"
                  >
                    Ver projetos
                  </a>
                </div>
              </div>

              <div className="flex flex-col overflow-hidden rounded-2xl border border-zinc-800/90 bg-[#121214] shadow-lg">
                <div className="flex h-28 items-center justify-center bg-gradient-to-br from-emerald-950/40 to-zinc-950">
                  <ImageIcon className="h-14 w-14 text-emerald-500/45" aria-hidden />
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-blue-400">Fotos IA</span>
                  <h3 className="mt-2 text-sm font-semibold text-white">Studio AI</h3>
                  <p className="mt-2 flex-1 text-xs leading-relaxed text-zinc-500">
                    Crie imagens profissionais para cardápio e redes, com o mesmo fluxo inteligente de geração.
                  </p>
                  <Button
                    type="button"
                    onClick={handleNew}
                    disabled={creating}
                    className="mt-4 w-full rounded-xl border-0 bg-gradient-to-r from-blue-700 to-blue-500 py-2.5 text-sm font-semibold text-white hover:from-blue-600 hover:to-blue-400"
                  >
                    {creating ? 'Abrindo…' : 'Abrir Studio AI'}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <section id="projetos" className="scroll-mt-6 border-b border-zinc-800/90 bg-black/35 px-4 py-6 sm:px-8">
          <div className="mx-auto flex max-w-6xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-xl font-bold tracking-tight text-white sm:text-2xl">Seus projetos</h2>
              <p className="mt-1 text-sm text-zinc-500">Organize e retome artes por projeto</p>
            </div>
            <Button
              type="button"
              onClick={handleNew}
              disabled={creating}
              className="rounded-xl border border-blue-500/50 bg-blue-600/90 text-white hover:bg-blue-500 shadow-[0_0_20px_-4px_rgba(37,99,235,0.45)]"
            >
              {creating ? 'Criando…' : '+ Novo projeto'}
            </Button>
          </div>
        </section>

        <div className="flex-1 px-4 py-8 sm:px-8">
        {loading ? (
          <div className="flex justify-center py-24">
            <div className="h-10 w-10 animate-spin rounded-full border-2 border-zinc-700 border-t-blue-500" />
          </div>
        ) : projects.length === 0 ? (
          <div className="mx-auto flex max-w-lg flex-col items-center rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/30 px-6 py-14 text-center">
            <p className="text-lg font-medium text-zinc-300">Nenhum projeto ainda</p>
            <p className="mt-2 text-sm text-zinc-500">
              Crie stories, posts e artes para suas vendas usando a mesma pegada visual do seu cardápio.
            </p>
            <Button
              type="button"
              variant="outline"
              className="mt-6 border-blue-500/40 text-blue-400 hover:bg-blue-500/10"
              onClick={handleNew}
            >
              Criar primeiro projeto
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {projects.map((p) => (
              <Link
                key={p.id}
                href={`/studio/${p.id}`}
                className="group relative flex flex-col overflow-hidden rounded-2xl border border-zinc-800/95 bg-[#121214] shadow-sm transition-colors hover:border-blue-600/35 hover:bg-zinc-900/40"
              >
                <button
                  type="button"
                  aria-label="Excluir projeto"
                  onClick={(e) => handleDelete(p.id, e)}
                  className="absolute right-3 top-3 z-10 rounded-lg bg-black/60 p-1.5 text-zinc-400 opacity-0 transition-opacity hover:bg-red-950/70 hover:text-red-200 group-hover:opacity-100"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
                <div className="relative aspect-[16/11] bg-zinc-950">
                  {p.lastCreative?.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.lastCreative.imageUrl} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <div
                      className={cn(
                        'flex h-full w-full items-center justify-center bg-gradient-to-br from-zinc-900 via-zinc-950 to-blue-950/30',
                        'text-4xl font-black text-white/10'
                      )}
                    >
                      iD
                    </div>
                  )}
                </div>
                <div className="border-t border-zinc-800/80 p-4">
                  <p className="font-mono text-[11px] text-zinc-500">
                    {new Date(p.updatedAt).toLocaleString('pt-BR', {
                      timeZone: 'America/Sao_Paulo',
                      day: '2-digit',
                      month: '2-digit',
                      year: '2-digit',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>
                  <p className="mt-1 truncate text-sm font-medium text-zinc-200">{p.title}</p>
                  <p className="mt-1 text-xs text-zinc-500">
                    {p.creativesCount} {p.creativesCount === 1 ? 'arte' : 'artes'} · {formatStamp(p.updatedAt)}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}
        </div>
      </div>
  )
}
