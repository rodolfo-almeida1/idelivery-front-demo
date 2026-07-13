import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth/options'
import {
  getMasterAlertsIntegration,
  saveMasterAlertsIntegration,
} from '@/lib/admin/master-alerts-integration'
import {
  getSalesWhatsAppIntegration,
  withSalesWhatsAppDefaults,
} from '@/lib/marketing/sales-whatsapp'

async function ensureSuperAdmin() {
  const session = await getServerSession(authOptions)
  if (!session || session.user.role !== 'SUPER_ADMIN') return null
  return session
}

export async function GET() {
  const session = await ensureSuperAdmin()
  if (!session) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

  const [alerts, sales] = await Promise.all([
    getMasterAlertsIntegration(),
    withSalesWhatsAppDefaults(await getSalesWhatsAppIntegration()),
  ])

  return NextResponse.json({
    withdrawalWhatsAppEnabled: alerts.withdrawalWhatsAppEnabled,
    withdrawalWhatsAppPhone: alerts.withdrawalWhatsAppPhone,
    salesWhatsAppEnabled: sales.enabled,
    salesWhatsAppConnected:
      sales.enabled &&
      Boolean(sales.clientId && sales.apiKey && sales.sessionId) &&
      (sales.sessionStatus === 'READY' || sales.sessionStatus === 'AUTHENTICATED'),
  })
}

export async function PATCH(request: NextRequest) {
  const session = await ensureSuperAdmin()
  if (!session) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

  const body = await request.json().catch(() => ({}))
  const patch: {
    withdrawalWhatsAppEnabled?: boolean
    withdrawalWhatsAppPhone?: string
  } = {}

  if (typeof body.withdrawalWhatsAppEnabled === 'boolean') {
    patch.withdrawalWhatsAppEnabled = body.withdrawalWhatsAppEnabled
  }
  if (typeof body.withdrawalWhatsAppPhone === 'string') {
    const digits = body.withdrawalWhatsAppPhone.replace(/\D/g, '')
    if (digits.length < 10 || digits.length > 13) {
      return NextResponse.json({ error: 'Informe um WhatsApp válido (DDD + número).' }, { status: 400 })
    }
    patch.withdrawalWhatsAppPhone = digits
  }

  await saveMasterAlertsIntegration(patch)
  const alerts = await getMasterAlertsIntegration()
  return NextResponse.json(alerts)
}
