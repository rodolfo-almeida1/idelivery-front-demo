import { NextRequest, NextResponse } from 'next/server'
import { performWaiterLogin, performWaiterLoginByPhone } from '@/lib/waiter-app/login'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    const pinRaw = typeof body.pin === 'string' ? body.pin.replace(/\D/g, '') : ''
    const phone = typeof body.phone === 'string' ? body.phone : ''

    if (phone.trim()) {
      const result = await performWaiterLoginByPhone(request, phone, pinRaw)
      return result.res
    }

    const slug = typeof body.slug === 'string' ? body.slug.trim() : ''
    const waiterId = typeof body.waiterId === 'string' ? body.waiterId : ''
    if (!slug) {
      return NextResponse.json({ error: 'Informe telefone e PIN' }, { status: 400 })
    }

    const result = await performWaiterLogin(request, slug, waiterId, pinRaw)
    return result.res
  } catch (e) {
    console.error('[waiter-app login]', e)
    return NextResponse.json({ error: 'Erro ao entrar' }, { status: 500 })
  }
}
