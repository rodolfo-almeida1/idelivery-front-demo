'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  beginSuperAdminTotpSetup,
  cancelSuperAdminTotpSetup,
  confirmSuperAdminTotpSetup,
  disableSuperAdminTotp,
  getSuperAdminTotpProvisioningPayload,
} from '@/server/actions/admin'
import { KeyRound, ShieldCheck, ShieldOff } from 'lucide-react'

type Props = {
  initialTotpEnabled: boolean
  initialSetupPending: boolean
}

export function SuperAdminTotpCard({ initialTotpEnabled, initialSetupPending }: Props) {
  const router = useRouter()
  const [totpEnabled, setTotpEnabled] = useState(initialTotpEnabled)
  const [setupPending, setSetupPending] = useState(initialSetupPending)
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null)
  const [otpauthUrl, setOtpauthUrl] = useState<string | null>(null)
  const [confirmCode, setConfirmCode] = useState('')
  const [disablePassword, setDisablePassword] = useState('')
  const [disableTotp, setDisableTotp] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)
  const [provisioningLoadErr, setProvisioningLoadErr] = useState<string | null>(null)

  const refreshFromServer = useCallback(() => {
    router.refresh()
  }, [router])

  useEffect(() => {
    setTotpEnabled(initialTotpEnabled)
    setSetupPending(initialSetupPending)
  }, [initialTotpEnabled, initialSetupPending])

  useEffect(() => {
    if (!setupPending || totpEnabled || qrDataUrl) return
    let cancelled = false
    ;(async () => {
      const res = await getSuperAdminTotpProvisioningPayload()
      if (cancelled) return
      if (res.success) {
        setQrDataUrl(res.qrDataUrl)
        setOtpauthUrl(res.otpauthUrl)
        setProvisioningLoadErr(null)
      } else {
        setProvisioningLoadErr(res.error)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [setupPending, totpEnabled, qrDataUrl])

  const showProvisioning = setupPending && !totpEnabled

  async function handleBegin() {
    setMsg(null)
    setBusy(true)
    try {
      const res = await beginSuperAdminTotpSetup()
      if (!res.success) {
        setMsg({ type: 'err', text: res.error })
        return
      }
      setQrDataUrl(res.qrDataUrl)
      setOtpauthUrl(res.otpauthUrl)
      setSetupPending(true)
      setConfirmCode('')
      setProvisioningLoadErr(null)
      refreshFromServer()
    } finally {
      setBusy(false)
    }
  }

  async function handleConfirm(e: React.FormEvent) {
    e.preventDefault()
    setMsg(null)
    setBusy(true)
    try {
      const res = await confirmSuperAdminTotpSetup(confirmCode)
      if (!res.success) {
        setMsg({ type: 'err', text: res.error })
        return
      }
      setTotpEnabled(true)
      setSetupPending(false)
      setQrDataUrl(null)
      setOtpauthUrl(null)
      setConfirmCode('')
      setMsg({ type: 'ok', text: '2FA ativado. Nos próximos logins será pedido o código do app.' })
      refreshFromServer()
    } finally {
      setBusy(false)
    }
  }

  async function handleCancel() {
    setMsg(null)
    setBusy(true)
    try {
      const res = await cancelSuperAdminTotpSetup()
      if (!res.success) {
        setMsg({ type: 'err', text: res.error })
        return
      }
      setSetupPending(false)
      setQrDataUrl(null)
      setOtpauthUrl(null)
      setConfirmCode('')
      setMsg({ type: 'ok', text: 'Ativação cancelada.' })
      refreshFromServer()
    } finally {
      setBusy(false)
    }
  }

  async function handleDisable(e: React.FormEvent) {
    e.preventDefault()
    setMsg(null)
    setBusy(true)
    try {
      const res = await disableSuperAdminTotp({ password: disablePassword, totpCode: disableTotp })
      if (!res.success) {
        setMsg({ type: 'err', text: res.error })
        return
      }
      setTotpEnabled(false)
      setDisablePassword('')
      setDisableTotp('')
      setMsg({ type: 'ok', text: '2FA desativado. Login só com e-mail e senha.' })
      refreshFromServer()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-800/40">
      <div className="mb-3 flex items-center gap-2">
        <KeyRound className="h-5 w-5 text-green-600" />
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">2FA (Google Authenticator)</h3>
      </div>
      <p className="mb-4 text-xs text-slate-600 dark:text-slate-400">
        Proteção extra para o admin master. Com 2FA ativo, todo login pede o código de 6 dígitos do app, além da
        senha.
      </p>

      {msg ? (
        <div
          className={`mb-3 rounded-lg border px-3 py-2 text-xs font-medium ${
            msg.type === 'ok'
              ? 'border-green-200 bg-green-50 text-green-800 dark:border-green-900 dark:bg-green-950/40 dark:text-green-200'
              : 'border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200'
          }`}
        >
          {msg.text}
        </div>
      ) : null}

      {totpEnabled ? (
        <form onSubmit={handleDisable} className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-green-700 dark:text-green-400">
            <ShieldCheck className="h-4 w-4" /> 2FA ativo
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Senha atual</label>
            <input
              type="password"
              autoComplete="current-password"
              value={disablePassword}
              onChange={(e) => setDisablePassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-white"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Código do app</label>
            <input
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]*"
              maxLength={8}
              value={disableTotp}
              onChange={(e) => setDisableTotp(e.target.value.replace(/\D/g, ''))}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tracking-widest dark:border-slate-600 dark:bg-slate-900 dark:text-white"
              placeholder="000000"
              required
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-900 dark:bg-slate-900 dark:text-red-300 dark:hover:bg-red-950/30"
          >
            <ShieldOff className="h-4 w-4" />
            Desativar 2FA
          </button>
        </form>
      ) : showProvisioning ? (
        <div className="space-y-3">
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Escaneie o QR no Google Authenticator (ou Microsoft Authenticator) e confirme com um código gerado.
          </p>
          {qrDataUrl ? (
            <div className="flex flex-col items-center gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qrDataUrl} alt="QR Code 2FA" className="h-44 w-44 rounded-lg border border-slate-200 bg-white p-1 dark:border-slate-700" />
              {otpauthUrl ? (
                <details className="w-full text-xs">
                  <summary className="cursor-pointer font-medium text-slate-600 dark:text-slate-400">Não consegue escanear?</summary>
                  <p className="mt-2 break-all rounded bg-white p-2 font-mono text-[10px] text-slate-800 dark:bg-slate-950 dark:text-slate-200">
                    {otpauthUrl}
                  </p>
                </details>
              ) : null}
            </div>
          ) : (
            <p className="text-xs text-slate-500">
              {provisioningLoadErr ? (
                <>
                  {provisioningLoadErr}{' '}
                  <span className="text-slate-600 dark:text-slate-400">Use &quot;Gerar novo QR&quot; abaixo.</span>
                </>
              ) : (
                'Carregando QR…'
              )}
            </p>
          )}
          <form onSubmit={handleConfirm} className="space-y-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Código de 6 dígitos</label>
            <input
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]*"
              maxLength={8}
              value={confirmCode}
              onChange={(e) => setConfirmCode(e.target.value.replace(/\D/g, ''))}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tracking-widest dark:border-slate-600 dark:bg-slate-900 dark:text-white"
              placeholder="000000"
              required
            />
            <button
              type="submit"
              disabled={busy || confirmCode.replace(/\D/g, '').length !== 6}
              className="w-full rounded-lg bg-green-600 px-3 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50"
            >
              Confirmar e ativar
            </button>
          </form>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleBegin}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Gerar novo QR
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleCancel}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Cancelar
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={handleBegin}
          className="w-full rounded-lg bg-green-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50"
        >
          Ativar 2FA
        </button>
      )}
    </div>
  )
}
