'use client'

import { useState, useEffect, Suspense } from 'react'
import { Logo } from '@/components/shared/Logo'
import { getCsrfToken, getSession } from 'next-auth/react'
import { useSearchParams } from 'next/navigation'
import { DarkModeToggle } from '@/components/shared/DarkModeToggle'
import { ForgotPasswordFlow } from '@/components/auth/ForgotPasswordFlow'

// ─── Splash de boas-vindas pós-login ─────────────────────────────────────────
function LoginSplash({ name }: { name?: string }) {
  return (
    <div className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-[#050508]">
      {/* grade de pontos */}
      <div
        className="pointer-events-none absolute inset-0 opacity-25"
        style={{
          backgroundImage:
            'radial-gradient(circle at 1px 1px, rgb(59 130 246 / 0.22) 1px, transparent 0)',
          backgroundSize: '28px 28px',
        }}
      />
      {/* gradiente de fundo */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-blue-600/10 via-transparent to-blue-900/8" />

      <div className="relative flex flex-col items-center gap-7 px-6 text-center">
        {/* Logo */}
        <Logo variant="full" size="xl" onDarkBackground />

        {/* Mensagem */}
        <div>
          <p className="text-lg font-semibold text-zinc-100 sm:text-xl">
            {name ? `Bem-vindo, ${name}!` : 'Bem-vindo!'}
          </p>
          <p className="mt-1.5 text-sm text-zinc-500">Preparando seu painel…</p>
        </div>

        {/* Barra de progresso */}
        <div className="h-[3px] w-52 overflow-hidden rounded-full bg-zinc-800/80">
          <div className="studio-splash-bar h-full w-1/3 rounded-full bg-gradient-to-r from-blue-700 via-blue-400 to-blue-500" />
        </div>
      </div>
    </div>
  )
}

function LoginForm() {
  const searchParams = useSearchParams()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [splash, setSplash] = useState<{ show: boolean; name?: string }>({ show: false })
  const [tenantOptions, setTenantOptions] = useState<Array<{ tenantSlug: string; tenantName: string }>>([])
  const [selectedTenantSlug, setSelectedTenantSlug] = useState('')
  const [passwordRecoveredHint, setPasswordRecoveredHint] = useState(false)
  const [totpStep, setTotpStep] = useState(false)
  const [totpCode, setTotpCode] = useState('')
  const [devSetupLoading, setDevSetupLoading] = useState(false)
  const [devSetupMsg, setDevSetupMsg] = useState('')

  const showDevTestSetup =
    process.env.NODE_ENV === 'development' &&
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')

  /** Erro na query da URL devolvida pelo NextAuth (já decodificado por URLSearchParams). */
  const parseErrorFromAuthUrl = (urlStr: string | undefined): string | null => {
    if (!urlStr) return null
    try {
      const base = typeof window !== 'undefined' ? window.location.origin : 'http://localhost'
      return new URL(urlStr, base).searchParams.get('error')
    } catch {
      return 'CredentialsSignin'
    }
  }

  /** Base64url → string UTF-8 (atob sozinho quebra acentos no JSON). */
  const decodeBase64UrlUtf8 = (b64url: string): string => {
    const normalized = b64url.replace(/-/g, '+').replace(/_/g, '/')
    const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4)
    const binary = atob(padded)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
    return new TextDecoder('utf-8').decode(bytes)
  }

  const parseMultiTenantError = (rawError: string) => {
    if (!rawError?.startsWith('MULTI_TENANT_REQUIRED:')) return null
    const encoded = rawError.slice('MULTI_TENANT_REQUIRED:'.length)
    if (!encoded) return null
    try {
      const json = decodeBase64UrlUtf8(encoded)
      const parsed = JSON.parse(json)
      if (!Array.isArray(parsed)) return null
      return parsed
        .map((item) => ({
          tenantSlug: String(item?.tenantSlug || ''),
          tenantName: String(item?.tenantName || ''),
        }))
        .filter((item) => item.tenantSlug && item.tenantName)
    } catch {
      return null
    }
  }

  useEffect(() => {
    if (tenantOptions.length > 0) {
      setTenantOptions([])
      setSelectedTenantSlug('')
    }
    setTotpStep(false)
    setTotpCode('')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [email, password])

  useEffect(() => {
    const err = searchParams.get('error')
    if (err) {
      setError(err === 'CredentialsSignin' ? 'Email ou senha inválidos' : 'Erro ao fazer login. Tente novamente.')
    }
  }, [searchParams])

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    e.stopPropagation()
    
    setError('')
    setLoading(true)

    try {
      console.log('Iniciando login...')

      const emailNorm = String(email || '').trim().toLowerCase().normalize('NFKC')
      const totpDigits = totpCode.replace(/\D/g, '')
      if (totpStep && totpDigits.length !== 6) {
        setError('Digite o código de 6 dígitos do Google Authenticator.')
        setLoading(false)
        return
      }

      const base = typeof window !== 'undefined' ? window.location.origin : ''

      // Token CSRF sempre fresco (evita cookie desatualizado → redirect ?csrf=true)
      let csrfToken = await getCsrfToken()
      if (!csrfToken) {
        const csrfRes = await fetch(`${base}/api/auth/csrf`, { credentials: 'same-origin' })
        const csrfData = (await csrfRes.json().catch(() => ({}))) as { csrfToken?: string }
        csrfToken = csrfData.csrfToken || ''
      }
      if (!csrfToken) {
        setError('Não foi possível iniciar a sessão de segurança. Recarregue a página (F5) e tente de novo.')
        setLoading(false)
        return
      }

      // NextAuth (App Router) lê o body só com req.json() — precisa ser JSON
      const payload: Record<string, string> = {
        csrfToken,
        callbackUrl: typeof window !== 'undefined' ? window.location.href : `${base}/login`,
        json: 'true',
        email: emailNorm,
        password,
      }
      if (selectedTenantSlug.trim()) payload.tenantSlug = selectedTenantSlug.trim()
      if (totpStep && totpDigits.length === 6) payload.totpCode = totpDigits

      const res = await fetch(`${base}/api/auth/callback/credentials`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        credentials: 'same-origin',
        body: JSON.stringify(payload),
      })

      const data = (await res.json().catch(() => ({}))) as { url?: string }
      const redirectUrl = data?.url || ''
      const errParam = parseErrorFromAuthUrl(redirectUrl)

      console.log('Resultado do login:', { ok: res.ok, errParam, status: res.status })

      if (redirectUrl.includes('csrf=true')) {
        setError('Sessão de segurança expirou. Recarregue a página e tente entrar novamente.')
        setLoading(false)
        return
      }

      if (!res.ok || errParam) {
        if (errParam) {
          if (errParam === 'SUPER_ADMIN_TOTP_REQUIRED') {
            setTotpStep(true)
            setError('Informe o código de 6 dígitos do Google Authenticator (admin master).')
            setLoading(false)
            return
          }
          const multiTenant = parseMultiTenantError(errParam)
          if (multiTenant?.length) {
            setTenantOptions(multiTenant)
            setSelectedTenantSlug(multiTenant[0].tenantSlug)
            setError('Encontramos mais de uma loja neste e-mail. Selecione a loja para entrar.')
          } else if (totpStep && errParam === 'CredentialsSignin') {
            setError('Código 2FA inválido ou expirado. Tente novamente.')
          } else {
            setError('Email ou senha inválidos')
          }
        } else {
          setError('Erro ao fazer login. Tente novamente.')
        }
        setLoading(false)
        return
      }

      setTenantOptions([])
      setTotpStep(false)
      setTotpCode('')

      await getSession()

      // Aguarda um pouco para a sessão ser criada
      await new Promise(resolve => setTimeout(resolve, 800))

      // Busca a sessão para verificar o role
      let redirectPath = '/tenant-dashboard'
      let useAppSubdomain = false
      let userName: string | undefined

      try {
        const sessionRes = await fetch('/api/auth/session', {
          cache: 'no-store',
          headers: { 'Cache-Control': 'no-cache' },
        })

        if (sessionRes.ok) {
          const sessionData = await sessionRes.json()

          if (sessionData?.user) {
            userName = sessionData.user.name?.trim().split(/\s+/)[0] || undefined

            if (sessionData.user.role === 'SUPER_ADMIN') {
              redirectPath = '/admin/dashboard'
              useAppSubdomain = true
            } else if (sessionData.user.role === 'AFFILIATE') {
              redirectPath = '/afiliado'
              useAppSubdomain = true
            } else if (sessionData.user.tenantId) {
              const scopes = sessionData.user.tenantScopes
              if (scopes && scopes !== 'all' && Array.isArray(scopes)) {
                if (scopes.length === 1 && scopes[0] === 'kitchen') {
                  redirectPath = '/kitchen'
                } else if (scopes.includes('pdv') && !scopes.includes('dashboard')) {
                  redirectPath = '/pdv'
                } else if (scopes.includes('orders') && !scopes.includes('pdv') && !scopes.includes('dashboard')) {
                  redirectPath = '/orders'
                } else {
                  redirectPath = '/tenant-dashboard'
                }
              } else {
                redirectPath = '/tenant-dashboard'
              }
              useAppSubdomain = true
            }
          }
        }
      } catch (err) {
        console.error('Error fetching session:', err)
      }

      // Verifica se há callbackUrl na URL (ignora email e password)
      const urlParams = new URLSearchParams(window.location.search)
      const callbackUrl = urlParams.get('callbackUrl')
      if (callbackUrl && !callbackUrl.includes('email') && !callbackUrl.includes('password')) {
        redirectPath = callbackUrl
        if (
          callbackUrl.startsWith('/admin') || callbackUrl.startsWith('/tenant-dashboard') ||
          callbackUrl.startsWith('/afiliado') || callbackUrl.startsWith('/products') ||
          callbackUrl.startsWith('/categories') || callbackUrl.startsWith('/orders') ||
          callbackUrl.startsWith('/settings') || callbackUrl.startsWith('/kitchen') ||
          callbackUrl.startsWith('/prep/') || callbackUrl.startsWith('/pdv')
        ) {
          useAppSubdomain = true
        }
      }

      // Exibe splash de boas-vindas por ~2.5 s antes de navegar
      setSplash({ show: true, name: userName })
      await new Promise(resolve => setTimeout(resolve, 2500))

      const stayOnLocalhost =
        typeof window !== 'undefined' &&
        (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')

      if (useAppSubdomain && !stayOnLocalhost) {
        const appDomain = process.env.NEXT_PUBLIC_APP_DOMAIN || 'painel.idelivery.app'
        window.location.href = `https://${appDomain}${redirectPath}`
        return
      }

      window.history.replaceState({}, '', '/login')
      window.location.href = redirectPath
      
    } catch (err) {
      console.error('Login error:', err)
      setError('Erro ao fazer login. Tente novamente.')
      setLoading(false)
    }
  }

  return (
    <>
      {splash.show && <LoginSplash name={splash.name} />}
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 via-white to-gray-50 dark:from-gray-900 dark:via-gray-800 dark:to-gray-900 py-12 px-4 sm:px-6 lg:px-8 relative">
      <div className="absolute top-4 right-4">
        <DarkModeToggle />
      </div>
      <div className="max-w-md w-full space-y-8 animate-fade-in">
        <div className="text-center">
          <div className="mb-6 flex w-full flex-col items-center justify-center">
            {/* Leve deslocamento à direita: marca assimétrica “puxa” o olhar à esquerda */}
            <div className="translate-x-6 sm:translate-x-5">
              <Logo variant="full" size="hero" />
            </div>
          </div>
          <p className="text-gray-600 dark:text-gray-400">Acesse o painel administrativo</p>
        </div>
        <form 
          className="mt-8 space-y-6" 
          onSubmit={handleSubmit}
          method="post"
          action="#"
        >
          {error && (
            <div className="bg-red-50 dark:bg-red-900/20 border-2 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 px-4 py-3 rounded-xl shadow-sm animate-fade-in">
              <div className="flex items-center gap-2">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span className="font-medium">{error}</span>
              </div>
            </div>
          )}
          <div className="space-y-4">
            <div>
              <label htmlFor="email" className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                Email
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                className="appearance-none relative block w-full px-4 py-3 border-2 border-gray-300 dark:border-gray-600 placeholder-gray-400 dark:placeholder-gray-500 text-gray-900 dark:text-white bg-white dark:bg-gray-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all sm:text-sm"
                placeholder="seu@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="password" className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                Senha
              </label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                className="appearance-none relative block w-full px-4 py-3 border-2 border-gray-300 dark:border-gray-600 placeholder-gray-400 dark:placeholder-gray-500 text-gray-900 dark:text-white bg-white dark:bg-gray-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all sm:text-sm"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <ForgotPasswordFlow onRecovered={() => setPasswordRecoveredHint(true)} />
              {passwordRecoveredHint ? (
                <p className="text-sm font-medium text-green-700 dark:text-green-400">
                  Senha redefinida com sucesso. Entre com a nova senha.
                </p>
              ) : null}
            </div>
            {tenantOptions.length > 0 && (
              <div>
                <label htmlFor="tenantSlug" className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                  Escolha a loja
                </label>
                <select
                  id="tenantSlug"
                  value={selectedTenantSlug}
                  onChange={(e) => setSelectedTenantSlug(e.target.value)}
                  className="block w-full rounded-xl border-2 border-gray-300 bg-white px-4 py-3 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-800 dark:text-white"
                >
                  {tenantOptions.map((option) => (
                    <option key={option.tenantSlug} value={option.tenantSlug}>
                      {option.tenantName}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {totpStep && (
              <div>
                <label htmlFor="totpCode" className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                  Código do autenticador (6 dígitos)
                </label>
                <input
                  id="totpCode"
                  name="totpCode"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={8}
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                  className="appearance-none relative block w-full px-4 py-3 border-2 border-gray-300 dark:border-gray-600 placeholder-gray-400 dark:placeholder-gray-500 text-gray-900 dark:text-white bg-white dark:bg-gray-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all sm:text-sm tracking-widest"
                  placeholder="000000"
                />
              </div>
            )}
          </div>

          {showDevTestSetup ? (
            <div className="rounded-xl border border-dashed border-amber-300 bg-amber-50 px-4 py-3 text-sm dark:border-amber-700 dark:bg-amber-950/40">
              <p className="font-medium text-amber-900 dark:text-amber-200">Ambiente local</p>
              <p className="mt-1 text-amber-800/90 dark:text-amber-300/90">
                Conta de teste: <strong>editor.teste@local.dev</strong> / <strong>teste123</strong>
              </p>
              <button
                type="button"
                disabled={devSetupLoading}
                onClick={async () => {
                  setDevSetupLoading(true)
                  setDevSetupMsg('')
                  try {
                    const res = await fetch('/api/dev/ensure-menu-editor-test', { method: 'POST' })
                    const data = await res.json().catch(() => ({}))
                    if (!res.ok) throw new Error(data.error || data.hint || 'Erro')
                    setEmail(data.email || 'editor.teste@local.dev')
                    setPassword(data.password || 'teste123')
                    setDevSetupMsg(data.message || 'Conta criada. Clique em Entrar.')
                  } catch (e) {
                    setDevSetupMsg(e instanceof Error ? e.message : 'Erro ao criar conta')
                  } finally {
                    setDevSetupLoading(false)
                  }
                }}
                className="mt-2 text-sm font-semibold text-amber-900 underline hover:no-underline dark:text-amber-200"
              >
                {devSetupLoading ? 'Criando conta…' : 'Criar/atualizar conta de teste no banco'}
              </button>
              {devSetupMsg ? (
                <p className="mt-2 text-xs text-amber-800 dark:text-amber-300">{devSetupMsg}</p>
              ) : null}
            </div>
          ) : null}

          <div>
            <button
              type="submit"
              disabled={loading}
              style={{ backgroundColor: '#3B82F6' }}
              className="group relative w-full flex justify-center py-3 px-4 border border-transparent text-base font-bold rounded-xl text-white hover:bg-blue-600 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed shadow-lg hover:shadow-xl transition-all transform hover:scale-105 active:scale-95"
            >
              {loading ? (
                <span className="flex items-center gap-2">
                  <svg className="animate-spin h-5 w-5" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  Entrando...
                </span>
              ) : (
                'Entrar'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
    </>
  )
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 via-white to-gray-50 dark:from-gray-900 dark:via-gray-800 dark:to-gray-900">
          <div className="animate-pulse text-gray-500 dark:text-gray-400">Carregando...</div>
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  )
}