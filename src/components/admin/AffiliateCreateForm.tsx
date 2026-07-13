'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from 'sonner'

export function AffiliateCreateForm() {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [commissionPercent, setCommissionPercent] = useState('15')

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    try {
      const res = await fetch('/api/admin/affiliates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          email,
          password,
          commissionPercent: Number(commissionPercent),
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || 'Erro ao criar')
        return
      }
      toast.success('Afiliado criado. Código: ' + data.affiliate.code)
      setName('')
      setEmail('')
      setPassword('')
      setCommissionPercent('15')
      setOpen(false)
      router.refresh()
    } catch {
      toast.error('Erro de rede')
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <Button type="button" onClick={() => setOpen(true)} className="rounded-xl font-semibold shrink-0">
        Novo afiliado
      </Button>

      {open ? (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6"
          role="presentation"
        >
          <button
            type="button"
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            aria-label="Fechar modal"
            onClick={() => setOpen(false)}
          />
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="affiliate-create-title"
            onSubmit={handleSubmit}
            className="relative z-10 w-full max-w-lg max-h-[min(90vh,720px)] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between gap-4">
              <h2 id="affiliate-create-title" className="text-lg font-bold text-slate-900 dark:text-white">
                Cadastrar parceiro
              </h2>
              <button
                type="button"
                className="text-sm text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 shrink-0"
                onClick={() => setOpen(false)}
              >
                Fechar
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="aff-name">Nome</Label>
                <Input
                  id="aff-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="rounded-xl"
                  autoComplete="name"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="aff-email">E-mail (login)</Label>
                <Input
                  id="aff-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="rounded-xl"
                  autoComplete="email"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="aff-pass">Senha inicial</Label>
                <Input
                  id="aff-pass"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                  className="rounded-xl"
                  autoComplete="new-password"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="aff-pct">Comissão (%)</Label>
                <Input
                  id="aff-pct"
                  type="number"
                  min={0}
                  max={100}
                  step={0.5}
                  value={commissionPercent}
                  onChange={(e) => setCommissionPercent(e.target.value)}
                  required
                  className="rounded-xl"
                />
              </div>
            </div>
            <Button type="submit" disabled={loading} className="rounded-xl font-semibold w-full sm:w-auto">
              {loading ? 'Salvando…' : 'Criar afiliado'}
            </Button>
          </form>
        </div>
      ) : null}
    </>
  )
}
