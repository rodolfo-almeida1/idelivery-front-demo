/** Cliente web: integração com o Assistente Windows de impressão. */
import type { EnqueuePrintJobInput } from '@/lib/print-assistant/job-types'

export async function fetchPrintAssistantActive(): Promise<{
  enabled: boolean
  online: boolean
}> {
  try {
    const res = await fetch('/api/print-assistant/status', { cache: 'no-store' })
    if (!res.ok) return { enabled: false, online: false }
    const data = (await res.json()) as { enabled?: boolean; online?: boolean }
    return {
      enabled: data.enabled === true,
      online: data.online === true,
    }
  } catch {
    return { enabled: false, online: false }
  }
}

export async function isPrintAssistantHandlingJobs(
  printAssistantEnabled?: boolean | null
): Promise<boolean> {
  if (printAssistantEnabled === false) return false
  const { enabled, online } = await fetchPrintAssistantActive()
  return enabled && online
}

/** Enfileira impressão no servidor para o Assistente Windows processar. */
export async function enqueuePrintAssistantJob(
  input: EnqueuePrintJobInput
): Promise<{ ok: boolean; jobId?: string; created?: boolean }> {
  try {
    const res = await fetch('/api/print-assistant/enqueue', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    })
    const data = (await res.json()) as {
      ok?: boolean
      jobId?: string
      created?: boolean
      error?: string
    }
    if (!res.ok) {
      console.warn('[enqueuePrintAssistantJob]', data.error)
      return { ok: false }
    }
    return { ok: true, jobId: data.jobId, created: data.created }
  } catch (e) {
    console.warn('[enqueuePrintAssistantJob]', e)
    return { ok: false }
  }
}
