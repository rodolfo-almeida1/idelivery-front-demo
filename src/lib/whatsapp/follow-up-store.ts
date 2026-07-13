/**
 * Store persistente de follow-ups: quando enviamos o cardápio para um cliente,
 * registramos aqui para enviar um lembrete ~10 min depois se ele não fechou pedido.
 * Persistido em arquivo JSON para sobreviver a restart e ser lido pelo cron.
 */

import { promises as fs } from 'fs'
import path from 'path'

const FILENAME = 'whatsapp-follow-ups.json'
const DATA_DIR = process.env.WHATSAPP_DATA_DIR || path.join(process.cwd(), '.data')

export interface FollowUpEntry {
  tenantId: string
  phone: string
  cardapioSentAt: string // ISO
  reminderSentAt?: string // ISO, preenchido quando enviamos o lembrete
}

let cache: FollowUpEntry[] | null = null

async function filePath(): Promise<string> {
  await fs.mkdir(DATA_DIR, { recursive: true })
  return path.join(DATA_DIR, FILENAME)
}

async function read(): Promise<FollowUpEntry[]> {
  if (cache) return cache
  try {
    const p = await filePath()
    const raw = await fs.readFile(p, 'utf-8')
    const data = JSON.parse(raw)
    cache = Array.isArray(data) ? data : []
  } catch {
    cache = []
  }
  return cache!
}

async function write(entries: FollowUpEntry[]): Promise<void> {
  const p = await filePath()
  await fs.writeFile(p, JSON.stringify(entries, null, 0), 'utf-8')
  cache = entries
}

/** Registra que enviamos o cardápio para este cliente (para lembrete depois). Um único registro por tenant+phone (atualiza o horário). */
export async function registerCardapioSent(tenantId: string, phone: string): Promise<void> {
  const normalized = normalizePhone(phone)
  const entries = await read()
  const now = new Date().toISOString()
  const key = `${tenantId}:${normalized}`
  const without = entries.filter((e) => `${e.tenantId}:${normalizePhone(e.phone)}` !== key)
  without.push({ tenantId, phone: normalized, cardapioSentAt: now })
  await write(without)
}

/** Entradas que precisam de lembrete: cardápio enviado há 10+ min e lembrete ainda não enviado. */
export async function getPendingReminders(minutesOld: number = 10): Promise<FollowUpEntry[]> {
  const entries = await read()
  const cutoff = new Date(Date.now() - minutesOld * 60 * 1000).toISOString()
  return entries.filter(
    (e) => !e.reminderSentAt && e.cardapioSentAt <= cutoff
  )
}

/** Marca que o lembrete foi enviado para esta entrada. */
export async function markReminderSent(tenantId: string, phone: string): Promise<void> {
  const normalized = normalizePhone(phone)
  const entries = await read()
  const now = new Date().toISOString()
  let found = false
  for (const e of entries) {
    if (e.tenantId === tenantId && normalizePhone(e.phone) === normalized && !e.reminderSentAt) {
      e.reminderSentAt = now
      found = true
      break
    }
  }
  if (found) await write(entries)
}

/** Remove entradas antigas (lembrete já enviado há mais de 7 dias) para não incharmos o arquivo. */
export async function pruneOldEntries(): Promise<void> {
  const entries = await read()
  const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
  const kept = entries.filter((e) => (e.reminderSentAt ?? e.cardapioSentAt) >= cutoff)
  if (kept.length !== entries.length) await write(kept)
}

function normalizePhone(phone: string): string {
  let p = String(phone).replace(/\D/g, '')
  if (p.startsWith('0')) p = p.slice(1)
  if (!p.startsWith('55') && p.length >= 10) p = `55${p}`
  return p
}
