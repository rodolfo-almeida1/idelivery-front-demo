import { NextRequest, NextResponse } from 'next/server'
import path from 'path'
import fs from 'fs'
import { getUploadDir } from '@/lib/uploads'

const SAFE = /^[a-zA-Z0-9._-]+$/

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ path?: string[] }> }
) {
  try {
    const p = (await params).path
    if (!p || p.length < 3) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }
    const [tenantId, type, filename] = p
    if (!tenantId || !type || !filename || p.length !== 3 || !SAFE.test(tenantId) || !SAFE.test(type) || !SAFE.test(filename)) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }
    const base = getUploadDir()
    const filePath = path.join(base, tenantId, type, filename)
    const resolved = path.resolve(filePath)
    if (!resolved.startsWith(path.resolve(base))) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }
    const buf = fs.readFileSync(resolved)
    const ext = path.extname(filename).toLowerCase()
    const mime: Record<string, string> = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.gif': 'image/gif',
      '.webp': 'image/webp',
      '.heic': 'image/heic',
      '.heif': 'image/heif',
    }
    const contentType = mime[ext] || 'application/octet-stream'
    return new NextResponse(buf, {
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    })
  } catch {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }
}
