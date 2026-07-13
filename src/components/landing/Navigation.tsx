'use client'

import { Logo } from '@/components/shared/Logo'
import Link from 'next/link'
import { useState, useEffect } from 'react'
import { Menu, X } from 'lucide-react'
import { goToLandingSection } from '@/components/landing/landing-scroll'

export function Navigation() {
  const [isScrolled, setIsScrolled] = useState(false)
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 12)
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  const handleNav = (id: string) => {
    goToLandingSection(id)
    setIsMobileMenuOpen(false)
  }

  const menuItems = [
    { label: 'Início', id: 'inicio' as const },
    { label: 'Plataforma', id: 'plataforma' as const },
    { label: 'Studio AI', id: 'studio' as const },
    { label: 'Cadastro', id: 'cadastro' as const },
    { label: 'Planos', id: 'planos' as const },
  ]

  return (
    <nav
      className={`pointer-events-auto fixed top-0 left-0 right-0 z-[100] border-b transition-all duration-300 ${
        isScrolled
          ? 'border-white/[0.08] bg-[#05080f]/90 shadow-[0_12px_40px_-12px_rgba(0,0,0,0.55)] backdrop-blur-xl'
          : 'border-white/[0.04] bg-[#05080f]/70 backdrop-blur-md'
      }`}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 sm:h-[4.25rem]">
        <Link
          href="/"
          className="flex items-center"
          onClick={(e) => {
            e.preventDefault()
            goToLandingSection('inicio')
          }}
        >
          <Logo size="lg" showText onDarkBackground />
        </Link>

        <div className="hidden items-center md:flex">
          <div className="flex items-center gap-0.5 rounded-full border border-white/[0.08] bg-black/30 px-1 py-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] backdrop-blur-md">
            {menuItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className="rounded-full px-3.5 py-2 text-sm font-medium text-zinc-300 transition-colors hover:bg-white/[0.06] hover:text-white"
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="hidden items-center gap-3 md:flex">
          <Link
            href="https://painel.idelivery.app/login"
            className="text-sm font-medium text-zinc-400 transition-colors hover:text-white"
          >
            Entrar
          </Link>
          <button
            type="button"
            onClick={() => handleNav('cadastro')}
            className="rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-sky-900/25 transition-transform hover:from-sky-400 hover:to-blue-500 active:scale-[0.98]"
          >
            Teste grátis
          </button>
        </div>

        <button
          type="button"
          className="rounded-lg p-2 text-zinc-300 md:hidden"
          aria-label="Menu"
          aria-expanded={isMobileMenuOpen}
          onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
        >
          {isMobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>

      {isMobileMenuOpen ? (
        <div className="border-t border-zinc-800/90 bg-[#05080f]/95 backdrop-blur-xl md:hidden">
          <div className="space-y-1 px-5 py-4">
            {menuItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className="flex w-full items-center rounded-xl border border-transparent py-3 pl-3 text-left text-sm font-medium text-zinc-200 transition hover:border-white/[0.06] hover:bg-white/[0.04]"
              >
                {item.label}
              </button>
            ))}
            <Link
              href="https://painel.idelivery.app/login"
              className="block rounded-xl py-3 pl-3 text-sm font-medium text-zinc-400 hover:text-white"
              onClick={() => setIsMobileMenuOpen(false)}
            >
              Entrar no painel
            </Link>
            <button
              type="button"
              onClick={() => handleNav('cadastro')}
              className="mt-2 w-full rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 py-3 text-center text-sm font-semibold text-white"
            >
              Teste grátis
            </button>
          </div>
        </div>
      ) : null}
    </nav>
  )
}
