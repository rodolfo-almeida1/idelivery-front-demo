'use client'

import { useState } from 'react'
import { KeyRound, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export type TenantPanelUserRow = {
  id: string
  name: string
  email: string
  role: 'TENANT_OWNER' | 'TENANT_STAFF'
  isActive: boolean
  hasPassword: boolean
  invitePending: boolean
}

const ROLE_LABELS: Record<TenantPanelUserRow['role'], string> = {
  TENANT_OWNER: 'Dono',
  TENANT_STAFF: 'Funcionário',
}

interface Props {
  tenantId: string
  users: TenantPanelUserRow[]
}

function UserPasswordRow({ tenantId, user }: { tenantId: string; user: TenantPanelUserRow }) {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [saving, setSaving] = useState(false)
  const [hasPassword, setHasPassword] = useState(user.hasPassword)
  const [invitePending, setInvitePending] = useState(user.invitePending)

  const statusLabel = !user.isActive
    ? 'Inativa'
    : hasPassword
      ? 'Senha definida'
      : invitePending
        ? 'Aguardando primeira senha'
        : 'Sem senha'

  const statusClass = !user.isActive
    ? 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
    : hasPassword
      ? 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300'
      : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (password.length < 6) {
      toast.error('A senha deve ter pelo menos 6 caracteres.')
      return
    }
    if (password !== confirm) {
      toast.error('As senhas não coincidem.')
      return
    }
    if (!window.confirm(`Definir nova senha para ${user.name} (${user.email})?`)) {
      return
    }

    setSaving(true)
    try {
      const res = await fetch(
        `/api/admin/tenants/${tenantId}/users/${user.id}/reset-password`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password }),
        }
      )
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.error || 'Falha ao redefinir senha')
      }
      setPassword('')
      setConfirm('')
      setHasPassword(true)
      setInvitePending(false)
      toast.success(`Senha atualizada para ${user.name}.`)
    } catch (err) {
      console.error(err)
      toast.error(err instanceof Error ? err.message : 'Erro ao redefinir senha')
    } finally {
      setSaving(false)
    }
  }

  return (
    <li className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{user.name}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{user.email}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[10px] font-bold uppercase px-2 py-1 rounded bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {ROLE_LABELS[user.role]}
          </span>
          <span className={`text-[10px] font-bold uppercase px-2 py-1 rounded ${statusClass}`}>
            {statusLabel}
          </span>
        </div>
      </div>

      <form onSubmit={submit} className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label htmlFor={`pwd-${user.id}`} className="text-xs">
            Nova senha
          </Label>
          <Input
            id={`pwd-${user.id}`}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={6}
            autoComplete="new-password"
            placeholder="Mínimo 6 caracteres"
            className="rounded-xl text-sm"
            disabled={saving || !user.isActive}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`pwd-confirm-${user.id}`} className="text-xs">
            Confirmar senha
          </Label>
          <Input
            id={`pwd-confirm-${user.id}`}
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            minLength={6}
            autoComplete="new-password"
            placeholder="Repita a senha"
            className="rounded-xl text-sm"
            disabled={saving || !user.isActive}
          />
        </div>
        <div className="sm:col-span-2">
          <Button
            type="submit"
            size="sm"
            disabled={saving || !user.isActive || !password || !confirm}
          >
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
                Salvando…
              </>
            ) : (
              'Definir nova senha'
            )}
          </Button>
        </div>
      </form>
    </li>
  )
}

export function TenantUsersPasswordManager({ tenantId, users }: Props) {
  return (
    <div className="rounded-2xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/30 dark:bg-amber-950/20 p-5">
      <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
        <KeyRound className="h-4 w-4 text-amber-600 dark:text-amber-400" />
        Senhas das contas do painel
      </h3>
      <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
        Defina ou redefina a senha de acesso ao painel da loja (dono e funcionários). A ação é registrada em auditoria.
      </p>

      {users.length === 0 ? (
        <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
          Nenhuma conta de painel encontrada nesta loja.
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {users.map((user) => (
            <UserPasswordRow key={user.id} tenantId={tenantId} user={user} />
          ))}
        </ul>
      )}
    </div>
  )
}
