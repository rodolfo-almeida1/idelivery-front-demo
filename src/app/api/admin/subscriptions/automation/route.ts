import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth/options'
import { runSubscriptionLifecycleAutomation } from '@/lib/subscriptions/lifecycle-automation'

async function ensureSuperAdmin() {
  const session = await getServerSession(authOptions)
  if (!session || session.user.role !== 'SUPER_ADMIN') return null
  return session
}

export async function POST(request: NextRequest) {
  const session = await ensureSuperAdmin()
  if (!session) return NextResponse.json({ error: 'Nao autorizado' }, { status: 401 })

  const body = await request.json().catch(() => ({}))
  const graceDaysRaw = Number(body.graceDays)
  const graceDays = Number.isFinite(graceDaysRaw) ? graceDaysRaw : 3
  const limitRaw = Number(body.limit)
  const limit = Number.isFinite(limitRaw) ? limitRaw : 200
  const dryRun = Boolean(body.dryRun)

  const result = await runSubscriptionLifecycleAutomation({
    graceDays,
    limit,
    dryRun,
  })

  return NextResponse.json(result)
}
