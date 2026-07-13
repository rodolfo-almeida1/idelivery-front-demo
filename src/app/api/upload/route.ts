import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import path from 'path'
import {
  getPathFor,
  getUrlFor,
  ensureDir,
  getMaxSize,
  resolveUploadMime,
} from '@/lib/uploads'

export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const formData = await request.formData()
    const file = formData.get('file') as File | null
    const type = (formData.get('type') as string) || 'product'
    if (!file || !file.size) {
      return NextResponse.json(
        { error: 'Nenhum arquivo enviado' },
        { status: 400 }
      )
    }

    const mime = resolveUploadMime({ type: file.type, name: file.name })
    if (!mime) {
      return NextResponse.json(
        { error: 'Tipo de arquivo não permitido. Use JPEG, PNG, GIF, WebP ou HEIC.' },
        { status: 400 }
      )
    }
    if (file.size > getMaxSize()) {
      return NextResponse.json(
        { error: 'Arquivo muito grande. Máximo 12MB.' },
        { status: 400 }
      )
    }

    const ext = file.name.split('.').pop() || 'jpg'
    const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const filename = `${unique}.${ext}`
    const filePath = getPathFor(tenantId, type, filename)
    ensureDir(filePath)

    const bytes = await file.arrayBuffer()
    const buffer = Buffer.from(bytes)
    const { writeFileSync, mkdirSync, existsSync } = await import('fs')
    
    const dir = path.dirname(filePath)
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true })
    }
    
    writeFileSync(filePath, buffer)

    const url = getUrlFor(tenantId, type, filename)
    return NextResponse.json({ url, mimeType: mime, name: file.name, size: file.size })
  } catch (error) {
    console.error('Upload error:', error)
    const message = error instanceof Error ? error.message : 'Erro ao enviar arquivo. Tente novamente.'
    return NextResponse.json(
      {
        error:
          process.env.NODE_ENV === 'development'
            ? message
            : 'Erro ao enviar arquivo. Tente novamente.',
      },
      { status: 500 }
    )
  }
}
