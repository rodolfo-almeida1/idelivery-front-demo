import { NextRequest, NextResponse } from 'next/server'
import { getTenantAppAuthFromRequest } from '@/lib/tenant-app/bearer-auth'
import {
  formatKitchenThermalPrint,
  formatThermalPrint,
  stringToThermalWire,
} from '@/lib/printers/thermal-printer'
import { normalizeThermalPaperWidth } from '@/lib/print/paper-width'

/** Cupom de teste em ESC/POS (base64) para o assistente imprimir localmente. */
export async function GET(request: NextRequest) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const paperWidth = normalizeThermalPaperWidth(
      Number(request.nextUrl.searchParams.get('paperWidth')) || 80
    )
    const variant =
      request.nextUrl.searchParams.get('variant') === 'kitchen' ? 'kitchen' : 'merchant'

    const now = new Date()
    const testData = {
      orderNumber: 'TESTE',
      customerName: 'Assistente iDelivery',
      customerPhone: null,
      createdAt: now,
      items: [
        {
          name: 'Item de teste',
          quantity: 1,
          price: 9.9,
          notes: 'Impressora OK',
        },
      ],
      subtotal: 9.9,
      total: 9.9,
      tenantName: 'iDelivery',
      orderType: variant === 'kitchen' ? ('DINE_IN' as const) : ('PICKUP' as const),
    }

    const opts = { paperWidth, printerIP: '127.0.0.1' }
    const merchantRaw = formatThermalPrint(testData, opts)
    const kitchenRaw = formatKitchenThermalPrint(testData, opts)

    return NextResponse.json({
      paperWidth,
      variant,
      merchantEscposBase64: stringToThermalWire(merchantRaw).toString('base64'),
      kitchenEscposBase64: stringToThermalWire(kitchenRaw).toString('base64'),
    })
  } catch (e) {
    console.error('[GET /api/print-assistant/test]', e)
    return NextResponse.json({ error: 'Erro no teste' }, { status: 500 })
  }
}
