import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { cancelEmptyPresencialComanda } from '@/lib/presencial/cancel-empty-comanda'
import { requirePresencialComandasApi } from '@/lib/presencial/presencial-api-access'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const gate = await requirePresencialComandasApi(request)
    if (!gate.ok) return gate.response

    const { id: comandaId } = await params

    const comanda = await prisma.$transaction(async (tx) => {
      await cancelEmptyPresencialComanda(tx, gate.access.tenantId, comandaId)
      return tx.comanda.findUnique({
        where: { id: comandaId },
        include: {
          mesa: { select: { id: true, name: true, status: true } },
          items: {
            select: {
              id: true,
              quantity: true,
              unitPrice: true,
              totalPrice: true,
              notes: true,
              product: { select: { id: true, name: true, image: true } },
            },
          },
        },
      })
    })

    return NextResponse.json({ comanda, cancelled: true })
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === 'COMANDA_NOT_OPEN') {
        return NextResponse.json(
          { error: 'Comanda não encontrada ou já encerrada' },
          { status: 404 }
        )
      }
      if (error.message === 'COMANDA_NOT_EMPTY') {
        return NextResponse.json(
          {
            error:
              'Só é possível cancelar comanda sem itens. Use Fechar conta se houver consumo.',
            code: 'COMANDA_NOT_EMPTY',
          },
          { status: 400 }
        )
      }
    }
    console.error('[comandas/cancel POST]', error)
    return NextResponse.json({ error: 'Erro ao cancelar comanda' }, { status: 500 })
  }
}
