import { Prisma } from '@prisma/client'
import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import {
  parsePizzaCategoryMixSurchargeRules,
  type PizzaCategoryMixSurchargeRule,
} from '@/lib/menu/pizza-category-mix-surcharge'

export async function GET(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { pizzaCategoryMixSurchargeRules: true },
    })

    const rules = parsePizzaCategoryMixSurchargeRules(tenant?.pizzaCategoryMixSurchargeRules)
    return NextResponse.json({ rules })
  } catch (e) {
    console.error('[pizza-category-mix-surcharge GET]', e)
    return NextResponse.json({ error: 'Erro ao carregar regras' }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const body = await request.json()
    const rules = parsePizzaCategoryMixSurchargeRules(body?.rules) as PizzaCategoryMixSurchargeRule[]

    await prisma.tenant.update({
      where: { id: tenantId },
      data: {
        pizzaCategoryMixSurchargeRules:
          rules.length > 0 ? rules : Prisma.DbNull,
      },
    })

    return NextResponse.json({ rules, ok: true })
  } catch (e) {
    console.error('[pizza-category-mix-surcharge PATCH]', e)
    return NextResponse.json({ error: 'Erro ao salvar regras' }, { status: 500 })
  }
}
