'use client'

import { useState, useEffect, useCallback } from 'react'
import { useTenantId } from '@/contexts/TenantContext'
import { toast } from '@/hooks/useToast'
import type { TenantSettings } from '@/types/tenant-settings'

const SESSION_LOAD_TIMEOUT = 6000
const FETCH_TIMEOUT = 12000

export function useTenantSettings() {
  const tenantId = useTenantId()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [settings, setSettings] = useState<TenantSettings | null>(null)

  const reloadSettings = useCallback(async () => {
    if (!tenantId) return
    try {
      const res = await fetch('/api/tenant/settings', {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' },
      })
      if (res.ok) {
        const data = await res.json()
        setSettings(data)
      }
    } catch (e) {
      console.error(e)
    }
  }, [tenantId])

  useEffect(() => {
    if (!tenantId) {
      setLoading(false)
      setSettings(null)
      return
    }
    let cancelled = false
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT)
    async function load() {
      try {
        const res = await fetch('/api/tenant/settings', {
          cache: 'no-store',
          headers: { 'Cache-Control': 'no-cache' },
          signal: controller.signal,
        })
        if (cancelled) return
        clearTimeout(timeoutId)
        if (res.ok) {
          const data = await res.json()
          setSettings(data)
        } else {
          toast({ title: 'Erro', description: 'Não foi possível carregar as configurações.', variant: 'destructive' })
        }
      } catch (e) {
        if (cancelled) return
        clearTimeout(timeoutId)
        console.error(e)
        const msg = e instanceof Error && e.name === 'AbortError' ? 'Tempo esgotado. Verifique sua conexão.' : 'Erro ao carregar configurações.'
        toast({ title: 'Erro', description: msg, variant: 'destructive' })
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true; clearTimeout(timeoutId); controller.abort() }
  }, [tenantId])

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') void reloadSettings()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [reloadSettings])

  const saveSettings = async (data: Partial<TenantSettings>) => {
    if (!settings) return false
    setSaving(true)
    try {
      // Mescla os dados atuais com as mudanças
      const merged = { ...settings, ...data }
      
      // Filtra apenas os campos que podem ser atualizados pela API
      // Remove campos readonly como id, slug, createdAt, updatedAt
      const { id, slug, createdAt, updatedAt, ...payload } = merged as any
      
      console.log('[useTenantSettings] 🔄 Enviando para API:', payload)
      
      const res = await fetch('/api/tenant/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      
      if (res.ok) {
        const response = await res.json()
        console.log('[useTenantSettings] ✅ Resposta da API:', response)
        
        // A API retorna { success: true, data: {...} }
        const updated = response.data || response
        setSettings((prev) => (prev && typeof updated === 'object' ? { ...prev, ...updated } : (updated as TenantSettings)))
        
        toast({ title: 'Salvo!', description: 'Configurações salvas com sucesso.', variant: 'success' })
        return true
      } else {
        const err = await res.json()
        console.error('[useTenantSettings] ❌ Erro da API:', err)
        toast({ title: 'Erro', description: err.error || 'Não foi possível salvar.', variant: 'destructive' })
        return false
      }
    } catch (e) {
      console.error('[useTenantSettings] ❌ Erro de rede:', e)
      toast({ title: 'Erro', description: 'Erro ao salvar configurações.', variant: 'destructive' })
      return false
    } finally {
      setSaving(false)
    }
  }

  return { settings, setSettings, loading, saving, saveSettings, reloadSettings }
}
