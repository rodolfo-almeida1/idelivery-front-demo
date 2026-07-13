/**
 * Busca impressoras na rede local do navegador (mesmo Wi‑Fi).
 * Não roda no servidor — a VPS não enxerga a LAN da loja.
 */

export type DiscoveredPrinter = {
  ip: string
  ports: number[]
  /** Ex.: "Porta 9100 (térmica)" */
  hint: string
}

const COMMON_LAST_OCTETS = [
  1, 2, 3, 10, 20, 50, 100, 101, 102, 103, 104, 105, 110, 120, 121, 150, 200, 254,
]

const PROBE_PORTS = [
  { port: 9100, label: 'térmica (9100)' },
  { port: 80, label: 'web (80)' },
  { port: 631, label: 'IPP (631)' },
]

function isPrivateIPv4(ip: string): boolean {
  const m = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(ip.trim())
  if (!m) return false
  const a = Number(m[1])
  const b = Number(m[2])
  const c = Number(m[3])
  const d = Number(m[4])
  if ([a, b, c, d].some((n) => Number.isNaN(n) || n < 0 || n > 255)) return false
  if (a === 10) return true
  if (a === 172 && b >= 16 && b <= 31) return true
  if (a === 192 && b === 168) return true
  return false
}

/** Obtém IPs locais prováveis via WebRTC (mesma máquina do lojista). */
export async function getLocalIPv4Hints(timeoutMs = 2500): Promise<string[]> {
  if (typeof window === 'undefined' || !window.RTCPeerConnection) {
    return []
  }

  return new Promise((resolve) => {
    const found = new Set<string>()
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
    })

    const finish = () => {
      try {
        pc.close()
      } catch {
        /* ignore */
      }
      resolve([...found])
    }

    const timer = window.setTimeout(finish, timeoutMs)

    pc.createDataChannel('discover')
    pc.onicecandidate = (ev) => {
      const cand = ev.candidate?.candidate
      if (!cand) return
      const m = /(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})/.exec(cand)
      if (m && isPrivateIPv4(m[1])) found.add(m[1])
    }

    pc.createOffer()
      .then((offer) => pc.setLocalDescription(offer))
      .catch(() => {
        window.clearTimeout(timer)
        finish()
      })

    pc.onicegatheringstatechange = () => {
      if (pc.iceGatheringState === 'complete') {
        window.clearTimeout(timer)
        finish()
      }
    }
  })
}

function subnetPrefixesFromIps(ips: string[]): string[] {
  const prefixes = new Set<string>()
  for (const ip of ips) {
    const parts = ip.split('.')
    if (parts.length === 4) prefixes.add(`${parts[0]}.${parts[1]}.${parts[2]}`)
  }
  if (prefixes.size === 0) {
    prefixes.add('192.168.1')
    prefixes.add('192.168.0')
  }
  return [...prefixes]
}

function hostsToScan(prefixes: string[]): string[] {
  const hosts = new Set<string>()
  for (const prefix of prefixes) {
    for (let i = 1; i <= 254; i++) {
      hosts.add(`${prefix}.${i}`)
    }
  }
  return [...hosts]
}

async function probeHostPort(ip: string, port: number, timeoutMs: number): Promise<boolean> {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), timeoutMs)
  try {
    await fetch(`http://${ip}:${port}/`, {
      method: 'GET',
      mode: 'no-cors',
      cache: 'no-store',
      signal: controller.signal,
    })
    return true
  } catch {
    return false
  } finally {
    window.clearTimeout(timer)
  }
}

async function probeIp(ip: string, timeoutMs: number): Promise<number[]> {
  const checks = await Promise.all(
    PROBE_PORTS.map(async ({ port }) => {
      const ok = await probeHostPort(ip, port, timeoutMs)
      return ok ? port : null
    })
  )
  return checks.filter((p): p is number => p != null)
}

async function runPool<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R | null>
): Promise<R[]> {
  const results: R[] = []
  let idx = 0

  async function runOne() {
    while (idx < items.length) {
      const i = idx++
      const r = await worker(items[i], i)
      if (r != null) results.push(r)
    }
  }

  const runners = Array.from({ length: Math.min(concurrency, items.length) }, () => runOne())
  await Promise.all(runners)
  return results
}

export type DiscoverPrintersOptions = {
  timeoutMs?: number
  concurrency?: number
  onProgress?: (done: number, total: number) => void
}

/**
 * Varre a rede local e retorna IPs que responderam em portas comuns de impressora.
 */
export async function discoverLocalPrinters(
  options?: DiscoverPrintersOptions
): Promise<DiscoveredPrinter[]> {
  const timeoutMs = options?.timeoutMs ?? 450
  const concurrency = options?.concurrency ?? 36
  const localIps = await getLocalIPv4Hints()
  const prefixes = subnetPrefixesFromIps(localIps)

  const priorityHosts = new Set<string>()
  for (const prefix of prefixes) {
    for (const last of COMMON_LAST_OCTETS) {
      priorityHosts.add(`${prefix}.${last}`)
    }
  }

  const allHosts = hostsToScan(prefixes)
  const restHosts = allHosts.filter((h) => !priorityHosts.has(h))
  const orderedHosts = [...priorityHosts, ...restHosts]
  const total = orderedHosts.length
  let done = 0

  const byIp = new Map<string, number[]>()

  await runPool(orderedHosts, concurrency, async (ip) => {
    const ports = await probeIp(ip, timeoutMs)
    done += 1
    options?.onProgress?.(done, total)
    if (ports.length > 0) byIp.set(ip, ports)
    return null
  })

  const list = [...byIp.entries()].map(([ip, ports]) => {
    const has9100 = ports.includes(9100)
    const hint = has9100
      ? 'Impressora térmica (porta 9100)'
      : ports.includes(631)
        ? 'Serviço de impressão (631)'
        : 'Dispositivo na rede (80)'
    return { ip, ports, hint }
  })

  list.sort((a, b) => {
    const a9100 = a.ports.includes(9100) ? 0 : 1
    const b9100 = b.ports.includes(9100) ? 0 : 1
    if (a9100 !== b9100) return a9100 - b9100
    return a.ip.localeCompare(b.ip, undefined, { numeric: true })
  })

  return list
}
