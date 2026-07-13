/**
 * Alertas sonoros do painel do lojista (Web Audio API).
 * Apenas o WAV em /public/sounds — sem síntese antiga misturada.
 * Chegada de pedido: toca no máximo 3 s e para.
 * Fila leve: em pico de pedidos, os apitos tocam em sequência (não se “engolem”).
 */

/** Alerta pipipi (despertador), pico máximo 16-bit. */
export const ORDER_ALERT_WAV_PATH = '/sounds/pedido-despertador-pipipi-MUITO-ALTO.wav'

/** Duração do alerta de novo pedido (e lembrete): só este trecho do WAV. */
export const ORDER_ARRIVAL_ALERT_CLIP_SECONDS = 3

let wavDecodePromise: Promise<AudioBuffer> | null = null
let activeAlertSource: AudioBufferSourceNode | null = null

function loadOrderAlertWav(ctx: AudioContext): Promise<AudioBuffer> {
  if (!wavDecodePromise) {
    wavDecodePromise = fetch(ORDER_ALERT_WAV_PATH)
      .then((res) => {
        if (!res.ok) throw new Error(`Falha ao carregar ${ORDER_ALERT_WAV_PATH}: ${res.status}`)
        return res.arrayBuffer()
      })
      .then((raw) => ctx.decodeAudioData(raw))
  }
  return wavDecodePromise
}

function stopCurrentAlertSource() {
  if (!activeAlertSource) return
  try {
    activeAlertSource.stop(0)
  } catch {
    /* já parado */
  }
  activeAlertSource = null
}

type QueueItem = { ctx: AudioContext; userBoost: number; clipSeconds: number; resolve: (ms: number) => void }

const playQueue: QueueItem[] = []
let draining = false
const BETWEEN_BEEPS_MS = 320

async function drainPlayQueue() {
  if (draining) return
  draining = true
  while (playQueue.length) {
    const item = playQueue.shift()!
    try {
      const ms = await playOrderAlertWavClipNow(item.ctx, item.userBoost, item.clipSeconds)
      item.resolve(ms)
    } catch {
      item.resolve(0)
    }
    if (playQueue.length) await new Promise((r) => setTimeout(r, BETWEEN_BEEPS_MS))
  }
  draining = false
}

/**
 * Toca só os primeiros `clipSeconds` do WAV (um fluxo por vez; pedidos em rajada enfileiram).
 */
async function playOrderAlertWavClipNow(
  ctx: AudioContext,
  userBoost: number,
  clipSeconds: number
): Promise<number> {
  const boost = Math.max(1, Math.min(4, Number(userBoost) || 1))
  const buffer = await loadOrderAlertWav(ctx)
  const dur = Math.min(clipSeconds, buffer.duration)

  stopCurrentAlertSource()

  const src = ctx.createBufferSource()
  const gain = ctx.createGain()
  gain.gain.value = boost
  src.buffer = buffer
  src.connect(gain)
  gain.connect(ctx.destination)

  activeAlertSource = src
  src.onended = () => {
    if (activeAlertSource === src) activeAlertSource = null
  }

  src.start(ctx.currentTime, 0, dur)
  return Math.ceil(dur * 1000) + 150
}

function enqueueClip(ctx: AudioContext, userBoost: number, clipSeconds: number): Promise<number> {
  return new Promise((resolve) => {
    playQueue.push({ ctx, userBoost, clipSeconds, resolve })
    void drainPlayQueue()
  })
}

/** Prévia ao ajustar volume (trecho curto do mesmo arquivo). */
export async function playOrderAlertPreview(ctx: AudioContext): Promise<number> {
  return enqueueClip(ctx, 1, Math.min(2, ORDER_ARRIVAL_ALERT_CLIP_SECONDS))
}

/**
 * Pedido novo em análise: só o WAV, máximo ORDER_ARRIVAL_ALERT_CLIP_SECONDS.
 */
export async function playNewOrderArrivalAlert(ctx: AudioContext, userBoost = 1): Promise<number> {
  return enqueueClip(ctx, userBoost, ORDER_ARRIVAL_ALERT_CLIP_SECONDS)
}

/**
 * Lembrete (pedido ainda em análise): mesmo som, mesma duração — sem oscilador antigo.
 */
export async function playAnalysisReminderAlert(ctx: AudioContext, userBoost = 1): Promise<number> {
  return enqueueClip(ctx, userBoost, ORDER_ARRIVAL_ALERT_CLIP_SECONDS)
}
