import { NextRequest, NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import { getTrialIntakePath, isValidTrialIntakeSessionId, type TrialIntakeFileKind } from '@/lib/uploads/trial-intake'
import { getUploadDir } from '@/lib/uploads'

const SAFE_FILENAME = /^[a-zA-Z0-9._-]+$/

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ sessionId: string; kind: string; filename: string }> }
) {
  try {
    const { sessionId, kind, filename } = await context.params
    if (!isValidTrialIntakeSessionId(sessionId) || !SAFE_FILENAME.test(filename)) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }
    if (kind !== 'logo' && kind !== 'menu') {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }

    const filePath = getTrialIntakePath(sessionId, kind as TrialIntakeFileKind, filename)
    const base = path.resolve(getUploadDir())
    const resolved = path.resolve(filePath)
    if (!resolved.startsWith(base)) {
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
      '.pdf': 'application/pdf',
    }
    const contentType = mime[ext] || 'application/octet-stream'
    return new NextResponse(buf, {
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'private, max-age=3600',
      },
    })
  } catch {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }
}
