import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { buildSalaoSnapshot } from '@/lib/presencial/build-salao-snapshot'
import { requirePresencialEnabled } from '@/lib/presencial/presencial-api-access'

export async function GET(request: NextRequest) {
  try {
    const gate = await requirePresencialEnabled(request)
    if (!gate.ok) return gate.response

    const snapshot = await buildSalaoSnapshot(prisma, gate.access.tenantId)
    return NextResponse.json(snapshot)
  } catch (error) {
    console.error('[salao/snapshot GET]', error)
    return NextResponse.json({ error: 'Erro ao carregar salão' }, { status: 500 })
  }
}
