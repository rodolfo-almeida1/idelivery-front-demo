'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  FolderOpen,
  Home,
  ImageIcon,
  Layers,
  GraduationCap,
  HelpCircle,
  Palette,
  Plus,
  Sparkles,
  Zap,
} from 'lucide-react'
import { StudioCreditsPurchaseModal } from '@/components/studio/StudioCreditsPurchaseModal'
import { StudioCreditsReturnHandler } from '@/components/studio/StudioCreditsReturnHandler'
import { useStudioImmersiveLayout } from '@/components/studio/StudioImmersiveChrome'
import { StudioWalletProvider, useStudioWallet } from '@/components/studio/StudioWalletContext'
import { cn } from '@/lib/utils'

// ─── Tooltip wrapper ────────────────────────────────────────────────────────
function NavTooltip({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="group/tip relative flex flex-col items-center">
      {children}
      <span
        aria-hidden
        className={cn(
          'pointer-events-none absolute -bottom-7 left-1/2 z-50 -translate-x-1/2 whitespace-nowrap',
          'rounded-md border border-zinc-700/70 bg-zinc-900 px-2 py-0.5',
          'text-[10px] font-medium leading-none text-zinc-300 shadow-lg',
          'opacity-0 transition-opacity duration-150 group-hover/tip:opacity-100',
        )}
      >
        {label}
      </span>
    </div>
  )
}

