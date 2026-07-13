import { prisma } from '@/lib/prisma/client';
import { NextResponse } from 'next/server';
import { OrderStatus } from '@prisma/client';
import { updateOrderStatus } from '@/server/actions/order';

export async function PATCH(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const apiKey = request.headers.get('X-API-Key');
    const body = await request.json();
    const { status, notes } = body;

    if (!apiKey) {
      return NextResponse.json({ error: 'Chave de API não fornecida' }, { status: 401 });
    }

    const tenant = await prisma.tenant.findUnique({
      where: { apiKey },
      select: { id: true }
    });

    if (!tenant) {
      return NextResponse.json({ error: 'Chave de API inválida' }, { status: 403 });
    }

    const orderId = params.id;

    const result = await updateOrderStatus(orderId, status as OrderStatus, tenant.id, notes);

    if (result.error) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      data: result.data
    });
  } catch (error) {
    console.error('API Error:', error);
    return NextResponse.json({ error: 'Erro interno do servidor' }, { status: 500 });
  }
}
