import { NextResponse } from 'next/server'
import { UserRole } from '@prisma/client'
import { getSessionWithEffectiveTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'

export async function POST() {
  try {
    const { session, tenantId } = await getSessionWithEffectiveTenant()
    if (!session?.user?.id || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }
    if (session.user.role !== UserRole.TENANT_OWNER && session.user.role !== UserRole.TENANT_STAFF) {
      return NextResponse.json({ error: 'Sem permissão.' }, { status: 403 })
    }

    await prisma.user.updateMany({
      where: {
        id: session.user.id,
        tenantId,
        role: { in: [UserRole.TENANT_OWNER, UserRole.TENANT_STAFF] },
      },
      data: { panelOnboardingTourDismissedAt: new Date() },
    })

    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('[panel-tour/dismiss]', e)
    return NextResponse.json({ error: 'Erro ao salvar.' }, { status: 500 })
  }
}
