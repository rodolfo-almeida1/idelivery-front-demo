'use client'

import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { usePathname, useRouter } from 'next/navigation'
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Link2,
  Loader2,
  Sparkles,
  X,
  Zap,
} from 'lucide-react'
import { toast } from 'sonner'

type ModalStep = 'how' | 'url' | 'importing'

const URL_PLACEHOLDER =
  'https://www.ifood.com.br/delivery/cidade/restaurante/... ou link do seu cardápio atual'

function isValidMenuUrl(value: string): boolean {
  const v = value.trim()
  if (!v) return false
  try {
    const u = new URL(v)
    return u.protocol === 'http:' || u.protocol === 'https:'
  } catch {
    return false
  }
}

type Props = {
  enabled?: boolean
}

export function MenuCopyOnboardingPrompt({ enabled = true }: Props) {
  const pathname = usePathname() || ''
  const router = useRouter()
  const [visible, setVisible] = useState(false)
  const [cardOpen, setCardOpen] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [modalStep, setModalStep] = useState<ModalStep>('how')
  const [sourceUrl, setSourceUrl] = useState('')
  const [urlError, setUrlError] = useState('')
  const [importing, setImporting] = useState(false)
  const [dismissing, setDismissing] = useState(false)

  const checkStatus = useCallback(async () => {
    if (!enabled) return
    if (pathname.startsWith('/onboarding') || pathname.startsWith('/studio')) return
    try {
      const res = await fetch('/api/tenant/menu-copy-prompt/status', { cache: 'no-store' })
      const data = await res.json().catch(() => ({}))
      if (data.show) {
        setVisible(true)
        setCardOpen(true)
      }
    } catch {
      /* ignore */
    }
  }, [enabled, pathname])

  useEffect(() => {
    const timer = setTimeout(() => {
      void checkStatus()
    }, 1200)
    return () => clearTimeout(timer)
  }, [checkStatus])

  const dismiss = useCallback(async () => {
    if (dismissing) return
    setDismissing(true)
    try {
      await fetch('/api/tenant/menu-copy-prompt/dismiss', { method: 'POST' })
    } catch {
      /* mantém oculto nesta sessão */
    } finally {
      setDismissing(false)
      setCardOpen(false)
      setModalOpen(false)
      setVisible(false)
      router.refresh()
    }
  }, [dismissing, router])

  const openModal = () => {
    setModalStep('how')
    setSourceUrl('')
    setUrlError('')
    setModalOpen(true)
  }

  const handleConfirmImport = async () => {
    const url = sourceUrl.trim()
    if (!isValidMenuUrl(url)) {
      setUrlError('Informe um link válido (http ou https).')
      return
    }
    setUrlError('')
    setImporting(true)
    setModalStep('importing')
    try {
      const response = await fetch('/api/menu-import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          method: 'AI_SCRAPING',
          sourceUrl: url,
          overwriteExisting: false,
        }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(data?.error || 'Não foi possível copiar o cardápio agora.')
      }
      await fetch('/api/tenant/menu-copy-prompt/dismiss', { method: 'POST' })
      setVisible(false)
      setModalOpen(false)
      setCardOpen(false)
      const imported = data?.imported
      toast.success(
        imported
          ? `Cardápio importado: ${imported.categoriesCount ?? 0} categorias, ${imported.productsCount ?? 0} produtos.`
          : data?.message || 'Cardápio copiado com sucesso!'
      )
      router.push('/menu/produtos')
      router.refresh()
    } catch (err) {
      setModalStep('url')
      toast.error(err instanceof Error ? err.message : 'Erro ao copiar cardápio.')
    } finally {
      setImporting(false)
    }
  }

  if (!enabled || !visible) return null

  const card = cardOpen && !modalOpen ? (
    <div className="fixed bottom-6 right-4 z-[65] w-[min(100vw-2rem,22rem)] animate-in fade-in slide-in-from-bottom-4 duration-300 sm:right-6">
      <div className="overflow-hidden rounded-2xl border border-sky-500/40 bg-gradient-to-br from-sky-600 to-blue-700 shadow-2xl shadow-sky-900/40">
        <div className="flex items-start justify-between gap-2 px-4 pt-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-white/90">
            <Link2 className="h-4 w-4" />
            Importar cardápio
          </div>
          <button
            type="button"
            onClick={() => void dismiss()}
            disabled={dismissing}
            className="rounded-lg p-1 text-white/80 transition hover:bg-white/10 hover:text-white"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="px-4 pb-4 pt-2">
          <h3 className="text-lg font-bold text-white">Copie seu cardápio em minutos</h3>
          <p className="mt-1 text-sm leading-relaxed text-sky-100/90">
            Cole o link do iFood, Anota Aí, InstaDelivery, ceriOn ou qualquer cardápio online — nós
            extraímos produtos, categorias e complementos automaticamente.
          </p>
          <button
            type="button"
            onClick={openModal}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#0a1628] px-4 py-3 text-sm font-bold text-sky-300 transition hover:bg-[#0d1d33]"
          >
            COPIAR AGORA
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  ) : null

  const modal =
    modalOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
          >
            <div className="relative w-full max-w-lg rounded-2xl border border-zinc-700 bg-zinc-900 shadow-2xl">
              <button
                type="button"
                onClick={() => {
                  if (importing) return
                  setModalOpen(false)
                }}
                className="absolute right-4 top-4 rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
                aria-label="Fechar"
              >
                <X className="h-5 w-5" />
              </button>

              {modalStep === 'how' ? (
                <div className="p-6 sm:p-8">
                  <h2 className="text-center text-xl font-bold text-white">Como funciona?</h2>
                  <ul className="mt-8 space-y-6">
                    <li className="flex gap-4">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/20 text-sky-400">
                        <ClipboardList className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="font-semibold text-white">1. Cole a URL do seu cardápio</p>
                        <p className="mt-1 text-sm text-zinc-400">
                          Abra sua loja no iFood, Anota ou outro sistema e copie o link do navegador.
                        </p>
                      </div>
                    </li>
                    <li className="flex gap-4">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/20 text-sky-400">
                        <Zap className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="font-semibold text-white">2. Nós fazemos o resto</p>
                        <p className="mt-1 text-sm text-zinc-400">
                          Extraímos automaticamente produtos, categorias, preços e complementos.
                        </p>
                      </div>
                    </li>
                    <li className="flex gap-4">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/20 text-sky-400">
                        <CheckCircle2 className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="font-semibold text-white">3. Cardápio pronto!</p>
                        <p className="mt-1 text-sm text-zinc-400">
                          Seu cardápio completo estará disponível em poucos minutos para revisar.
                        </p>
                      </div>
                    </li>
                  </ul>
                  <div className="mt-8 flex items-center justify-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-zinc-600" />
                    <span className="h-2 w-6 rounded-full bg-sky-500" />
                    <span className="h-2 w-2 rounded-full bg-zinc-600" />
                  </div>
                  <div className="mt-6 flex gap-3">
                    <button
                      type="button"
                      onClick={() => setModalOpen(false)}
                      className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-zinc-600 px-4 py-3 text-sm font-semibold text-zinc-300 hover:bg-zinc-800"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      Voltar
                    </button>
                    <button
                      type="button"
                      onClick={() => setModalStep('url')}
                      className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-4 py-3 text-sm font-bold text-white hover:from-sky-400 hover:to-blue-500"
                    >
                      COPIAR AGORA
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ) : null}

              {modalStep === 'url' ? (
                <div className="p-6 sm:p-8">
                  <div className="flex items-center gap-2 text-sky-400">
                    <Sparkles className="h-5 w-5" />
                    <h2 className="text-xl font-bold text-white">Copiar cardápio</h2>
                  </div>
                  <p className="mt-2 text-sm text-zinc-400">
                    iFood, Anota Aí, InstaDelivery, ceriOn ou qualquer link público do seu cardápio.
                  </p>
                  <div className="mt-6">
                    <label className="mb-1.5 block text-sm font-medium text-zinc-300">
                      URL do cardápio
                    </label>
                    <input
                      type="url"
                      value={sourceUrl}
                      onChange={(e) => {
                        setSourceUrl(e.target.value)
                        setUrlError('')
                      }}
                      placeholder={URL_PLACEHOLDER}
                      className={`w-full rounded-xl border bg-zinc-950 px-4 py-3 text-sm text-white outline-none focus:ring-2 focus:ring-sky-500/30 ${
                        urlError ? 'border-red-500' : 'border-zinc-700 focus:border-sky-500'
                      }`}
                    />
                    {urlError ? <p className="mt-2 text-xs text-red-400">{urlError}</p> : null}
                  </div>
                  <div className="mt-8 flex items-center justify-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-zinc-600" />
                    <span className="h-2 w-2 rounded-full bg-zinc-600" />
                    <span className="h-2 w-6 rounded-full bg-sky-500" />
                  </div>
                  <div className="mt-6 flex gap-3">
                    <button
                      type="button"
                      onClick={() => setModalStep('how')}
                      className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-zinc-600 px-4 py-3 text-sm font-semibold text-zinc-300 hover:bg-zinc-800"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      Voltar
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleConfirmImport()}
                      disabled={importing}
                      className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-4 py-3 text-sm font-bold text-white hover:from-sky-400 hover:to-blue-500 disabled:opacity-60"
                    >
                      Confirmar cópia
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => void dismiss()}
                    className="mt-4 w-full text-center text-xs text-zinc-500 hover:text-zinc-300 hover:underline"
                  >
                    Não tenho link agora, pular esta etapa
                  </button>
                </div>
              ) : null}

              {modalStep === 'importing' ? (
                <div className="flex flex-col items-center px-6 py-14 text-center sm:px-8">
                  <Loader2 className="h-12 w-12 animate-spin text-sky-400" />
                  <h2 className="mt-6 text-xl font-bold text-white">Copiando seu cardápio...</h2>
                  <p className="mt-2 max-w-sm text-sm text-zinc-400">
                    Estamos lendo produtos, categorias e complementos. Isso pode levar alguns minutos —
                    não feche esta janela.
                  </p>
                </div>
              ) : null}
            </div>
          </div>,
          document.body
        )
      : null

  return (
    <>
      {card}
      {modal}
    </>
  )
}
