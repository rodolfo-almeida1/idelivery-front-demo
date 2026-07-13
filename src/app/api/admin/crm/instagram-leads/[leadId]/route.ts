import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth/options'
import { prisma } from '@/lib/prisma/client'

async function ensureSuperAdmin() {
  const session = await getServerSession(authOptions)
  if (!session || session.user.role !== 'SUPER_ADMIN') return null
  return session
}

const ALLOWED_STATUS = new Set(['NEW', 'CONTACTED', 'QUALIFIED', 'HUMAN_ASSIGNED', 'CLOSED', 'OPTOUT'])

export async function PATCH(
  request: NextRequest,
  { params }: { params: { leadId: string } }
) {
  const session = await ensureSuperAdmin()
  if (!session) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

  const body = await request.json().catch(() => ({}))

  const status = typeof body.status === 'string' ? body.status.trim().toUpperCase() : null
  if (status && !ALLOWED_STATUS.has(status)) {
    return NextResponse.json({ error: 'Status inválido.' }, { status: 400 })
  }

  const internalNotes =
    typeof body.internalNotes === 'string' ? body.internalNotes.trim().slice(0, 5000) : undefined

  const nextFollowUpAt =
    typeof body.nextFollowUpAt === 'string' && body.nextFollowUpAt
      ? new Date(body.nextFollowUpAt)
      : body.nextFollowUpAt === null
        ? null
        : undefined

  if (nextFollowUpAt instanceof Date && Number.isNaN(nextFollowUpAt.getTime())) {
    return NextResponse.json({ error: 'Data de follow-up inválida.' }, { status: 400 })
  }

  const data: Record<string, unknown> = {}
  if (status) data.status = status
  if (typeof internalNotes === 'string') data.internalNotes = internalNotes || null
  if (nextFollowUpAt !== undefined) data.nextFollowUpAt = nextFollowUpAt
  if (status === 'HUMAN_ASSIGNED' || status === 'QUALIFIED') data.lastContactAt = new Date()

  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: 'Nenhuma alteração enviada.' }, { status: 400 })
  }

  const updated = await (prisma as any).instagramLead.update({
    where: { id: params.leadId },
    data,
    select: { id: true, status: true, internalNotes: true, nextFollowUpAt: true, updatedAt: true },
  })

  if (status && updated.id) {
    await (prisma as any).instagramConversation.updateMany({
      where: { leadId: params.leadId },
      data: {
        status: status === 'HUMAN_ASSIGNED' ? 'HUMAN_ASSIGNED' : status === 'OPTOUT' ? 'OPTOUT' : status === 'CLOSED' ? 'CLOSED' : undefined,
      },
    })
  }

  return NextResponse.json({ success: true, lead: updated })
}
