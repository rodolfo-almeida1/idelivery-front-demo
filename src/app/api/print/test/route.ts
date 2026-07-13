import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import {
  formatKitchenThermalPrint,
  formatThermalPrint,
  sendToThermalPrinter,
  type OrderPrintData,
} from '@/lib/printers/thermal-printer'
import { receiptPreferencesFromTenant } from '@/lib/print/receipt-preferences'

export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const body = await request.json().catch(() => ({}))
    const printerIP = String(body.printerIP || '').trim()
    const paperWidth: 58 | 80 = body.paperWidth === 80 ? 80 : 58
    const variant = String(body.variant ?? 'merchant').toLowerCase() === 'kitchen' ? 'kitchen' : 'merchant'
    const copies = Math.min(5, Math.max(1, Number(body.copies) || 1))

    if (!printerIP) {
      return NextResponse.json({ error: 'Informe o IP da impressora' }, { status: 400 })
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        name: true,
        document: true,
        receiptShowCnpj: true,
        receiptShowCategory: true,
        receiptShowDescription: true,
        receiptPizzaDisplayMode: true,
        receiptAddonQuantityMode: true,
      },
    })
    const receiptOpts = tenant ? receiptPreferencesFromTenant(tenant) : {}

    const testData: OrderPrintData = {
      orderNumber: 'TESTE',
      customerName: 'Teste iDelivery',
      customerPhone: null,
      createdAt: new Date(),
      items: [
        {
          name: 'Item de teste',
          quantity: 1,
          price: 10,
          notes: 'Se esta comanda saiu legivel, a impressora esta configurada.',
        },
      ],
      subtotal: 10,
      total: 10,
      tenantName: tenant?.name || 'Loja',
      orderType: variant === 'kitchen' ? 'DINE_IN' : 'DELIVERY',
    }

    const opts = { printerIP, printerPort: 9100, paperWidth, ...receiptOpts }
    const escPos =
      variant === 'kitchen' ? formatKitchenThermalPrint(testData, opts) : formatThermalPrint(testData, opts)

    let lastError: string | undefined
    for (let i = 0; i < copies; i++) {
      const result = await sendToThermalPrinter(escPos, {
        printerIP,
        printerPort: 9100,
        paperWidth,
      })
      if (!result.success) {
        lastError = result.error
        break
      }
    }

    if (!lastError) {
      return NextResponse.json({
        success: true,
        message:
          copies > 1
            ? `${copies} vias de teste (${variant === 'kitchen' ? 'cozinha' : 'caixa'}) enviadas.`
            : variant === 'kitchen'
              ? 'Cupom de teste (cozinha) enviado para a impressora.'
              : 'Cupom de teste (caixa) enviado para a impressora.',
      })
    }

    return NextResponse.json(
      {
        success: false,
        error:
          lastError ||
          'Não foi possível conectar na impressora. Confirme o IP, o Wi‑Fi e se o computador está na mesma rede.',
        hint:
          'Se a busca encontrou o IP na sua rede mas o teste falhou aqui, o servidor na nuvem pode não alcançar impressoras locais. Nesse caso use o mesmo PC da loja com impressora compartilhada ou consulte suporte.',
      },
      { status: 400 }
    )
  } catch (error: unknown) {
    console.error('[POST /api/print/test]', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Erro ao testar impressão' },
      { status: 500 }
    )
  }
}
