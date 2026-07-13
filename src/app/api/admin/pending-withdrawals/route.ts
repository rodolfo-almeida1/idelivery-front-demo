import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth/options'
import { prisma } from '@/lib/prisma/client'

/** Contagem de saques de lojistas pendentes (polling no painel master). */
export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session?.user || session.user.role !== 'SUPER_ADMIN') {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  }

  const count = await prisma.withdrawal.count({
    where: { status: 'PENDING' },
  })

  return NextResponse.json({ count })
}
