'use client'

import { useEffect, useMemo, useState } from 'react'
import { CalendarDays, Loader2, Power, PowerOff, Save, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { toast } from '@/hooks/useToast'
import {
  activateWeeklyMenuProfile,
  createWeeklyMenuProfile,
  deactivateWeeklyMenuProfile,
  deleteWeeklyMenuProfile,
  getWeeklyMenuProfiles,
} from '@/server/actions/weekly-menu-profile'

type DayOfWeek =
  | 'MONDAY'
  | 'TUESDAY'
  | 'WEDNESDAY'
  | 'THURSDAY'
  | 'FRIDAY'
  | 'SATURDAY'
  | 'SUNDAY'

type Profile = {
  id: string
  name: string
  dayOfWeek: DayOfWeek | null
  isActive: boolean
  categoriesCount: number
  productsCount: number
  createdAt: string
}

const DAY_OPTIONS: Array<{ value: DayOfWeek; label: string }> = [
  { value: 'MONDAY', label: 'Segunda' },
  { value: 'TUESDAY', label: 'Terça' },
  { value: 'WEDNESDAY', label: 'Quarta' },
  { value: 'THURSDAY', label: 'Quinta' },
  { value: 'FRIDAY', label: 'Sexta' },
  { value: 'SATURDAY', label: 'Sábado' },
  { value: 'SUNDAY', label: 'Domingo' },
]

const DAY_LABELS = DAY_OPTIONS.reduce<Record<string, string>>((acc, item) => {
  acc[item.value] = item.label
  return acc
}, {})

export function WeeklyMenuProfilesManager() {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [name, setName] = useState('')
  const [dayOfWeek, setDayOfWeek] = useState<string>('')
  const [busyProfileId, setBusyProfileId] = useState<string | null>(null)

  const activeProfile = useMemo(
    () => profiles.find((profile) => profile.isActive) ?? null,
    [profiles]
  )

  const loadProfiles = async () => {
    setLoading(true)
    try {
      const result = await getWeeklyMenuProfiles()
      if (!result.success) {
        toast({ title: result.error || 'Erro ao carregar cardápios', variant: 'destructive' })
        return
      }
      setProfiles(result.profiles as Profile[])
    } catch (error) {
      console.error('loadProfiles:', error)
      toast({ title: 'Erro ao carregar cardápios', variant: 'destructive' })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadProfiles()
  }, [])

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      toast({ title: 'Informe um nome para o cardápio', variant: 'destructive' })
      return
    }

    setSaving(true)
    try {
      const result = await createWeeklyMenuProfile({
        name: name.trim(),
        dayOfWeek: dayOfWeek ? (dayOfWeek as DayOfWeek) : null,
      })

      if (!result.success) {
        toast({ title: result.error || 'Erro ao salvar perfil', variant: 'destructive' })
        return
      }

      toast({ title: 'Perfil de cardápio salvo!', variant: 'success' })
      setName('')
      setDayOfWeek('')
      await loadProfiles()
    } catch (error) {
      console.error('handleCreate:', error)
      toast({ title: 'Erro ao salvar perfil', variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  const handleActivate = async (profileId: string) => {
    setBusyProfileId(profileId)
    try {
      const result = await activateWeeklyMenuProfile(profileId)
      if (!result.success) {
        toast({ title: result.error || 'Erro ao ativar cardápio', variant: 'destructive' })
        return
      }
      toast({ title: 'Cardápio ativado com sucesso', variant: 'success' })
      await loadProfiles()
    } catch (error) {
      console.error('handleActivate:', error)
      toast({ title: 'Erro ao ativar cardápio', variant: 'destructive' })
    } finally {
      setBusyProfileId(null)
    }
  }

  const handleDeactivate = async (profileId: string) => {
    setBusyProfileId(profileId)
    try {
      const result = await deactivateWeeklyMenuProfile(profileId)
      if (!result.success) {
        toast({ title: result.error || 'Erro ao desativar cardápio', variant: 'destructive' })
        return
      }
      toast({ title: 'Cardápio desativado', variant: 'success' })
      await loadProfiles()
    } catch (error) {
      console.error('handleDeactivate:', error)
      toast({ title: 'Erro ao desativar cardápio', variant: 'destructive' })
    } finally {
      setBusyProfileId(null)
    }
  }

  const handleDelete = async (profileId: string, profileName: string) => {
    if (!window.confirm(`Excluir o cardápio "${profileName}"?`)) return
    setBusyProfileId(profileId)
    try {
      const result = await deleteWeeklyMenuProfile(profileId)
      if (!result.success) {
        toast({ title: result.error || 'Erro ao excluir cardápio', variant: 'destructive' })
        return
      }
      toast({ title: 'Cardápio excluído', variant: 'success' })
      await loadProfiles()
    } catch (error) {
      console.error('handleDelete:', error)
      toast({ title: 'Erro ao excluir cardápio', variant: 'destructive' })
    } finally {
      setBusyProfileId(null)
    }
  }

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-5 mb-6 border border-gray-100 dark:border-gray-700">
      <div className="flex items-start gap-3 mb-4">
        <div className="p-2 rounded-lg bg-blue-100 dark:bg-blue-900/30">
          <CalendarDays className="h-5 w-5 text-blue-600 dark:text-blue-300" />
        </div>
        <div>
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Cardápios por dia</h2>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Salve o cardápio atual e ative quando quiser. Ao ativar, o sistema aplica esse cardápio automaticamente na loja.
          </p>
          {activeProfile && (
            <p className="text-xs mt-1 text-green-600 dark:text-green-400">
              Ativo agora: <strong>{activeProfile.name}</strong>
            </p>
          )}
        </div>
      </div>

      <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-5">
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nome do cardápio (ex: Almoço de segunda)"
          className="md:col-span-2"
        />
        <select
          value={dayOfWeek}
          onChange={(e) => setDayOfWeek(e.target.value)}
          className="h-10 rounded-md border border-input bg-background dark:bg-gray-700 dark:text-white dark:border-gray-600 px-3 py-2 text-sm"
        >
          <option value="">Dia opcional</option>
          {DAY_OPTIONS.map((day) => (
            <option key={day.value} value={day.value}>
              {day.label}
            </option>
          ))}
        </select>
        <Button type="submit" disabled={saving}>
          {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
          Salvar perfil atual
        </Button>
      </form>

      {loading ? (
        <div className="py-8 text-center text-sm text-gray-500 dark:text-gray-400">
          <Loader2 className="h-5 w-5 animate-spin inline-block mr-2" />
          Carregando cardápios salvos...
        </div>
      ) : profiles.length === 0 ? (
        <div className="py-6 text-sm text-gray-500 dark:text-gray-400 text-center border border-dashed rounded-lg dark:border-gray-700">
          Nenhum cardápio salvo ainda.
        </div>
      ) : (
        <div className="space-y-2">
          {profiles.map((profile) => {
            const isBusy = busyProfileId === profile.id
            return (
              <div
                key={profile.id}
                className="border border-gray-200 dark:border-gray-700 rounded-lg p-3 flex flex-col md:flex-row md:items-center md:justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="font-medium text-gray-900 dark:text-white truncate">{profile.name}</p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {profile.dayOfWeek ? DAY_LABELS[profile.dayOfWeek] : 'Sem dia fixo'} • {profile.categoriesCount} categorias •{' '}
                    {profile.productsCount} produtos
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {profile.isActive ? (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => handleDeactivate(profile.id)}
                    >
                      {isBusy ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <PowerOff className="h-4 w-4 mr-1" />}
                      Desativar
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      disabled={isBusy}
                      onClick={() => handleActivate(profile.id)}
                      className="bg-green-600 hover:bg-green-700"
                    >
                      {isBusy ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Power className="h-4 w-4 mr-1" />}
                      Ativar
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={isBusy}
                    onClick={() => handleDelete(profile.id, profile.name)}
                    className="text-red-600 border-red-200 hover:bg-red-50 dark:text-red-400 dark:border-red-900/40 dark:hover:bg-red-900/20"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
