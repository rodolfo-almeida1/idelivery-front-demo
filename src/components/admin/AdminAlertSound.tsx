'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Volume2, VolumeX } from 'lucide-react'

export const ADMIN_ALERT_SOUND_KEY = 'idelivery-admin-alert-sound-enabled'
export const ADMIN_WITHDRAWAL_SOUND_KEY = 'idelivery-admin-withdrawal-sound-enabled'

type AdminAlertSoundProps = {
  alertCount: number
  storageKey?: string
  activeLabel?: string
  mutedLabel?: string
  /** default = alerta geral; withdrawal = dois bipes (saque lojista) */
  tone?: 'default' | 'withdrawal'
}

export function AdminAlertSound({
  alertCount,
  storageKey = ADMIN_ALERT_SOUND_KEY,
  activeLabel = 'Som Ativo',
  mutedLabel = 'Som Mudo',
  tone = 'default',
}: AdminAlertSoundProps) {
  const [enabled, setEnabled] = useState(true)
  const [unlocked, setUnlocked] = useState(false)
  const audioContextRef = useRef<AudioContext | null>(null)
  /** Último valor de alertCount já “visto”; usado só para detetar aumento (novo alerta), não para repetir em loop. */
  const lastAlertCountRef = useRef<number | null>(null)

  const ensureAudioContext = useCallback(async () => {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext
    if (!AudioContextClass) return null

    if (!audioContextRef.current) {
      audioContextRef.current = new AudioContextClass()
    }

    if (audioContextRef.current.state === 'suspended') {
      await audioContextRef.current.resume()
    }

    return audioContextRef.current
  }, [])

  const playTone = useCallback(
    async (ctx: AudioContext, startAt: number, freqStart: number, freqEnd: number, duration: number) => {
      const oscillator = ctx.createOscillator()
      const gainNode = ctx.createGain()
      oscillator.connect(gainNode)
      gainNode.connect(ctx.destination)
      oscillator.type = 'triangle'
      oscillator.frequency.setValueAtTime(freqStart, startAt)
      oscillator.frequency.exponentialRampToValueAtTime(freqEnd, startAt + duration * 0.75)
      gainNode.gain.setValueAtTime(0.0001, startAt)
      gainNode.gain.exponentialRampToValueAtTime(0.09, startAt + 0.02)
      gainNode.gain.exponentialRampToValueAtTime(0.0001, startAt + duration)
      oscillator.start(startAt)
      oscillator.stop(startAt + duration + 0.02)
    },
    []
  )

  const playSound = useCallback(async () => {
    try {
      const ctx = await ensureAudioContext()
      if (!ctx) return
      const t0 = ctx.currentTime
      if (tone === 'withdrawal') {
        await playTone(ctx, t0, 620, 520, 0.16)
        await playTone(ctx, t0 + 0.2, 880, 720, 0.18)
        return
      }
      await playTone(ctx, t0, 880, 660, 0.22)
    } catch {
      // silencioso: não bloqueia o painel em caso de política do navegador
    }
  }, [ensureAudioContext, playTone, tone])

  useEffect(() => {
    const stored = localStorage.getItem(storageKey)
    if (stored !== null) {
      setEnabled(stored === '1')
    }
  }, [storageKey])

  // Uma vez: após interação do utilizador, o browser permite AudioContext (sem re-registar a cada refresh de alertCount).
  useEffect(() => {
    const unlock = () => {
      setUnlocked(true)
      void ensureAudioContext()
      window.removeEventListener('pointerdown', unlock)
    }

    window.addEventListener('pointerdown', unlock, { passive: true })
    return () => window.removeEventListener('pointerdown', unlock)
  }, [ensureAudioContext])

  // Só toca quando o número de alertas **sobe** (ex.: nova conversa WhatsApp), nunca em loop enquanto alertCount > 0.
  useEffect(() => {
    if (!enabled || !unlocked) return

    const prev = lastAlertCountRef.current
    lastAlertCountRef.current = alertCount

    if (prev === null) {
      return
    }
    if (alertCount > prev) {
      void playSound()
    }
  }, [alertCount, enabled, unlocked, playSound])

  const toggle = () => {
    const next = !enabled
    setEnabled(next)
    localStorage.setItem(storageKey, next ? '1' : '0')
    if (next) {
      void playSound()
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wide border transition-all ${
        enabled
          ? 'bg-amber-500 text-white border-amber-500 hover:bg-amber-600'
          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
      }`}
      title={enabled ? `Desativar som (${activeLabel})` : `Ativar som (${mutedLabel})`}
    >
      {enabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
      {enabled ? activeLabel : mutedLabel}
      {enabled && alertCount > 0 ? <span className="ml-1 rounded-full bg-white/25 px-1.5 py-0.5">{alertCount}</span> : null}
    </button>
  )
}
