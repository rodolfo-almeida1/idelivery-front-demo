/**
 * Diagnóstico (sem expor chaves): quais variáveis Google Maps estão configuradas.
 * GET /api/delivery/maps-status
 */
import { NextResponse } from 'next/server'

export async function GET() {
  const publicKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY?.trim() ?? ''
  const serverKey = process.env.GOOGLE_MAPS_SERVER_API_KEY?.trim() ?? ''
  const driverKey = process.env.GOOGLE_MAPS_API_KEY?.trim() ?? ''

  return NextResponse.json({
    clientMapKey: publicKey.length > 0,
    serverGeocodeKey: serverKey.length > 0,
    driverRuntimeKey: driverKey.length > 0 || publicKey.length > 0,
    hints: {
      clientMapKey: 'NEXT_PUBLIC_GOOGLE_MAPS_API_KEY — mapa no painel (também embutida no build)',
      serverGeocodeKey: 'GOOGLE_MAPS_SERVER_API_KEY — geocode + Distance Matrix',
      driverRuntimeKey: 'GOOGLE_MAPS_API_KEY ou NEXT_PUBLIC_* — app entregador',
    },
    guide: '/docs/ENTREGA-GOOGLE-MAPS-SETUP.md',
  })
}
