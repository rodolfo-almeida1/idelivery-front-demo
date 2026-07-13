import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth/options'
import { runSalesOnboardingAutomation } from '@/lib/marketing/sales-onboarding'

async function ensureSuperAdmin() {
  const session = await getServerSession(authOptions)
  if (!session || session.user.role !== 'SUPER_ADMIN') return null
  return session
}

export async function POST(request: NextRequest) {
  const session = await ensureSuperAdmin()
  if (!session) return NextResponse.json({ error: 'Nao autorizado' }, { status: 401 })

  const body = await request.json().catch(() => ({}))
  const limitRaw = Number(body.limit)
  const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(200, Math.round(limitRaw))) : 80
  const dryRun = Boolean(body.dryRun)

  const result = await runSalesOnboardingAutomation({ limit, dryRun })
  return NextResponse.json(result)
}
