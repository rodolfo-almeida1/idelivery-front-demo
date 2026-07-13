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
    if (session.user.role !== UserRole.TENANT_OWNER) {
      return NextResponse.json({ error: 'Apenas o dono da loja pode dispensar este aviso.' }, { status: 403 })
    }

    await prisma.user.updateMany({
      where: {
        id: session.user.id,
        tenantId,
        role: UserRole.TENANT_OWNER,
      },
      data: { trialWelcomeBannerDismissedAt: new Date() },
    })

    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('[trial-welcome-banner/dismiss]', e)
    return NextResponse.json({ error: 'Erro ao salvar.' }, { status: 500 })
  }
}
