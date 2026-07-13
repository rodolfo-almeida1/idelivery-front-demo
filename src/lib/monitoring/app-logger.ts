type LogLevel = 'info' | 'warn' | 'error'

type LogPayload = Record<string, unknown>

function serializeError(error: unknown) {
  if (error instanceof Error) {
    return {
      name: error.name,
      message: error.message,
      stack: error.stack,
    }
  }
  return { message: String(error) }
}

export function logEvent(level: LogLevel, event: string, payload: LogPayload = {}) {
  const entry = {
    ts: new Date().toISOString(),
    level,
    event,
    ...payload,
  }
  const txt = JSON.stringify(entry)
  if (level === 'error') {
    console.error(txt)
    return
  }
  if (level === 'warn') {
    console.warn(txt)
    return
  }
  console.log(txt)
}

export function logError(event: string, error: unknown, payload: LogPayload = {}) {
  logEvent('error', event, {
    ...payload,
    error: serializeError(error),
  })
}
