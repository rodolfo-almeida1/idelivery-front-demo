import { NextRequest, NextResponse } from 'next/server'
import { UserRole } from '@prisma/client'
import { getSessionWithEffectiveTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { getBusinessWorkflow } from '@/lib/workflows/business-workflows'
import { createAuditLog } from '@/lib/utils/audit'
import { AuditAction } from '@prisma/client'

export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithEffectiveTenant()

    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Nao autorizado' }, { status: 401 })
    }

    const body = await request.json()
    const {
      businessType,
      kitchenMode,
      thermalPrinterIP,
      autoConfirmOrders,
      autoSendToKitchen,
      printOnConfirm,
      defaultPreparationTime,
      priorityEnabled,
      paymentMode,
      cardAcceptanceMode,
      logo,
      address,
      city,
      state,
      phone,
      operatingHours,
    } = body

    if (!businessType) {
      return NextResponse.json({ error: 'Tipo de negocio e obrigatorio' }, { status: 400 })
    }

    const workflow = getBusinessWorkflow(businessType)

    const tenant = await prisma.tenant.update({
      where: { id: tenantId },
      data: {
        businessType,
        onboardingCompleted: true,
        kitchenEnabled: workflow.requiresKitchen,
        kitchenMode: kitchenMode || workflow.defaultKitchenMode,
        thermalPrinterIP: thermalPrinterIP || null,
        thermalPrinterEnabled: !!(
          thermalPrinterIP &&
          (kitchenMode === 'print' || kitchenMode === 'both')
        ),
        autoConfirmOrders: autoConfirmOrders ?? false,
        autoSendToKitchen: autoSendToKitchen ?? true,
        printOnConfirm: printOnConfirm ?? true,
        printOnKitchen:
          kitchenMode === 'print' || kitchenMode === 'both'
            ? printOnConfirm ?? true
            : false,
        defaultPreparationTime: defaultPreparationTime || 15,
        priorityEnabled: priorityEnabled ?? true,
        paymentMode:
          paymentMode === 'OWN_CREDENTIALS' ? 'OWN_CREDENTIALS' : 'CENTRALIZED',
        cardPaymentAtDelivery:
          cardAcceptanceMode === 'ONLINE_ONLY'
            ? false
            : cardAcceptanceMode === 'DELIVERY_ONLY'
            ? true
            : null,
        logo: logo || undefined,
        phone: phone || undefined,
      },
    })

    if (operatingHours && Array.isArray(operatingHours)) {
      for (const hour of operatingHours) {
        await prisma.operatingHours.upsert({
          where: {
            tenantId_dayOfWeek: {
              tenantId: tenant.id,
              dayOfWeek: hour.dayOfWeek as any,
            },
          },
          update: {
            isOpen: hour.isOpen,
            openTime: hour.openTime,
            closeTime: hour.closeTime,
          },
          create: {
            tenantId: tenant.id,
            dayOfWeek: hour.dayOfWeek as any,
            isOpen: hour.isOpen,
            openTime: hour.openTime,
            closeTime: hour.closeTime,
          },
        })
      }
    }

    if (address || city || state) {
      const owner = await prisma.user.findFirst({
        where: { tenantId, role: UserRole.TENANT_OWNER },
        select: { id: true },
      })
      if (owner) {
        await prisma.user.update({
          where: { id: owner.id },
          data: {
            address: address || undefined,
            city: city || undefined,
            state: state || undefined,
          },
        })
      }
    }

    await createAuditLog({
      action: AuditAction.CREATE,
      entityType: 'TENANT_SIGNUP',
      entityId: tenant.id,
      tenantId: tenant.id,
      userId: session.user.id,
      notes: `Novo lojista '${tenant.name}' completou o onboarding.`,
    })

    return NextResponse.json({
      success: true,
      tenant,
      message: 'Onboarding concluido com sucesso',
    })
  } catch (error: any) {
    console.error('Error completing onboarding:', error)
    return NextResponse.json(
      { error: error.message || 'Erro ao completar onboarding' },
      { status: 500 }
    )
  }
}
