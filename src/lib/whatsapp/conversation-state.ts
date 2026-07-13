/**
 * Estado da conversa WhatsApp por (tenantId, phone):
 * - Janela de silêncio de 2h após o bot enviar saudação + link do cardápio (sem novas respostas automáticas).
 * - Persistido em disco (WHATSAPP_DATA_DIR ou .data) para sobreviver a restart do PM2/Node e alinhar workers.
 */

import fs from 'fs'
import path from 'path'

/** Após enviar saudação + cardápio, o bot não responde mais automaticamente neste período. */
export const BOT_AUTO_REPLY_SILENCE_MS = 2 * 60 * 60 * 1000

/** TTL para limpar estado antigo (após silêncio expirado e sem atividade). */
const STATE_TTL_MS = 4 * 60 * 60 * 1000

const FILENAME = 'whatsapp-conversation-state.json'
const DATA_DIR = process.env.WHATSAPP_DATA_DIR || path.join(process.cwd(), '.data')

export interface ConversationState {
  lastCardapioSentAt: number
  lastFullGreetingSentAt: number
  /** Timestamp (ms): enquanto Date.now() < silentUntil, não enviar respostas automáticas de texto. */
  silentUntil: number
  lastSentContentHash: string
  updatedAt: number
}

type StoreShape = Record<string, ConversationState>

function filePath(): string {
  return path.join(DATA_DIR, FILENAME)
}

function key(tenantId: string, phone: string): string {
  const p = String(phone).replace(/\D/g, '')
  return `${tenantId}:${p}`
}

function hash(s: string): string {
  let h = 0
  for (let i = 0; i < s.length; i++) {
    h = (h << 5) - h + s.charCodeAt(i)
    h |= 0
  }
  return String(h)
}

function coerceState(raw: Partial<ConversationState> | undefined): ConversationState {
  if (!raw) {
    return {
      lastCardapioSentAt: 0,
      lastFullGreetingSentAt: 0,
      silentUntil: 0,
      lastSentContentHash: '',
      updatedAt: 0,
    }
  }
  return {
    lastCardapioSentAt: Number(raw.lastCardapioSentAt || 0),
    lastFullGreetingSentAt: Number(raw.lastFullGreetingSentAt || 0),
    silentUntil: Number(raw.silentUntil || 0),
    lastSentContentHash: String(raw.lastSentContentHash || ''),
    updatedAt: Number(raw.updatedAt || 0),
  }
}

function pruneAll(all: StoreShape): boolean {
  const now = Date.now()
  let changed = false
  for (const k of Object.keys(all)) {
    const v = coerceState(all[k] as ConversationState)
    if (!v.updatedAt && !v.silentUntil) {
      delete all[k]
      changed = true
      continue
    }
    if (now < v.silentUntil) continue
    if (now - v.updatedAt > STATE_TTL_MS) {
      delete all[k]
      changed = true
    }
  }
  return changed
}

function readStore(): StoreShape {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true })
    const p = filePath()
    if (!fs.existsSync(p)) return {}
    const raw = fs.readFileSync(p, 'utf-8')
    const data = JSON.parse(raw)
    if (!data || typeof data !== 'object') return {}
    const all = data as StoreShape
    for (const k of Object.keys(all)) {
      all[k] = coerceState(all[k] as ConversationState)
    }
    if (pruneAll(all)) {
      writeStore(all)
    }
    return all
  } catch {
    return {}
  }
}

function writeStore(all: StoreShape): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true })
    const p = filePath()
    const tmp = `${p}.${process.pid}.${Date.now()}.tmp`
    fs.writeFileSync(tmp, JSON.stringify(all), 'utf-8')
    fs.renameSync(tmp, p)
  } catch (e) {
    console.error('[conversation-state] Falha ao gravar estado:', e)
  }
}

function updateEntry(tenantId: string, phone: string, updater: (prev: ConversationState) => ConversationState) {
  const all = readStore()
  const k = key(tenantId, phone)
  const prev = coerceState(all[k] as ConversationState)
  all[k] = updater(prev)
  writeStore(all)
}

export function getState(tenantId: string, phone: string): ConversationState | null {
  const all = readStore()
  const entry = all[key(tenantId, phone)]
  return entry ? coerceState(entry) : null
}

/** Enquanto true, o webhook não deve enviar mensagens automáticas (exceto fluxos explícitos como PIX). */
export function isInBotSilencePeriod(tenantId: string, phone: string): boolean {
  const state = getState(tenantId, phone)
  if (!state) return false
  return Date.now() < state.silentUntil
}

/** Após saudação + link do cardápio com sucesso: inicia 2h de silêncio automático. */
export function markWelcomeMenuPairAndStartSilence(tenantId: string, phone: string, lastSegmentContent: string): void {
  const now = Date.now()
  updateEntry(tenantId, phone, () => ({
    lastCardapioSentAt: now,
    lastFullGreetingSentAt: now,
    silentUntil: now + BOT_AUTO_REPLY_SILENCE_MS,
    lastSentContentHash: hash(lastSegmentContent),
    updatedAt: now,
  }))
}

/** Após mensagem automática isolada (ex.: loja fechada, mídia sem URL): mesma janela de silêncio. */
export function markOutboundSilenceWindow(tenantId: string, phone: string): void {
  const now = Date.now()
  updateEntry(tenantId, phone, (prev) => ({
    lastCardapioSentAt: prev.lastCardapioSentAt,
    lastFullGreetingSentAt: prev.lastFullGreetingSentAt,
    silentUntil: now + BOT_AUTO_REPLY_SILENCE_MS,
    lastSentContentHash: prev.lastSentContentHash,
    updatedAt: now,
  }))
}