// ─── Top nav bar ─────────────────────────────────────────────────────────────
export function StudioTopBar() {
  const pathname = usePathname()
  const router = useRouter()
  const { wallet, loading, reload } = useStudioWallet()
  const [creditsShopOpen, setCreditsShopOpen] = useState(false)
  const [hash, setHash] = useState('')
  const isStudioRoot = pathname === '/studio'
  const isBrandsRoute = pathname === '/studio/brands'

  useEffect(() => {
    const sync = () => setHash(typeof window !== 'undefined' ? window.location.hash : '')
    sync()
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])

  const hubActive = isStudioRoot && hash !== '#projetos'
  const projectsActive = isStudioRoot && hash === '#projetos'

  const creditLabel =
    loading && !wallet ? '…' : wallet != null ? String(wallet.disposable) : '—'
  const railTitle =
    wallet != null
      ? `${wallet.disposable} gerações disponíveis`
      : 'Carregando carteira Studio AI…'

  async function handleNewProject() {
    try {
      const res = await fetch('/api/tenant/studio/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Falha')
      const id = data.project?.id as string | undefined
      if (id) router.push(`/studio/${id}`)
    } catch {
      // silent
    }
  }

  const navBtn = (active: boolean) =>
    cn(
      'relative flex h-9 w-9 items-center justify-center rounded-xl transition-colors outline-none',
      'focus-visible:ring-2 focus-visible:ring-blue-500/60',
      active
        ? 'bg-blue-500/20 text-blue-400'
        : 'text-zinc-500 hover:bg-white/5 hover:text-zinc-200',
    )

  return (
    <>
      <StudioCreditsPurchaseModal
        open={creditsShopOpen}
        onClose={() => setCreditsShopOpen(false)}
        onCheckoutStarted={() => void reload()}
      />

      <header className="flex h-12 shrink-0 items-center border-b border-zinc-800/90 bg-black/60 px-3 backdrop-blur-sm">
        {/* ── Logotipo ── */}
        <Link
          href="/studio"
          className="flex shrink-0 items-center gap-2 select-none"
          aria-label="Studio AI — início"
        >
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-600/20 ring-1 ring-blue-500/40">
            <Sparkles className="h-3.5 w-3.5 text-blue-400" aria-hidden />
          </div>
          <span className="hidden text-sm font-semibold tracking-tight text-zinc-100 sm:block">
            Studio
            <span className="ml-1 text-[10px] font-normal tracking-normal text-zinc-500">
              by iDelivery
            </span>
          </span>
        </Link>

        {/* ── Nav central ── */}
        <nav
          aria-label="Navegação do Studio AI"
          className="absolute left-1/2 flex -translate-x-1/2 items-center gap-1"
        >
          <NavTooltip label="Início">
            <Link href="/studio" className={navBtn(hubActive)} aria-label="Início">
              <Home className="h-4.5 w-4.5 h-[18px] w-[18px]" />
            </Link>
          </NavTooltip>

          <NavTooltip label="Novo projeto">
            <button
              type="button"
              onClick={handleNewProject}
              className={cn(navBtn(false), 'hover:bg-blue-500/15 hover:text-blue-400')}
              aria-label="Novo projeto"
            >
              <Plus className="h-[18px] w-[18px]" />
            </button>
          </NavTooltip>

          <NavTooltip label="Projetos">
            <Link href="/studio#projetos" className={navBtn(projectsActive)} aria-label="Projetos">
              <FolderOpen className="h-[18px] w-[18px]" />
            </Link>
          </NavTooltip>

          <NavTooltip label="Perfis de marca">
            <Link href="/studio/brands" className={navBtn(isBrandsRoute)} aria-label="Perfis de marca">
              <Palette className="h-[18px] w-[18px]" />
            </Link>
          </NavTooltip>

          <NavTooltip label="Templates (em breve)">
            <button
              type="button"
              disabled
              className={cn(navBtn(false), 'cursor-not-allowed opacity-35')}
              aria-label="Templates — em breve"
            >
              <Layers className="h-[18px] w-[18px]" />
            </button>
          </NavTooltip>

          <NavTooltip label="Imagens / referências (em breve)">
            <button
              type="button"
              disabled
              className={cn(navBtn(false), 'cursor-not-allowed opacity-35')}
              aria-label="Imagens — em breve"
            >
              <ImageIcon className="h-[18px] w-[18px]" />
            </button>
          </NavTooltip>
        </nav>

        {/* ── Créditos + ações ── */}
        <div className="ml-auto flex items-center gap-2">
          <NavTooltip label="Ajuda (em breve)">
            <button
              type="button"
              disabled
              className={cn(navBtn(false), 'cursor-not-allowed opacity-35')}
              aria-label="Ajuda — em breve"
            >
              <GraduationCap className="h-[18px] w-[18px]" />
            </button>
          </NavTooltip>

          <NavTooltip label="Suporte (em breve)">
            <button
              type="button"
              disabled
              className={cn(navBtn(false), 'cursor-not-allowed opacity-35')}
              aria-label="Suporte — em breve"
            >
              <HelpCircle className="h-[18px] w-[18px]" />
            </button>
          </NavTooltip>

          {/* Créditos pill */}
          <NavTooltip label="Comprar créditos">
            <button
              type="button"
              onClick={() => setCreditsShopOpen(true)}
              title={railTitle}
              aria-label="Créditos disponíveis — clique para comprar"
              className={cn(
                'flex h-8 items-center gap-1.5 rounded-xl border border-blue-500/30 bg-blue-600/10',
                'px-2.5 text-xs font-semibold text-blue-300 transition-colors',
                'hover:border-blue-400/60 hover:bg-blue-500/20',
              )}
            >
              <Zap className="h-3.5 w-3.5 shrink-0 text-blue-400" aria-hidden />
              <span className="tabular-nums">{creditLabel}</span>
              <span className="hidden text-[10px] font-normal text-blue-400/70 sm:inline">créditos</span>
            </button>
          </NavTooltip>
        </div>
      </header>
    </>
  )
}

// ─── Shell wrapper ────────────────────────────────────────────────────────────
function StudioShellInner({ children }: { children: React.ReactNode }) {
  const immersive = useStudioImmersiveLayout()
  return (
    <div
      className={cn(
        immersive ? 'h-full min-h-0 w-full pb-0' : '-mx-4 sm:-mx-6 px-1 sm:px-0 pb-6',
      )}
    >
      <StudioWalletProvider>
        <StudioCreditsReturnHandler />
        <div
          className={cn(
            'flex flex-col overflow-hidden bg-[#09090b]',
            immersive
              ? 'h-full min-h-0 rounded-none border-0 shadow-none'
              : 'min-h-[calc(100vh-7rem)] rounded-2xl border border-zinc-800/95 shadow-[0_0_0_1px_rgba(37,99,235,0.14)]',
          )}
        >
          <StudioTopBar />
          <div className="flex min-w-0 flex-1 flex-col overflow-hidden">{children}</div>
        </div>
      </StudioWalletProvider>
    </div>
  )
}

export function StudioShell({ children }: { children: React.ReactNode }) {
  return <StudioShellInner>{children}</StudioShellInner>
}
