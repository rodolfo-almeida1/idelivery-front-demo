import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithEffectiveTenant } from '@/lib/auth/impersonation'
import { applyTenantIntakeData } from '@/lib/trial-activation/apply-tenant-intake-data'
import { parseOperationalIntake, cleanStr } from '@/lib/trial-activation/parse-intake-payload'
import { isValidTrialIntakeSessionId } from '@/lib/uploads/trial-intake'
import { rateLimiter } from '@/lib/security/rate-limiter'

function getRequestIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for') || ''
  const first = forwarded.split(',')[0]?.trim()
  return first || req.headers.get('x-real-ip') || 'unknown'
}

export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithEffectiveTenant()
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Faça login para continuar.' }, { status: 401 })
    }

    const ip = getRequestIp(request)
    const rl = rateLimiter.check(`trial-complete-intake:${tenantId}:${ip}`, { windowMs: 60_000, max: 10 })
    if (!rl.allowed) {
      return NextResponse.json({ error: 'Muitas tentativas. Aguarde um minuto.' }, { status: 429 })
    }

    const body = await request.json().catch(() => ({})) as Record<string, unknown>
    const operational = parseOperationalIntake(body)

    const logoStaging = (() => {
      const sessionId = cleanStr(body.logoUploadSessionId, 64)
      const filename = cleanStr(body.logoFilename, 120)
      if (!sessionId || !filename || !isValidTrialIntakeSessionId(sessionId)) return undefined
      return { sessionId, filename }
    })()

    await applyTenantIntakeData(tenantId, {
      ...operational,
      logoStaging,
      logoUrl: operational.logoUrl,
      phone: cleanStr(body.phone, 30) || undefined,
    })

    void import('@/lib/trial-activation/run-trial-menu-provisioning')
      .then(({ runTrialMenuProvisioning }) => runTrialMenuProvisioning({ tenantId, menu: operational.menu }))
      .catch((err) => console.error('[complete-intake] menu job:', err))

    return NextResponse.json({
      success: true,
      message: 'Dados salvos! Continue o onboarding para finalizar sua loja.',
      redirectTo: '/onboarding?intake=done',
    })
  } catch (error: any) {
    console.error('[trial-activation/complete-intake]', error)
    return NextResponse.json({ error: error?.message || 'Erro ao salvar dados.' }, { status: 500 })
  }
}
