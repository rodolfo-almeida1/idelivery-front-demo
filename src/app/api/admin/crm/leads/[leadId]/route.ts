import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth/options'
import { prisma } from '@/lib/prisma/client'

async function ensureSuperAdmin() {
  const session = await getServerSession(authOptions)
  if (!session || session.user.role !== 'SUPER_ADMIN') return null
  return session
}

const ALLOWED_STATUS = new Set(['NEW', 'CONTACTED', 'QUALIFIED', 'MEETING', 'PROPOSAL', 'WON', 'LOST'])

export async function PATCH(
  request: NextRequest,
  { params }: { params: { leadId: string } }
) {
  const session = await ensureSuperAdmin()
  if (!session) return NextResponse.json({ error: 'Nao autorizado' }, { status: 401 })

  const body = await request.json().catch(() => ({}))

  const status = typeof body.status === 'string' ? body.status.trim().toUpperCase() : null
  if (status && !ALLOWED_STATUS.has(status)) {
    return NextResponse.json({ error: 'Status invalido.' }, { status: 400 })
  }

  const internalNotes =
    typeof body.internalNotes === 'string' ? body.internalNotes.trim().slice(0, 5000) : undefined

  const assignedToUserId =
    typeof body.assignedToUserId === 'string' ? body.assignedToUserId.trim() || null : undefined

  const nextFollowUpAt =
    typeof body.nextFollowUpAt === 'string' && body.nextFollowUpAt
      ? new Date(body.nextFollowUpAt)
      : body.nextFollowUpAt === null
        ? null
        : undefined

  if (nextFollowUpAt instanceof Date && Number.isNaN(nextFollowUpAt.getTime())) {
    return NextResponse.json({ error: 'Data de follow-up invalida.' }, { status: 400 })
  }

  const data: Record<string, unknown> = {}
  if (status) data.status = status
  if (typeof internalNotes === 'string') data.internalNotes = internalNotes || null
  if (assignedToUserId !== undefined) data.assignedToUserId = assignedToUserId
  if (nextFollowUpAt !== undefined) data.nextFollowUpAt = nextFollowUpAt
  if (status === 'CONTACTED' || status === 'QUALIFIED' || status === 'MEETING' || status === 'PROPOSAL') {
    data.lastContactAt = new Date()
  }

  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: 'Nenhuma alteracao enviada.' }, { status: 400 })
  }

  const updated = await (prisma as any).marketingLead.update({
    where: { id: params.leadId },
    data,
    select: {
      id: true,
      status: true,
      assignedToUserId: true,
      nextFollowUpAt: true,
      updatedAt: true,
    },
  })

  return NextResponse.json({ success: true, lead: updated })
}
