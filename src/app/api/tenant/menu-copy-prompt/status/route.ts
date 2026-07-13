import { NextResponse } from 'next/server'
import { UserRole } from '@prisma/client'
import { getSessionWithEffectiveTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'

export async function GET() {
  try {
    const { session, tenantId } = await getSessionWithEffectiveTenant()
    if (!session?.user?.id || !tenantId) {
      return NextResponse.json({ show: false })
    }

    if (session.user.role !== UserRole.TENANT_OWNER) {
      return NextResponse.json({ show: false })
    }

    const user = await prisma.user.findFirst({
      where: { id: session.user.id, tenantId },
      select: { menuCopyPromptDismissedAt: true },
    })

    if (user?.menuCopyPromptDismissedAt) {
      return NextResponse.json({ show: false, dismissed: true })
    }

    const [productCount, tenant] = await Promise.all([
      prisma.product.count({ where: { tenantId } }),
      prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { onboardingCompleted: true },
      }),
    ])

    const show = Boolean(tenant?.onboardingCompleted) && productCount === 0

    return NextResponse.json({
      show,
      productCount,
      dismissed: false,
    })
  } catch (e) {
    console.error('[menu-copy-prompt/status]', e)
    return NextResponse.json({ show: false })
  }
}
