import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth/options'
import { prisma } from '@/lib/prisma/client'
import { markSalesContactHumanTakeover } from '@/lib/marketing/sales-agent-policy'
import { getSalesWhatsAppIntegration, sendSalesWhatsAppMessage, withSalesWhatsAppDefaults } from '@/lib/marketing/sales-whatsapp'

async function ensureSuperAdmin() {
  const session = await getServerSession(authOptions)
  if (!session || session.user.role !== 'SUPER_ADMIN') return null
  return session
}

export async function POST(
  request: NextRequest,
  { params }: { params: { leadId: string } }
) {
  const session = await ensureSuperAdmin()
  if (!session) return NextResponse.json({ error: 'Nao autorizado' }, { status: 401 })

  const body = await request.json().catch(() => ({}))
  const message = typeof body.message === 'string' ? body.message.trim() : ''
  if (!message || message.length < 3) {
    return NextResponse.json({ error: 'Mensagem muito curta.' }, { status: 400 })
  }
  if (message.length > 4000) {
    return NextResponse.json({ error: 'Mensagem muito longa.' }, { status: 400 })
  }

  const contact = await (prisma as any).salesOnboardingContact.findUnique({
    where: { id: params.leadId },
    include: {
      tenant: { select: { id: true, name: true } },
    },
  })
  if (!contact) {
    return NextResponse.json({ error: 'Lead nao encontrado.' }, { status: 404 })
  }

  const integration = withSalesWhatsAppDefaults(await getSalesWhatsAppIntegration())
  const result = await sendSalesWhatsAppMessage({
    toPhone: contact.phone,
    message,
    integration,
  })

  const now = new Date()
  await (prisma as any).salesOnboardingMessage.create({
    data: {
      contactId: contact.id,
      stage: 'MANUAL',
      variant: null,
      message,
      wasSuccessful: result.success,
      error: result.success ? null : result.error || null,
      sentAt: now,
    },
  })

  if (result.success) {
    await markSalesContactHumanTakeover(contact.id, 'admin_crm_manual_message')
    await (prisma as any).salesOnboardingContact.update({
      where: { id: contact.id },
      data: { attempts: { increment: 1 }, lastAttemptAt: now },
    })
  } else {
    await (prisma as any).salesOnboardingContact.update({
      where: { id: contact.id },
      data: {
        attempts: { increment: 1 },
        lastAttemptAt: now,
        status: 'FAILED',
        lastError: result.error || 'Falha no envio manual',
      },
    })
  }

  if (!result.success) {
    return NextResponse.json(
      {
        error: result.error || 'Nao foi possivel enviar a mensagem manual',
        status: result.status || null,
      },
      { status: 409 }
    )
  }

  return NextResponse.json({
    success: true,
    lead: {
      id: contact.id,
      tenantId: contact.tenantId,
      tenantName: contact.tenant.name,
    },
  })
}
