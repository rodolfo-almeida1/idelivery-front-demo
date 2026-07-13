import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { getSessionWithTenant } from '@/lib/auth/impersonation'

export async function GET(request: NextRequest) {
  const { tenantId } = await getSessionWithTenant(request)
  if (!tenantId) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

  const stations = await prisma.prepStation.findMany({
    where: { tenantId },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
  })
  return NextResponse.json(stations)
}

export async function POST(request: NextRequest) {
  const { tenantId } = await getSessionWithTenant(request)
  if (!tenantId) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

  const body = await request.json().catch(() => ({}))
  const { slug, name, color, icon, sortOrder, kdsEnabled, printerEnabled, printerIp, printerPort, printerPaperWidth, garcomCanSend, qrAutoSend } = body

  if (!slug || typeof slug !== 'string' || !/^[a-z0-9-]+$/.test(slug)) {
    return NextResponse.json({ error: 'Slug inválido (use letras minúsculas, números e hífen)' }, { status: 400 })
  }
  if (!name || typeof name !== 'string' || name.trim().length < 2) {
    return NextResponse.json({ error: 'Nome obrigatório (mín. 2 caracteres)' }, { status: 400 })
  }

  const existing = await prisma.prepStation.findUnique({ where: { tenantId_slug: { tenantId, slug } } })
  if (existing) return NextResponse.json({ error: 'Já existe uma estação com este slug' }, { status: 409 })

  const count = await prisma.prepStation.count({ where: { tenantId } })
  const station = await prisma.prepStation.create({
    data: {
      tenantId,
      slug: slug.toLowerCase().trim(),
      name: name.trim(),
      color: typeof color === 'string' ? color : '#7c3aed',
      icon: typeof icon === 'string' ? icon || null : null,
      sortOrder: typeof sortOrder === 'number' ? sortOrder : count,
      kdsEnabled: kdsEnabled !== false,
      printerEnabled: Boolean(printerEnabled),
      printerIp: typeof printerIp === 'string' ? printerIp.trim() || null : null,
      printerPort: typeof printerPort === 'number' ? printerPort : null,
      printerPaperWidth: typeof printerPaperWidth === 'number' ? printerPaperWidth : 80,
      garcomCanSend: garcomCanSend !== false,
      qrAutoSend: Boolean(qrAutoSend),
    },
  })
  return NextResponse.json(station, { status: 201 })
}
