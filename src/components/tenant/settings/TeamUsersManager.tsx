'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  Copy,
  KeyRound,
  Loader2,
  Pencil,
  RefreshCw,
  Shield,
  Trash2,
  UserPlus,
} from 'lucide-react'
import { toast } from '@/hooks/useToast'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  TEAM_PRESET_DESCRIPTIONS,
  TEAM_PRESET_LABELS,
  type TeamPermissionPreset,
} from '@/lib/auth/tenant-permissions'

type TeamMember = {
  id: string
  name: string
  email: string
  role: 'TENANT_OWNER' | 'TENANT_STAFF'
  isActive: boolean
  hasPassword: boolean
  invitePending: boolean
  preset: TeamPermissionPreset | null
  presetLabel: string
}

const PRESETS: Exclude<TeamPermissionPreset, 'custom'>[] = ['kitchen', 'pdv', 'orders', 'manager']

type DialogMode = 'create' | 'edit' | null

function presetFromMember(member: TeamMember): Exclude<TeamPermissionPreset, 'custom'> {
  if (member.preset && member.preset !== 'custom' && PRESETS.includes(member.preset)) {
    return member.preset
  }
  return 'kitchen'
}

export function TeamUsersManager() {
  const [members, setMembers] = useState<TeamMember[]>([])
  const [loading, setLoading] = useState(true)
  const [dialogMode, setDialogMode] = useState<DialogMode>(null)
  const [editingMember, setEditingMember] = useState<TeamMember | null>(null)
  const [saving, setSaving] = useState(false)

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [preset, setPreset] = useState<Exclude<TeamPermissionPreset, 'custom'>>('kitchen')
  const [password, setPassword] = useState('')
  const [lastInviteUrl, setLastInviteUrl] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/tenant/team')
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || 'Erro ao carregar equipe')
      }
      const data = await res.json()
      setMembers(data.members ?? [])
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro ao carregar',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const resetForm = () => {
    setName('')
    setEmail('')
    setPreset('kitchen')
    setPassword('')
    setLastInviteUrl(null)
    setEditingMember(null)
  }

  const closeDialog = () => {
    setDialogMode(null)
    resetForm()
  }

  const openCreateDialog = () => {
    resetForm()
    setDialogMode('create')
  }

  const openEditDialog = (member: TeamMember) => {
    setEditingMember(member)
    setName(member.name)
    setEmail(member.email)
    setPreset(presetFromMember(member))
    setPassword('')
    setLastInviteUrl(null)
    setDialogMode('edit')
  }

  const createMember = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await fetch('/api/tenant/team', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          email,
          preset,
          password: password.trim() || undefined,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Erro ao criar usuário')

      toast({ title: 'Usuário criado' })
      if (data.inviteUrl) {
        setLastInviteUrl(data.inviteUrl)
      } else {
        closeDialog()
      }
      await load()
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro',
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  const updateMember = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingMember) return
    setSaving(true)
    try {
      const body: Record<string, unknown> = { name, preset }
      if (password.trim()) body.password = password.trim()

      const res = await fetch(`/api/tenant/team/${editingMember.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro ao atualizar usuário')

      toast({ title: 'Usuário atualizado' })
      closeDialog()
      await load()
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro',
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  const copyInvite = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url)
      toast({ title: 'Link copiado' })
    } catch {
      toast({ title: 'Não foi possível copiar', variant: 'destructive' })
    }
  }

  const resendInvite = async (userId: string) => {
    try {
      const res = await fetch(`/api/tenant/team/${userId}/resend-invite`, { method: 'POST' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Erro')
      if (data.inviteUrl) await copyInvite(data.inviteUrl)
      toast({ title: 'Novo convite gerado' })
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro',
        variant: 'destructive',
      })
    }
  }

  const deactivate = async (member: TeamMember) => {
    if (!window.confirm(`Desativar acesso de ${member.name}?`)) return
    try {
      const res = await fetch(`/api/tenant/team/${member.id}`, { method: 'DELETE' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro')
      toast({ title: 'Usuário desativado' })
      await load()
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro',
        variant: 'destructive',
      })
    }
  }

  const dialogOpen = dialogMode !== null
  const isEdit = dialogMode === 'edit'

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-8 w-8 animate-spin text-violet-500" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Usuários</h2>
          <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
            Crie acessos com permissões limitadas — cozinha só vê o KDS, gerente não mexe em
            financeiro, etc.
          </p>
        </div>
        <Button type="button" onClick={openCreateDialog} className="gap-2">
          <UserPlus className="h-4 w-4" />
          Novo usuário
        </Button>
      </div>

      <ul className="space-y-3">
        {members.map((m) => (
          <li
            key={m.id}
            className="flex flex-wrap items-center gap-3 rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-900"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300">
              <Shield className="h-5 w-5" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-gray-900 dark:text-white truncate">{m.name}</p>
              <p className="text-xs text-gray-500 truncate">{m.email}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-bold uppercase px-2 py-1 rounded bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                {m.role === 'TENANT_OWNER' ? 'Dono' : m.presetLabel}
              </span>
              <span
                className={`text-[10px] font-bold uppercase px-2 py-1 rounded ${
                  !m.isActive
                    ? 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300'
                    : m.invitePending
                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                      : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                }`}
              >
                {!m.isActive
                  ? 'Inativo'
                  : m.invitePending
                    ? 'Aguardando senha'
                    : m.hasPassword
                      ? 'Ativo'
                      : 'Sem senha'}
              </span>
            </div>
            {m.role === 'TENANT_STAFF' ? (
              <div className="flex items-center gap-1">
                {m.isActive && m.invitePending ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="gap-1"
                    onClick={() => void resendInvite(m.id)}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Novo link
                  </Button>
                ) : null}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="gap-1"
                  onClick={() => openEditDialog(m)}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Editar
                </Button>
                {m.isActive ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="text-red-600 hover:text-red-700"
                    onClick={() => void deactivate(m)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                ) : null}
              </div>
            ) : m.role === 'TENANT_OWNER' ? (
              <span className="text-xs text-gray-400 flex items-center gap-1">
                <KeyRound className="h-3.5 w-3.5" />
                Acesso total
              </span>
            ) : null}
          </li>
        ))}
      </ul>

      {members.length <= 1 ? (
        <p className="text-xs text-gray-500 text-center">
          Dica: crie um login só para a cozinha e deixe o tablet em{' '}
          <span className="font-mono">/prep/cozinha</span> — sem expor senha do dono.
        </p>
      ) : null}

      {dialogOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-1">
              {isEdit ? 'Editar usuário' : 'Convidar membro da equipe'}
            </h3>
            <p className="text-sm text-gray-500 dark:text-gray-400 mb-5">
              {isEdit
                ? 'Altere nome, perfil de acesso ou defina uma nova senha.'
                : 'O colaborador receberá login próprio com permissões limitadas.'}
            </p>

            <form
              onSubmit={isEdit ? updateMember : createMember}
              className="space-y-4"
            >
              <div>
                <Label htmlFor="team-name">Nome</Label>
                <Input
                  id="team-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex.: João — Cozinha"
                  className="mt-1"
                  required
                />
              </div>

              <div>
                <Label htmlFor="team-email">E-mail de login</Label>
                <Input
                  id="team-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="cozinha@loja.com"
                  className="mt-1"
                  required
                  readOnly={isEdit}
                  disabled={isEdit}
                />
                {isEdit ? (
                  <p className="mt-1 text-xs text-gray-500">
                    O e-mail de login não pode ser alterado.
                  </p>
                ) : null}
              </div>

              <div>
                <Label htmlFor="team-preset">Perfil de acesso</Label>
                <select
                  id="team-preset"
                  value={preset}
                  onChange={(e) => setPreset(e.target.value as typeof preset)}
                  className="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-900"
                >
                  {PRESETS.map((p) => (
                    <option key={p} value={p}>
                      {TEAM_PRESET_LABELS[p]}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-xs text-gray-500">{TEAM_PRESET_DESCRIPTIONS[preset]}</p>
              </div>

              <div>
                <Label htmlFor="team-password">
                  {isEdit ? 'Nova senha (opcional)' : 'Senha inicial (opcional)'}
                </Label>
                <Input
                  id="team-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    isEdit
                      ? 'Deixe vazio para manter a senha atual'
                      : 'Deixe vazio para gerar link de convite'
                  }
                  className="mt-1"
                  autoComplete="new-password"
                />
                {!isEdit ? (
                  <p className="mt-1 text-xs text-gray-500">
                    Se não definir senha, será gerado um link para a pessoa criar a senha (válido
                    por 7 dias).
                  </p>
                ) : null}
              </div>

              {lastInviteUrl ? (
                <div className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 dark:border-emerald-800 dark:bg-emerald-950/30">
                  <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 mb-2">
                    Link de convite — envie para o colaborador:
                  </p>
                  <div className="flex gap-2">
                    <Input readOnly value={lastInviteUrl} className="text-xs font-mono" />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => void copyInvite(lastInviteUrl)}
                    >
                      <Copy className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex gap-2 justify-end pt-2">
                  <Button type="button" variant="ghost" onClick={closeDialog}>
                    Cancelar
                  </Button>
                  <Button type="submit" disabled={saving}>
                    {saving ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : isEdit ? (
                      'Salvar alterações'
                    ) : (
                      'Criar usuário'
                    )}
                  </Button>
                </div>
              )}

              {lastInviteUrl ? (
                <div className="flex justify-end">
                  <Button type="button" onClick={closeDialog}>
                    Fechar
                  </Button>
                </div>
              ) : null}
            </form>
          </div>
        </div>
      ) : null}
    </div>
  )
}
