'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from 'sonner'
import { UserPlus } from 'lucide-react'

export function ProvisionOrganicTenantModal() {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [storeName, setStoreName] = useState('')
  const [ownerName, setOwnerName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')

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
      const res = await fetch('/api/admin/tenants/provision-organic', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storeName,
          ownerName: ownerName.trim() || undefined,
          email,
          phone,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || 'Erro ao criar loja')
        return
      }
      toast.success('Loja criada. E-mail de convite enviado ao lojista.')
      if (Array.isArray(data.warnings) && data.warnings.length) {
        for (const w of data.warnings) toast.info(String(w))
      }
      setStoreName('')
      setOwnerName('')
      setEmail('')
      setPhone('')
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
      <Button
        type="button"
        variant="outline"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-2 rounded-xl border-slate-200 dark:border-slate-700 font-semibold shrink-0"
      >
        <UserPlus className="h-4 w-4" />
        Criar loja (equipe)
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
            aria-labelledby="provision-organic-title"
            onSubmit={handleSubmit}
            className="relative z-10 w-full max-w-lg max-h-[min(90vh,720px)] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between gap-4">
              <h2 id="provision-organic-title" className="text-lg font-bold text-slate-900 dark:text-white">
                Nova loja (venda orgânica)
              </h2>
              <button
                type="button"
                className="text-sm text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 shrink-0"
                onClick={() => setOpen(false)}
              >
                Fechar
              </button>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Cria tenant + dono sem senha. O lojista recebe e-mail e WhatsApp de boas-vindas e um link seguro
              (7 dias) para definir a senha do painel.
            </p>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="prov-store">Nome da loja</Label>
                <Input
                  id="prov-store"
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  required
                  minLength={2}
                  className="rounded-xl"
                  placeholder="Ex.: Pizzaria do João"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="prov-owner">Nome do responsável (opcional)</Label>
                <Input
                  id="prov-owner"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  className="rounded-xl"
                  placeholder="Se vazio, usamos o nome da loja"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="prov-email">E-mail (login)</Label>
                <Input
                  id="prov-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="rounded-xl"
                  autoComplete="email"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="prov-phone">WhatsApp (DDD + número)</Label>
                <Input
                  id="prov-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                  className="rounded-xl"
                  placeholder="11999998888"
                  autoComplete="tel"
                />
              </div>
            </div>
            <Button type="submit" disabled={loading} className="rounded-xl font-semibold w-full sm:w-auto">
              {loading ? 'Criando…' : 'Criar e enviar convite'}
            </Button>
          </form>
        </div>
      ) : null}
    </>
  )
}
