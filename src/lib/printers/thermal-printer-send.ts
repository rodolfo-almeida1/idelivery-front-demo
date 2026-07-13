import net from 'node:net'
import { looksLikeHtmlPayload, stringToThermalWire, type ThermalPrintOptions } from './thermal-receipt-format'

export async function sendToThermalPrinter(
  content: string | Buffer,
  options: ThermalPrintOptions
): Promise<{ success: boolean; error?: string }> {
  const printerIP = String(options.printerIP ?? '').trim()
  const printerPort = options.printerPort ?? 9100

  if (!Buffer.isBuffer(content) && looksLikeHtmlPayload(String(content))) {
    return {
      success: false,
      error:
        'Conteúdo HTML não pode ser enviado à impressora de rede. Use impressão pelo navegador ou corrija a configuração do IP.',
    }
  }

  const payload: Buffer = Buffer.isBuffer(content)
    ? content
    : stringToThermalWire(typeof content === 'string' ? content : String(content))

  try {
    const normalizedIP = printerIP
      .replace(/^https?:\/\//i, '')
      .replace(/\/.*$/, '')

    if (!normalizedIP) {
      throw new Error('IP da impressora inválido')
    }

    await new Promise<void>((resolve, reject) => {
      const socket = new net.Socket()
      let finished = false

      const finish = (err?: Error) => {
        if (finished) return
        finished = true
        socket.removeAllListeners()
        socket.destroy()
        if (err) reject(err)
        else resolve()
      }

      socket.setTimeout(5000)
      socket.once('timeout', () => finish(new Error('Timeout ao conectar na impressora')))
      socket.once('error', (err) => finish(err))
      socket.connect(printerPort, normalizedIP, () => {
        socket.write(payload, (err) => {
          if (err) {
            finish(err)
            return
          }
          socket.end(() => finish())
        })
      })
    })

    return { success: true }
  } catch (error: unknown) {
    try {
      const normalizedIP = printerIP
        .replace(/^https?:\/\//i, '')
        .replace(/\/.*$/, '')
      const response = await fetch(`http://${normalizedIP}:${printerPort}/print`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/octet-stream',
        },
        body: new Uint8Array(payload),
      })

      if (response.ok) {
        return { success: true }
      }
    } catch {
      // Ignora erro do fallback e devolve mensagem original.
    }

    console.error('Erro ao enviar para impressora:', error)
    const message = error instanceof Error ? error.message : 'Erro ao conectar com a impressora'
    return {
      success: false,
      error: message,
    }
  }
}
