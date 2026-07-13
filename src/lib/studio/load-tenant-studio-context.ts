import { prisma } from '@/lib/prisma/client'

export type StudioTenantBrief = {
  tenantName: string
  businessType: string | null
  hasLogoRegistered: boolean
  primaryColor: string | null
  secondaryColor: string | null
  buttonColor: string | null
  productLines: string[]
  promotionLines: string[]
  campaignLines: string[]
  /** Preset do Studio — direção extra; cores efetivas já refletem overrides quando existirem. */
  brandProfileName: string | null
  brandProfileDescription: string | null
  brandProfileVisualNotes: string | null
}

export type LoadTenantStudioBriefOptions = {
  /** Quando definido, mescla briefing do perfil e overrides de cor sobre o cadastro da loja. */
  brandProfileId?: string | null
}

const br = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

function formatPrice(n: number): string {
  if (!Number.isFinite(n)) return ''
  return br.format(n)
}

/** Contexto textual do cadastro para o Studio (prompt) — só dados já salvos pela loja (+ perfil opcional). */
export async function loadTenantStudioBrief(
  tenantId: string,
  options?: LoadTenantStudioBriefOptions
): Promise<StudioTenantBrief> {
  const now = new Date()

  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: {
      name: true,
      businessType: true,
      logo: true,
      primaryColor: true,
      secondaryColor: true,
      buttonColor: true,
    },
  })

  const profileId = options?.brandProfileId?.trim() || null
  const brandProfile = profileId
    ? await prisma.studioBrandProfile.findFirst({
        where: { id: profileId, tenantId },
        select: {
          name: true,
          description: true,
          visualStyleNotes: true,
          primaryColorOverride: true,
          secondaryColorOverride: true,
          buttonColorOverride: true,
        },
      })
    : null

  const pickColor = (override: string | null | undefined, base: string | null | undefined) => {
    const o = override?.trim()
    if (o) return o
    return base?.trim() || null
  }

  const effectivePrimary = pickColor(brandProfile?.primaryColorOverride, tenant?.primaryColor)
  const effectiveSecondary = pickColor(brandProfile?.secondaryColorOverride, tenant?.secondaryColor)
  const effectiveButton = pickColor(brandProfile?.buttonColorOverride, tenant?.buttonColor)

  const [products, promotions] = await Promise.all([
    prisma.product.findMany({
      where: { tenantId, isActive: true },
      orderBy: [{ isFeatured: 'desc' }, { order: 'asc' }, { updatedAt: 'desc' }],
      take: 20,
      select: {
        name: true,
        price: true,
        comparePrice: true,
        discountPercent: true,
        tags: true,
        category: { select: { name: true } },
        isFeatured: true,
      },
    }),
    prisma.promotion.findMany({
      where: {
        tenantId,
        isActive: true,
        startDate: { lte: now },
        endDate: { gte: now },
      },
      orderBy: { endDate: 'asc' },
      take: 6,
      select: {
        name: true,
        description: true,
        discountType: true,
        discountValue: true,
      },
    }),
  ])

  // Alguns bancos antigos têm drift de enum em campanhas; não pode quebrar geração do Studio.
  const campaigns = await prisma.$queryRaw<Array<{ name: string | null; message: string | null }>>`
    SELECT name, message
    FROM promotional_campaigns
    WHERE tenant_id = ${tenantId}
      AND COALESCE(status::text, '') IN ('SCHEDULED', 'RUNNING')
    ORDER BY updated_at DESC
    LIMIT 3
  `.catch(() => [] as Array<{ name: string | null; message: string | null }>)

  const productLines: string[] = []
  for (const p of products) {
    const cat = p.category?.name?.trim() || ''
    const tagStr = Array.isArray(p.tags) && p.tags.length ? p.tags.slice(0, 3).join(', ') : ''
    const badge = p.isFeatured ? 'destaque · ' : ''
    let line = `- ${badge}${p.name.trim()} (${cat}${cat ? ' · ' : ''}${formatPrice(p.price)})`
    const pct = p.discountPercent != null ? Number(p.discountPercent) : NaN
    if (Number.isFinite(pct) && pct > 0 && pct < 100 && p.price > 0) {
      const list = p.price / (1 - pct / 100)
      if (list > p.price + 0.009) line += ` — de ${formatPrice(list)}`
    }
    if (tagStr) line += ` [${tagStr}]`
    productLines.push(line.slice(0, 180))
  }

  const promotionLines: string[] = []
  for (const pr of promotions) {
    let off = ''
    if (String(pr.discountType).toUpperCase() === 'PERCENTAGE') {
      off = `${Math.round(pr.discountValue)}% OFF`
    } else {
      off = formatPrice(pr.discountValue) + ' de desconto'
    }
    const desc = pr.description?.trim().slice(0, 140) || ''
    promotionLines.push(
      `- ${pr.name.trim()}: ${off}${desc ? ` — ${desc}` : ''}`.slice(0, 200)
    )
  }

  const campaignLines: string[] = []
  for (const c of campaigns) {
    const raw = String(c.message || '').replace(/\s+/g, ' ').trim()
    const excerpt = raw.length > 120 ? `${raw.slice(0, 120)}…` : raw
    campaignLines.push(
      `- ${String(c.name || '').trim()}${excerpt ? ` — trecho da campanha: "${excerpt}"` : ''}`.slice(0, 200)
    )
  }

  return {
    tenantName: tenant?.name?.trim() || 'Delivery',
    businessType: tenant?.businessType ?? null,
    hasLogoRegistered: Boolean(tenant?.logo?.trim()),
    primaryColor: effectivePrimary,
    secondaryColor: effectiveSecondary,
    buttonColor: effectiveButton,
    productLines,
    promotionLines,
    campaignLines,
    brandProfileName: brandProfile?.name?.trim() || null,
    brandProfileDescription: brandProfile?.description?.trim() || null,
    brandProfileVisualNotes: brandProfile?.visualStyleNotes?.trim() || null,
  }
}
