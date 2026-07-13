import { prisma } from '@/lib/prisma/client';
import { NextResponse } from 'next/server';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const apiKey = request.headers.get('X-API-Key');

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

    const status = searchParams.get('status');
    const limit = parseInt(searchParams.get('limit') || '50');

    const orders = await prisma.order.findMany({
      where: {
        tenantId: tenant.id,
        ...(status && { status: status as any }),
      },
      include: {
        items: {
          include: {
            product: {
              select: { name: true, price: true }
            },
            variants: true,
            extras: true,
          }
        }
      },
      orderBy: { createdAt: 'desc' },
      take: limit > 100 ? 100 : limit,
    });

    return NextResponse.json({
      success: true,
      count: orders.length,
      data: orders
    });
  } catch (error) {
    console.error('API Error:', error);
    return NextResponse.json({ error: 'Erro interno do servidor' }, { status: 500 });
  }
}
