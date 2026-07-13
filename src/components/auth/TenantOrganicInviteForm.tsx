'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { signIn } from 'next-auth/react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Logo } from '@/components/shared/Logo'

export function TenantOrganicInviteForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const token = searchParams.get('token')?.trim() || ''

  const [loadingLookup, setLoadingLookup] = useState(true)
  const [lookupError, setLookupError] = useState<string | null>(null)
  const [storeName, setStoreName] = useState('')
  const [tenantSlug, setTenantSlug] = useState('')
  const [loginEmail, setLoginEmail] = useState('')
  const [onboardingCompleted, setOnboardingCompleted] = useState(true)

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
        const res = await fetch('/api/auth/tenant-organic-invite/lookup', {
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
        setLoginEmail(String(data.loginEmail || ''))
        setOnboardingCompleted(data.onboardingCompleted !== false)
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
      const res = await fetch('/api/auth/tenant-organic-invite/accept', {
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
      const slug = tenantSlug
      const emailForLogin = loginEmail
      const ok = await signIn('credentials', {
        redirect: false,
        email: emailForLogin,
        password,
        tenantSlug: slug || undefined,
        callbackUrl: '/tenant-dashboard',
      })
      if (ok?.error) {
        const q = new URLSearchParams()
        if (slug) q.set('tenantSlug', slug)
        router.push(`/login?${q.toString()}`)
        return
      }
      const redirectTo =
        typeof data.redirectTo === 'string' && data.redirectTo.startsWith('/')
          ? data.redirectTo
          : data.onboardingCompleted === true || onboardingCompleted
            ? '/tenant-dashboard'
            : '/onboarding?from=convite&after=/tenant-dashboard'
      router.push(redirectTo)
    } catch {
      setFormError('Erro de rede.')
    } finally {
      setSubmitting(false)
    }
  }

  if (loadingLookup) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-slate-50 dark:bg-slate-950 px-4">
        <Logo variant="full" size="lg" />
        <p className="text-slate-600 dark:text-slate-400 text-sm">Validando convite…</p>
      </div>
    )
  }

  if (lookupError || !token) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-slate-50 dark:bg-slate-950 px-4 text-center">
        <Logo variant="full" size="lg" />
        <p className="text-red-600 dark:text-red-400 max-w-md">{lookupError || 'Convite inválido.'}</p>
        <Link href="/login" className="text-blue-600 dark:text-blue-400 text-sm font-medium underline">
          Ir para o login
        </Link>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-950 px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 shadow-sm space-y-6">
        <div className="flex justify-center">
          <Logo variant="full" size="md" />
        </div>
        <div className="text-center space-y-1">
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Definir sua senha</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Loja: <strong>{storeName}</strong>
          </p>
          <p className="text-xs text-slate-500">
            Use a mesma senha no login do painel com o e-mail que recebeu o convite.
            {tenantSlug ? (
              <>
                {' '}
                Se tiver mais de uma loja com o mesmo e-mail, escolha o slug:{' '}
                <code className="text-xs bg-slate-100 dark:bg-slate-800 px-1 rounded">{tenantSlug}</code>
              </>
            ) : null}
          </p>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/90 px-3 py-2.5 text-left text-xs text-emerald-950 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-100">
            <p className="font-semibold leading-snug">Teste grátis de 7 dias</p>
            <p className="mt-1 leading-snug text-emerald-900/90 dark:text-emerald-200/90">
              O período de teste só começa depois que você criar a senha aqui. Enquanto isso, sua loja já pode ser
              preparada pela equipe; nada é descontado do trial antes deste passo.
            </p>
          </div>
        </div>
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="inv-pw">Nova senha</Label>
            <Input
              id="inv-pw"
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
            <Label htmlFor="inv-pw2">Confirmar senha</Label>
            <Input
              id="inv-pw2"
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              required
              minLength={6}
              className="rounded-xl"
              autoComplete="new-password"
            />
          </div>
          {formError ? <p className="text-sm text-red-600 dark:text-red-400">{formError}</p> : null}
          <Button type="submit" disabled={submitting} className="w-full rounded-xl font-semibold">
            {submitting ? 'Salvando…' : 'Criar senha e entrar'}
          </Button>
        </form>
        <p className="text-center text-xs text-slate-500">
          <Link href="/login" className="underline">
            Já tem senha? Fazer login
          </Link>
        </p>
      </div>
    </div>
  )
}
