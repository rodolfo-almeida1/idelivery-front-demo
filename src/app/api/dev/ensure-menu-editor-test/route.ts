/**
 * Apenas desenvolvimento: cria/atualiza loja + usuário para testar o editor de cardápio.
 * POST http://localhost:3000/api/dev/ensure-menu-editor-test
 */
import { NextResponse } from 'next/server'
import { PrismaClient, TenantStatus, SubscriptionPlan, UserRole } from '@prisma/client'
import bcrypt from 'bcryptjs'
import { isDevTestAccountEnabled } from '@/lib/dev/is-dev-test-account-enabled'

const SLUG = 'loja-teste-editor'
const OWNER_EMAIL = 'editor.teste@local.dev'
const OWNER_PASSWORD = 'teste123'

export async function POST() {
  if (!isDevTestAccountEnabled()) {
    return NextResponse.json({ error: 'Não disponível fora do ambiente de desenvolvimento local' }, { status: 404 })
  }

  const prisma = new PrismaClient()
  try {
    const passwordHash = await bcrypt.hash(OWNER_PASSWORD, 10)

    const tenant = await prisma.tenant.upsert({
      where: { slug: SLUG },
      update: {
        name: 'Hambúrguer Bom — Teste',
        status: TenantStatus.ACTIVE,
        subscriptionPlan: SubscriptionPlan.PREMIUM,
      },
      create: {
        name: 'Hambúrguer Bom — Teste',
        slug: SLUG,
        email: 'teste@local.dev',
        phone: '(11) 90000-0000',
        status: TenantStatus.ACTIVE,
        subscriptionPlan: SubscriptionPlan.PREMIUM,
        deliveryEnabled: true,
        pickupEnabled: true,
        minOrderValue: 0,
        primaryColor: '#E53935',
        secondaryColor: '#FFFFFF',
      },
    })

    const existingOwner = await prisma.user.findFirst({
      where: { email: OWNER_EMAIL, tenantId: tenant.id },
    })

    const owner = existingOwner
      ? await prisma.user.update({
          where: { id: existingOwner.id },
          data: {
            password: passwordHash,
            name: 'Lojista Teste Editor',
            role: UserRole.TENANT_OWNER,
            isActive: true,
          },
        })
      : await prisma.user.create({
          data: {
            email: OWNER_EMAIL,
            password: passwordHash,
            name: 'Lojista Teste Editor',
            phone: '(11) 90000-0001',
            role: UserRole.TENANT_OWNER,
            tenantId: tenant.id,
            isActive: true,
          },
        })

    const catCount = await prisma.category.count({ where: { tenantId: tenant.id } })
    if (catCount === 0) {
      const catPizza = await prisma.category.create({
        data: {
          name: 'Pizza',
          order: 0,
          isActive: true,
          tenantId: tenant.id,
          menuTemplateKey: 'pizza_multi_3',
          pizzaMultiFlavorEnabled: true,
          pizzaMultiFlavorMaxSlots: 3,
          pizzaMultiFlavorPricingMode: 'AVERAGE',
        },
      })
      const catBebidas = await prisma.category.create({
        data: { name: 'Bebidas', order: 1, isActive: true, tenantId: tenant.id, menuTemplateKey: 'simple' },
      })
      const p = await prisma.product.create({
        data: {
          name: 'Mussarela',
          price: 0,
          isActive: true,
          tenantId: tenant.id,
          categoryId: catPizza.id,
        },
      })
      for (const [name, price] of [
        ['Pequena', 35],
        ['Média', 45],
        ['Grande', 55],
      ] as const) {
        await prisma.productVariant.create({
          data: { name, price, variantGroup: 'Tamanho', productId: p.id },
        })
      }
      await prisma.product.createMany({
        data: [
          { name: 'Coca-Cola Lata', price: 5, isActive: true, tenantId: tenant.id, categoryId: catBebidas.id },
          { name: 'Fanta Lata', price: 5, isActive: true, tenantId: tenant.id, categoryId: catBebidas.id },
        ],
      })
    }

    return NextResponse.json({
      ok: true,
      email: OWNER_EMAIL,
      password: OWNER_PASSWORD,
      tenantSlug: SLUG,
      userId: owner.id,
      message: 'Conta de teste pronta. Use o e-mail e a senha acima no login.',
    })
  } catch (e) {
    console.error('[dev/ensure-menu-editor-test]', e)
    return NextResponse.json(
      {
        error: e instanceof Error ? e.message : 'Erro ao criar conta de teste',
        hint: 'Verifique DATABASE_URL no .env e se o PostgreSQL está rodando.',
      },
      { status: 500 }
    )
  } finally {
    await prisma.$disconnect()
  }
}
