'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { signIn } from 'next-auth/react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Logo } from '@/components/shared/Logo'

export function TeamInviteForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const token = searchParams.get('token')?.trim() || ''

  const [loadingLookup, setLoadingLookup] = useState(true)
  const [lookupError, setLookupError] = useState<string | null>(null)
  const [storeName, setStoreName] = useState('')
  const [tenantSlug, setTenantSlug] = useState('')
  const [userName, setUserName] = useState('')
  const [presetLabel, setPresetLabel] = useState('')
  const [loginEmail, setLoginEmail] = useState('')

  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')

  useEffect(() => {
    if (!token) {
      setLookupError('Link inválido: falta o token de convite.')
      setLoadingLookup(false)
      return
    }

    let cancelled = false
    ;(async () => {
      try {
        const res = await fetch('/api/auth/team-invite/lookup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token }),
        })
        const data = await res.json()
        if (cancelled) return
        if (!res.ok || !data.ok) {
          setLookupError(data.error || 'Convite inválido ou expirado.')
          setLoadingLookup(false)
          return
        }
        setStoreName(String(data.storeName || ''))
        setTenantSlug(String(data.tenantSlug || ''))
        setUserName(String(data.userName || ''))
        setPresetLabel(String(data.presetLabel || ''))
        setLoginEmail(String(data.loginEmail || ''))
      } catch {
        if (!cancelled) setLookupError('Não foi possível validar o convite.')
      } finally {
        if (!cancelled) setLoadingLookup(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [token])

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setFormError('')
    if (password.length < 6) {
      setFormError('A senha deve ter pelo menos 6 caracteres.')
      return
    }
    if (password !== confirm) {
      setFormError('As senhas não coincidem.')
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch('/api/auth/team-invite/accept', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, newPassword: password }),
      })
      const data = await res.json()
      if (!res.ok || !data.ok) {
        setFormError(data.error || 'Não foi possível salvar a senha.')
        setSubmitting(false)
        return
      }
      const redirectTo = String(data.redirectTo || '/kitchen')
      const ok = await signIn('credentials', {
        redirect: false,
        email: loginEmail,
        password,
        tenantSlug: tenantSlug || undefined,
        callbackUrl: redirectTo,
      })
      if (ok?.error) {
        setFormError('Senha criada, mas o login automático falhou. Entre em /login.')
        setSubmitting(false)
        return
      }
      router.push(redirectTo)
    } catch {
      setFormError('Erro inesperado. Tente novamente.')
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-950 px-4 py-10">
      <div className="w-full max-w-md">
        <div className="flex justify-center mb-8">
          <Logo className="h-10" />
        </div>

        {loadingLookup ? (
          <p className="text-center text-sm text-slate-500">Validando convite…</p>
        ) : lookupError ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center dark:border-red-900 dark:bg-red-950/40">
            <p className="text-sm text-red-700 dark:text-red-300">{lookupError}</p>
            <Link href="/login" className="mt-4 inline-block text-sm font-semibold text-blue-600">
              Ir para o login
            </Link>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">Acesso à equipe</h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Olá, <strong>{userName}</strong>. Você foi convidado para a loja{' '}
              <strong>{storeName}</strong>
              {presetLabel ? (
                <>
                  {' '}
                  como <strong>{presetLabel}</strong>
                </>
              ) : null}
              .
            </p>
            <p className="mt-1 text-xs text-slate-500">Crie sua senha para entrar no painel.</p>

            <form onSubmit={onSubmit} className="mt-6 space-y-4">
              <div>
                <Label htmlFor="password">Nova senha</Label>
                <Input
                  id="password"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1"
                />
              </div>
              <div>
                <Label htmlFor="confirm">Confirmar senha</Label>
                <Input
                  id="confirm"
                  type="password"
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  className="mt-1"
                />
              </div>
              {formError ? <p className="text-sm text-red-600">{formError}</p> : null}
              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? 'Salvando…' : 'Criar senha e entrar'}
              </Button>
            </form>
          </div>
        )}
      </div>
    </div>
  )
}
