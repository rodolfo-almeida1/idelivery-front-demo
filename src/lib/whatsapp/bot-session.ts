/**
 * Sessões WhatsApp via Evolution API (mesma API usada pelo painel /api/whatsapp/session).
 */
import { getEvolutionServerApiKey } from '@/lib/whatsapp/evolution-config'
import {
  evolutionCreateWhatsAppSession,
  evolutionDeleteSession,
  evolutionFetchBotSessionListResponse,
  evolutionGetQRCode,
  evolutionGetSessionStatus,
  evolutionListSessions,
} from '@/lib/whatsapp/evolution-session'

function requireBotAuth(
  clientId: string,
  apiKey: string
): { ok: true; clientId: string; apiKey: string } | { ok: false; error: string } {
  const cid = String(clientId ?? '').trim()
  const key = String(apiKey ?? '').trim()
  if (!cid || !key) {
    return {
      ok: false,
      error:
        'Client ID ou API key do bot estão vazios. Salve de novo as configurações do WhatsApp, ou desative e ative o bot para recriar o cliente automaticamente.',
    }
  }
  return { ok: true, clientId: cid, apiKey: key }
}

export function buildBotIntegrationFetchHeaders(clientId: string, apiKey: string): Headers {
  const auth = requireBotAuth(clientId, apiKey)
  if (!auth.ok) throw new Error(auth.error)
  const h = new Headers()
  h.set('apikey', getEvolutionServerApiKey() || auth.apiKey)
  h.set('Content-Type', 'application/json')
  return h
}

export async function fetchBotSessionListResponse(
  botApiUrl: string,
  clientId: string,
  apiKey: string,
  signal?: AbortSignal
): Promise<Response> {
  const auth = requireBotAuth(clientId, apiKey)
  if (!auth.ok) {
    return new Response(JSON.stringify({ success: false, message: auth.error }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    })
  }
  return evolutionFetchBotSessionListResponse(botApiUrl, auth.clientId, auth.apiKey, signal)
}

export interface SessionStatus {
  sessionId: string
  status: 'QR_CODE_PENDING' | 'CONNECTING' | 'AUTHENTICATED' | 'READY' | 'DISCONNECTED' | 'FAILED'
  qrCode?: string
  message?: string
}

export async function createWhatsAppSession(
  botApiUrl: string,
  clientId: string,
  apiKey: string,
  retries: number = 3
): Promise<{ success: boolean; data?: SessionStatus; error?: string }> {
  const auth = requireBotAuth(clientId, apiKey)
  if (!auth.ok) return { success: false, error: auth.error }
  return evolutionCreateWhatsAppSession(botApiUrl, auth.clientId, auth.apiKey, retries)
}

export async function getQRCode(
  botApiUrl: string,
  clientId: string,
  sessionId: string,
  apiKey: string
): Promise<{ success: boolean; qrCode?: string; error?: string }> {
  const auth = requireBotAuth(clientId, apiKey)
  if (!auth.ok) return { success: false, error: auth.error }
  return evolutionGetQRCode(botApiUrl, auth.clientId, sessionId, auth.apiKey)
}

export async function getSessionStatus(
  botApiUrl: string,
  clientId: string,
  sessionId: string,
  apiKey: string,
  retries: number = 3
): Promise<{ success: boolean; status?: SessionStatus; error?: string }> {
  const auth = requireBotAuth(clientId, apiKey)
  if (!auth.ok) return { success: false, error: auth.error }
  return evolutionGetSessionStatus(botApiUrl, auth.clientId, sessionId, auth.apiKey, retries)
}

export type WhatsAppSessionDeleteMode = 'full' | 'registry-only'

export async function deleteSession(
  botApiUrl: string,
  clientId: string,
  sessionId: string,
  apiKey: string,
  _options?: { mode?: WhatsAppSessionDeleteMode }
): Promise<{ success: boolean; error?: string }> {
  const auth = requireBotAuth(clientId, apiKey)
  if (!auth.ok) return { success: false, error: auth.error }
  return evolutionDeleteSession(botApiUrl, auth.clientId, sessionId, auth.apiKey)
}

export async function listSessions(
  botApiUrl: string,
  clientId: string,
  apiKey: string
): Promise<{ success: boolean; sessions?: any[]; error?: string }> {
  const auth = requireBotAuth(clientId, apiKey)
  if (!auth.ok) return { success: false, error: auth.error }
  return evolutionListSessions(botApiUrl, auth.clientId, auth.apiKey)
}

export async function cleanupOldSessions(
  botApiUrl: string,
  clientId: string,
  apiKey: string
): Promise<{ success: boolean; deleted: number; error?: string }> {
  try {
    const listResult = await listSessions(botApiUrl, clientId, apiKey)
    if (!listResult.success || !listResult.sessions) {
      return { success: false, deleted: 0, error: listResult.error }
    }
    if (!Array.isArray(listResult.sessions) || listResult.sessions.length === 0) {
      return { success: true, deleted: 0 }
    }

    let deleted = 0
    const sessionsToDelete: { sessionId: string; status: string }[] = []

    for (const session of listResult.sessions) {
      if (session.status === 'DISCONNECTED' || session.status === 'FAILED') {
        sessionsToDelete.push(session)
        continue
      }
      if (session.status === 'READY' || session.status === 'AUTHENTICATED') {
        const statusResult = await getSessionStatus(botApiUrl, clientId, session.sessionId, apiKey)
        if (statusResult.success && statusResult.status) {
          const realStatus = statusResult.status.status
          if (realStatus !== 'READY' && realStatus !== 'AUTHENTICATED') {
            sessionsToDelete.push(session)
          }
        }
        continue
      }
      if (session.status === 'QR_CODE_PENDING' || session.status === 'CONNECTING') {
        const statusResult = await getSessionStatus(botApiUrl, clientId, session.sessionId, apiKey)
        if (statusResult.success && statusResult.status) {
          const realStatus = statusResult.status.status
          if (realStatus === 'DISCONNECTED' || realStatus === 'FAILED') {
            sessionsToDelete.push(session)
          }
        }
        continue
      }
      sessionsToDelete.push(session)
    }

    for (const session of sessionsToDelete) {
      const deleteResult = await deleteSession(botApiUrl, clientId, session.sessionId, apiKey)
      if (deleteResult.success) deleted++
      await new Promise((r) => setTimeout(r, 500))
    }

    if (deleted > 0) {
      const waitTime = Math.min(deleted * 1000, 10_000)
      await new Promise((r) => setTimeout(r, waitTime))
    }

    return { success: true, deleted }
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error)
    return { success: false, deleted: 0, error: msg }
  }
}
