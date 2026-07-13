import { NextRequest, NextResponse } from 'next/server'
import { rateLimiter } from '@/lib/security/rate-limiter'
import { ensureDir, getAllowedMimes, getMaxSize } from '@/lib/uploads'
import {
  getTrialIntakePath,
  getTrialIntakePublicUrl,
  isValidTrialIntakeSessionId,
  type TrialIntakeFileKind,
} from '@/lib/uploads/trial-intake'

const IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp']

function getRequestIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for') || ''
  const first = forwarded.split(',')[0]?.trim()
  return first || req.headers.get('x-real-ip') || 'unknown'
}

export async function POST(request: NextRequest) {
  try {
    const ip = getRequestIp(request)
    const rl = rateLimiter.check(`trial-intake-upload:${ip}`, { windowMs: 60_000, max: 20 })
    if (!rl.allowed) {
      return NextResponse.json({ error: 'Muitas tentativas. Aguarde um minuto.' }, { status: 429 })
    }

    const formData = await request.formData()
    const file = formData.get('file') as File | null
    const sessionId = String(formData.get('sessionId') || '').trim()
    const kind = String(formData.get('kind') || 'logo').trim() as TrialIntakeFileKind

    if (!isValidTrialIntakeSessionId(sessionId)) {
      return NextResponse.json({ error: 'Sessão de upload inválida. Recarregue a página.' }, { status: 400 })
    }
    if (kind !== 'logo' && kind !== 'menu') {
      return NextResponse.json({ error: 'Tipo de upload inválido.' }, { status: 400 })
    }
    if (!file?.size) {
      return NextResponse.json({ error: 'Nenhum arquivo enviado.' }, { status: 400 })
    }

    const allowed = kind === 'logo' ? IMAGE_MIMES : getAllowedMimes()
    if (!allowed.includes(file.type)) {
      return NextResponse.json(
        { error: kind === 'logo' ? 'Use PNG, JPG ou WebP para a logo.' : 'Tipo de arquivo não permitido.' },
        { status: 400 }
      )
    }
    if (file.size > getMaxSize()) {
      return NextResponse.json({ error: 'Arquivo muito grande. Máximo 12MB.' }, { status: 400 })
    }

    const ext = file.name.split('.').pop() || (kind === 'logo' ? 'jpg' : 'bin')
    const filename = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`
    const filePath = getTrialIntakePath(sessionId, kind, filename)
    ensureDir(filePath)

    const buffer = Buffer.from(await file.arrayBuffer())
    const { writeFileSync } = await import('fs')
    writeFileSync(filePath, buffer)

    const url = getTrialIntakePublicUrl(sessionId, kind, filename)
    return NextResponse.json({
      url,
      sessionId,
      kind,
      filename,
      mimeType: file.type,
      name: file.name,
      size: file.size,
    })
  } catch (error: any) {
    console.error('[trial-activation/upload]', error)
    return NextResponse.json({ error: error?.message || 'Erro ao enviar arquivo.' }, { status: 500 })
  }
}
