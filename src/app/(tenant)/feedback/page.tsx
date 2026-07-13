import { getCurrentSession } from '@/lib/auth/config'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma/client'
import { TenantFeedbackClient } from '@/components/tenant/TenantFeedbackClient'

export default async function TenantFeedbackPage() {
  const session = await getCurrentSession()
  if (!session?.user?.tenantId) {
    redirect('/login')
  }

  const tenantId = session.user.tenantId

  const rows = await prisma.tenantAppFeedback.findMany({
    where: { tenantId },
    orderBy: { createdAt: 'desc' },
    take: 30,
    select: {
      id: true,
      kind: true,
      title: true,
      body: true,
      pageUrl: true,
      status: true,
      tenantReply: true,
      createdAt: true,
    },
  })

  const initialItems = rows.map((i) => ({
    ...i,
    createdAt: i.createdAt.toISOString(),
  }))

  return <TenantFeedbackClient key={initialItems.map((i) => i.id).join('|')} initialItems={initialItems} />
}
