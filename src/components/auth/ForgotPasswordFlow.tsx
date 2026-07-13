'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

type TenantOption = { tenantSlug: string; tenantName: string }

type Step = 'email' | 'code' | 'newpass'

export function ForgotPasswordFlow({ onRecovered }: { onRecovered?: () => void }) {
  const [open, setOpen] = useState(false)
  const [step, setStep] = useState<Step>('email')
  const [email, setEmail] = useState('')
  const [tenantSlug, setTenantSlug] = useState('')
  const [tenants, setTenants] = useState<TenantOption[]>([])
  const [channel, setChannel] = useState<'email' | 'whatsapp'>('email')
  const [code, setCode] = useState('')
  const [resetToken, setResetToken] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  const resetFlow = () => {
    setStep('email')
    setTenants([])
    setTenantSlug('')
    setCode('')
    setResetToken('')
    setNewPassword('')
    setConfirmPassword('')
    setMsg(null)
    setLoading(false)
  }

  const handleOpen = () => {
    setOpen((v) => !v)
    if (!open) resetFlow()
  }

  const sendCode = async () => {
    setMsg(null)
    const em = String(email || '').trim()
    if (!em) {
      setMsg({ type: 'err', text: 'Informe o e-mail de acesso ao painel.' })
      return
    }
    setLoading(true)
    try {
      const res = await fetch('/api/auth/forgot-password/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: em,
          channel,
          tenantSlug: tenantSlug.trim() || undefined,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (data?.multiTenantRequired && Array.isArray(data.tenants) && data.tenants.length) {
        setTenants(data.tenants)
        if (!tenantSlug && data.tenants[0]?.tenantSlug) {
          setTenantSlug(data.tenants[0].tenantSlug)
        }
        setMsg({
          type: 'err',
          text: 'Este e-mail está em mais de uma loja. Escolha a loja abaixo e envie o código novamente.',
        })
        setLoading(false)
        return
      }
      if (!res.ok) {
        setMsg({ type: 'err', text: data?.error || 'Não foi possível enviar o código.' })
        setLoading(false)
        return
      }
      setMsg({
        type: 'ok',
        text:
          channel === 'email'
            ? 'Se existir uma conta, enviamos um código para o seu e-mail.'
            : 'Se existir uma conta e houver telefone cadastrado, enviamos o código no WhatsApp.',
      })
      setStep('code')
    } catch {
      setMsg({ type: 'err', text: 'Erro de rede. Tente novamente.' })
    } finally {
      setLoading(false)
    }
  }

  const verifyCode = async () => {
    setMsg(null)
    const em = String(email || '').trim()
    const c = String(code || '').trim()
    if (!c) {
      setMsg({ type: 'err', text: 'Informe o código recebido.' })
      return
    }
    setLoading(true)
    try {
      const res = await fetch('/api/auth/forgot-password/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: em,
          code: c,
          tenantSlug: tenantSlug.trim() || undefined,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data?.resetToken) {
        setMsg({ type: 'err', text: data?.error || 'Código inválido.' })
        setLoading(false)
        return
      }
      setResetToken(String(data.resetToken))
      setStep('newpass')
      setMsg(null)
    } catch {
      setMsg({ type: 'err', text: 'Erro de rede.' })
    } finally {
      setLoading(false)
    }
  }

  const submitNewPassword = async () => {
    setMsg(null)
    if (newPassword.length < 6) {
      setMsg({ type: 'err', text: 'A nova senha deve ter pelo menos 6 caracteres.' })
      return
    }
    if (newPassword !== confirmPassword) {
      setMsg({ type: 'err', text: 'A confirmação não confere com a nova senha.' })
      return
    }
    setLoading(true)
    try {
      const res = await fetch('/api/auth/forgot-password/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resetToken, newPassword }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setMsg({ type: 'err', text: data?.error || 'Não foi possível alterar a senha.' })
        setLoading(false)
        return
      }
      setMsg({ type: 'ok', text: 'Senha alterada. Você já pode entrar com a nova senha.' })
      onRecovered?.()
      setOpen(false)
      resetFlow()
    } catch {
      setMsg({ type: 'err', text: 'Erro de rede.' })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="mt-2">
      <button
        type="button"
        onClick={handleOpen}
        className="text-sm font-medium text-blue-600 hover:text-blue-500 dark:text-blue-400 dark:hover:text-blue-300"
      >
        Esqueceu sua senha?
      </button>
      {open ? (
        <div className="mt-4 rounded-xl border border-gray-200 bg-white p-4 text-left shadow-sm dark:border-gray-600 dark:bg-gray-800">
          {step === 'email' ? (
            <div className="space-y-4">
              <p className="text-sm text-gray-600 dark:text-gray-400">
                Informe o e-mail do painel e escolha onde receber o código de verificação.
              </p>
              <div>
                <Label htmlFor="fp-email">E-mail</Label>
                <Input
                  id="fp-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1"
                />
              </div>
              {tenants.length > 0 ? (
                <div>
                  <Label htmlFor="fp-tenant">Loja</Label>
                  <select
                    id="fp-tenant"
                    value={tenantSlug}
                    onChange={(e) => setTenantSlug(e.target.value)}
                    className="mt-1 block w-full rounded-xl border-2 border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-900 dark:text-white"
                  >
                    {tenants.map((t) => (
                      <option key={t.tenantSlug} value={t.tenantSlug}>
                        {t.tenantName}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
              <div>
                <span className="text-sm font-semibold text-gray-700 dark:text-gray-300">Receber código por</span>
                <div className="mt-2 flex gap-2">
                  <Button
                    type="button"
                    variant={channel === 'email' ? 'default' : 'outline'}
                    className="flex-1"
                    onClick={() => setChannel('email')}
                  >
                    E-mail
                  </Button>
                  <Button
                    type="button"
                    variant={channel === 'whatsapp' ? 'default' : 'outline'}
                    className="flex-1"
                    onClick={() => setChannel('whatsapp')}
                  >
                    WhatsApp
                  </Button>
                </div>
              </div>
              {msg ? (
                <p
                  className={`text-sm ${msg.type === 'ok' ? 'text-green-700 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}
                >
                  {msg.text}
                </p>
              ) : null}
              <Button type="button" onClick={sendCode} disabled={loading} className="w-full bg-blue-600 hover:bg-blue-700">
                {loading ? 'Enviando...' : 'Enviar código'}
              </Button>
            </div>
          ) : null}

          {step === 'code' ? (
            <div className="space-y-4">
              <p className="text-sm text-gray-600 dark:text-gray-400">Digite o código de 6 dígitos que você recebeu.</p>
              <div>
                <Label htmlFor="fp-code">Código</Label>
                <Input
                  id="fp-code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
                  className="mt-1 tracking-widest"
                  maxLength={8}
                />
              </div>
              {msg?.type === 'ok' ? (
                <p className="text-sm text-green-700 dark:text-green-400">{msg.text}</p>
              ) : null}
              {msg?.type === 'err' ? <p className="text-sm text-red-600 dark:text-red-400">{msg.text}</p> : null}
              <div className="flex gap-2">
                <Button type="button" variant="outline" className="flex-1" onClick={() => setStep('email')} disabled={loading}>
                  Voltar
                </Button>
                <Button type="button" className="flex-1 bg-blue-600 hover:bg-blue-700" onClick={verifyCode} disabled={loading}>
                  {loading ? 'Validando...' : 'Validar código'}
                </Button>
              </div>
            </div>
          ) : null}

          {step === 'newpass' ? (
            <div className="space-y-4">
              <p className="text-sm text-gray-600 dark:text-gray-400">Defina a nova senha do painel.</p>
              <div>
                <Label htmlFor="fp-np">Nova senha</Label>
                <Input
                  id="fp-np"
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="mt-1"
                />
              </div>
              <div>
                <Label htmlFor="fp-cp">Confirmar senha</Label>
                <Input
                  id="fp-cp"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="mt-1"
                />
              </div>
              {msg?.type === 'err' ? <p className="text-sm text-red-600 dark:text-red-400">{msg.text}</p> : null}
              <div className="flex gap-2">
                <Button type="button" variant="outline" className="flex-1" onClick={() => setStep('code')} disabled={loading}>
                  Voltar
                </Button>
                <Button
                  type="button"
                  className="flex-1 bg-blue-600 hover:bg-blue-700"
                  onClick={submitNewPassword}
                  disabled={loading}
                >
                  {loading ? 'Salvando...' : 'Salvar nova senha'}
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
