import path from 'path'
import { NextRequest, NextResponse } from 'next/server'
import { getDriverSessionFromRequest } from '@/lib/driver-app/auth'
import { findOrderForDriverSession } from '@/lib/driver-app/order-access'
import { prisma } from '@/lib/prisma/client'
import { ensureDir, getAllowedMimes, getMaxSize, getPathFor, getUrlFor } from '@/lib/uploads'

export async function POST(
  request: NextRequest,
  { params }: { params: { orderId: string } }
) {
  try {
    const session = getDriverSessionFromRequest(request)
    if (!session) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const order = await findOrderForDriverSession(session, params.orderId)
    if (!order) {
      return NextResponse.json({ error: 'Pedido não encontrado' }, { status: 404 })
    }

    const formData = await request.formData()
    const file = formData.get('file') as File | null
    if (!file || !file.size) {
      return NextResponse.json({ error: 'Nenhum arquivo enviado' }, { status: 400 })
    }

    const allowed = getAllowedMimes()
    if (!allowed.includes(file.type)) {
      return NextResponse.json({ error: 'Tipo de arquivo não permitido' }, { status: 400 })
    }
    if (file.size > getMaxSize()) {
      return NextResponse.json({ error: 'Arquivo muito grande. Máx. 5MB' }, { status: 400 })
    }

    const tenantId = order.tenantId
    const changedBy = order.deliveryDriverId ?? (session.mode === 'pool' ? session.driverAccountId : session.driverId)

    const ext = file.name.split('.').pop() || 'jpg'
    const filename = `proof-${params.orderId}-${Date.now()}.${ext}`
    const filePath = getPathFor(tenantId, 'driver-proof', filename)
    ensureDir(filePath)

    const bytes = await file.arrayBuffer()
    const buffer = Buffer.from(bytes)
    const { writeFileSync, mkdirSync, existsSync } = await import('fs')
    const dir = path.dirname(filePath)
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
    writeFileSync(filePath, buffer)

    const proofUrl = getUrlFor(tenantId, 'driver-proof', filename)
    const marker = `[DELIVERY_PROOF] ${proofUrl}`
    const currentNotes = (await prisma.order.findUnique({
      where: { id: params.orderId },
      select: { internalNotes: true },
    }))?.internalNotes

    const newInternalNotes = currentNotes ? `${currentNotes}\n${marker}` : marker
    await prisma.order.update({
      where: { id: params.orderId },
      data: { internalNotes: newInternalNotes },
    })

    await prisma.orderStatusHistory.create({
      data: {
        orderId: params.orderId,
        status: order.status,
        changedBy,
        notes: `Comprovante de entrega enviado: ${proofUrl}`,
      },
    })

    await prisma.notification.create({
      data: {
        type: 'SYSTEM',
        channel: 'IN_APP',
        tenantId,
        orderId: params.orderId,
        title: 'Comprovante de entrega enviado',
        message: `Pedido #${order.orderNumber || params.orderId.slice(0, 8)} recebeu comprovante do entregador.`,
        data: {
          source: 'driver-app',
          proofUrl,
          driverId: order.deliveryDriverId,
        },
      },
    })

    return NextResponse.json({ ok: true, proofUrl })
  } catch (error) {
    console.error('Erro ao salvar comprovante do entregador:', error)
    return NextResponse.json({ error: 'Erro ao enviar comprovante' }, { status: 500 })
  }
}

