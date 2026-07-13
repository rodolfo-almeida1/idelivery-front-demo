import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { getSessionWithTenant } from '@/lib/auth/impersonation'

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { tenantId } = await getSessionWithTenant(request)
  if (!tenantId) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

  const { slug } = await params
  const body = await request.json().catch(() => ({}))

  const station = await prisma.prepStation.findUnique({
    where: { tenantId_slug: { tenantId, slug } },
  })
  if (!station) return NextResponse.json({ error: 'Estação não encontrada' }, { status: 404 })

  const allowed = [
    'name', 'color', 'icon', 'isActive', 'sortOrder',
    'kdsEnabled', 'printerEnabled', 'printerIp', 'printerPort', 'printerPaperWidth',
    'garcomCanSend', 'qrAutoSend',
  ] as const

  const data: Record<string, unknown> = {}
  for (const key of allowed) {
    if (key in body) data[key] = body[key]
  }
  if (typeof data.name === 'string') data.name = (data.name as string).trim()
  if (typeof data.printerIp === 'string') data.printerIp = (data.printerIp as string).trim() || null
  if (typeof data.icon === 'string') data.icon = (data.icon as string).trim() || null

  const updated = await prisma.prepStation.update({
    where: { tenantId_slug: { tenantId, slug } },
    data: { ...data, updatedAt: new Date() },
  })
  return NextResponse.json(updated)
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { tenantId } = await getSessionWithTenant(request)
  if (!tenantId) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

  const { slug } = await params

  const station = await prisma.prepStation.findUnique({
    where: { tenantId_slug: { tenantId, slug } },
  })
  if (!station) return NextResponse.json({ error: 'Estação não encontrada' }, { status: 404 })

  await prisma.prepStation.delete({ where: { tenantId_slug: { tenantId, slug } } })
  return NextResponse.json({ ok: true })
}
