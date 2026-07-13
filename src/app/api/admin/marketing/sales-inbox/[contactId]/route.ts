import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth/options'
import { prisma } from '@/lib/prisma/client'

async function ensureSuperAdmin() {
  const session = await getServerSession(authOptions)
  if (!session || session.user.role !== 'SUPER_ADMIN') return null
  return session
}

const ALLOWED_STATUS = new Set([
  'PENDING',
  'SENT',
  'FAILED',
  'REPLIED',
  'HUMAN_ASSIGNED',
  'OPTOUT',
])

export async function PATCH(
  request: NextRequest,
  { params }: { params: { contactId: string } }
) {
  const session = await ensureSuperAdmin()
  if (!session) return NextResponse.json({ error: 'Nao autorizado' }, { status: 401 })

  const body = await request.json().catch(() => ({}))
  const status = typeof body.status === 'string' ? body.status : null
  const internalNotes =
    typeof body.internalNotes === 'string' ? body.internalNotes.trim().slice(0, 3000) : undefined

  if (status && !ALLOWED_STATUS.has(status)) {
    return NextResponse.json({ error: 'Status invalido.' }, { status: 400 })
  }

  const data: Record<string, unknown> = {}
  if (status) data.status = status
  if (typeof internalNotes === 'string') data.internalNotes = internalNotes || null
  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: 'Nenhuma alteracao enviada.' }, { status: 400 })
  }

  const updated = await (prisma as any).salesOnboardingContact.update({
    where: { id: params.contactId },
    data,
    select: {
      id: true,
      status: true,
      internalNotes: true,
      updatedAt: true,
    },
  })

  return NextResponse.json({ success: true, contact: updated })
}
