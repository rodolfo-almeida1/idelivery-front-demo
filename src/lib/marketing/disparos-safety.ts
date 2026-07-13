/**
 * Regras anti-spam / anti-ban para disparos WhatsApp (alinhado às boas práticas da Brendi).
 */

/** Máximo de disparos promocionais por loja em uma execução do cron. */
export const MAX_DISPATCH_PER_TENANT_PER_RUN = 25

/** Máximo global por execução do cron (várias lojas). */
export const MAX_DISPATCH_GLOBAL_PER_RUN = 200

/** Intervalo mínimo entre mensagens para o mesmo contato (ms). */
export const MIN_MS_BETWEEN_SAME_CONTACT = 60_000

/** Pausa padrão entre cada número no mesmo disparo (30s). */
export const DISPATCH_MESSAGE_INTERVAL_MS = 30_000

export type DispatchMessageIntervalSeconds = 15 | 30 | 45

export const DISPATCH_INTERVAL_OPTIONS: DispatchMessageIntervalSeconds[] = [15, 30, 45]

export const DEFAULT_DISPATCH_MESSAGE_INTERVAL_SECONDS: DispatchMessageIntervalSeconds = 30

export function normalizeDispatchMessageIntervalSeconds(
  raw: unknown
): DispatchMessageIntervalSeconds {
  const n = Number(raw)
  if (n === 15 || n === 30 || n === 45) return n
  return DEFAULT_DISPATCH_MESSAGE_INTERVAL_SECONDS
}

export function dispatchMessageIntervalMs(seconds?: number | null): number {
  return normalizeDispatchMessageIntervalSeconds(seconds) * 1000
}

/** Janela permitida (horário de Brasília). */
export const SEND_WINDOW = { startHour: 9, endHour: 20 }

export function isWithinSendWindow(date = new Date()): boolean {
  const parts = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    hour: 'numeric',
    hour12: false,
  }).formatToParts(date)
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? 12)
  return hour >= SEND_WINDOW.startHour && hour < SEND_WINDOW.endHour
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
