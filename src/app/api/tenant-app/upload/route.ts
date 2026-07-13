import { NextRequest, NextResponse } from 'next/server'
import path from 'path'
import { getTenantAppAuthFromRequest } from '@/lib/tenant-app/bearer-auth'
import { getPathFor, getUrlFor, getMaxSize, getAllowedMimes } from '@/lib/uploads'

export async function POST(request: NextRequest) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const formData = await request.formData()
    const file = formData.get('file') as File | null
    const type = (formData.get('type') as string) || 'product'

    if (!file || !file.size) {
      return NextResponse.json({ error: 'Nenhum arquivo enviado' }, { status: 400 })
    }

    const allowed = getAllowedMimes()
    if (!allowed.includes(file.type)) {
      return NextResponse.json({ error: 'Tipo de arquivo não permitido.' }, { status: 400 })
    }
    if (file.size > getMaxSize()) {
      return NextResponse.json({ error: 'Arquivo muito grande. Máximo 12MB.' }, { status: 400 })
    }

    const ext = file.name.split('.').pop() || 'jpg'
    const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const filename = `${unique}.${ext}`
    const filePath = getPathFor(auth.tenantId, type, filename)

    const dir = path.dirname(filePath)
    const { writeFileSync, mkdirSync, existsSync } = await import('fs')
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true })

    const bytes = await file.arrayBuffer()
    writeFileSync(filePath, Buffer.from(bytes))

    const url = getUrlFor(auth.tenantId, type, filename)
    return NextResponse.json({ url, mimeType: file.type, name: file.name, size: file.size })
  } catch (error: unknown) {
    console.error('[POST /api/tenant-app/upload]', error)
    return NextResponse.json({ error: 'Erro ao enviar arquivo.' }, { status: 500 })
  }
}
