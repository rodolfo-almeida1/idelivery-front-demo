import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma/client';
import bcrypt from 'bcryptjs';
import { dispatchSalesWelcomeForNewTenant } from '@/lib/marketing/sales-onboarding';
import { createBotClient } from '@/lib/whatsapp/bot-client';
import { getWhatsAppBotInternalBaseUrl } from '@/lib/whatsapp/bot-api-base-url';
import { consumeSignupWhatsAppVerification } from '@/lib/auth/signup-whatsapp-verification'
import { consumeSignupEmailVerification, normalizeSignupEmail } from '@/lib/auth/signup-email-verification'
import { normalizeToBrazilPhoneDigitsForUrl } from '@/lib/utils/brazil-phone'
import { createPendingTenantReferralReward } from '@/lib/referrals/tenant-referral-rewards'

function cleanParam(value: unknown, max = 255): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed) return null
  return trimmed.slice(0, max)
}

function detectPaidTraffic(input: {
  source?: string | null
  medium?: string | null
  campaign?: string | null
  fbclid?: string | null
  gclid?: string | null
}) {
  if (input.fbclid || input.gclid) return true
  const source = (input.source || '').toLowerCase()
  const medium = (input.medium || '').toLowerCase()
  const paidMediumHints = ['cpc', 'ppc', 'paid', 'paid_social', 'social_paid', 'performance_max']
  const paidSourceHints = ['facebook', 'instagram', 'meta', 'google', 'google_ads', 'tiktok']
  if (paidMediumHints.some((hint) => medium.includes(hint))) return true
  if (paidSourceHints.some((hint) => source.includes(hint))) return true
  return false
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      name,
      email,
      password,
      storeName,
      phone,
      selectedPlan,
      referralCode,
      acquisition,
      whatsappVerificationToken,
      emailVerificationToken,
    } = body;

    if (!name || !email || !password || !storeName) {
      return NextResponse.json(
        { error: 'Campos obrigatórios ausentes' },
        { status: 400 }
      );
    }

    const normalizedEmail = normalizeSignupEmail(String(email))
    if (!normalizedEmail) {
      return NextResponse.json({ error: 'Informe um e-mail válido.' }, { status: 400 })
    }

    const normalizedPhone = normalizeToBrazilPhoneDigitsForUrl(String(phone || ''))
    const waToken = typeof whatsappVerificationToken === 'string' ? whatsappVerificationToken.trim() : ''
    const mailToken = typeof emailVerificationToken === 'string' ? emailVerificationToken.trim() : ''

    if (!normalizedPhone) {
      return NextResponse.json(
        { error: 'Informe um WhatsApp válido para continuar.' },
        { status: 400 }
      )
    }
    if (!waToken || !consumeSignupWhatsAppVerification(normalizedPhone, waToken)) {
      return NextResponse.json(
        { error: 'Valide seu WhatsApp com o código antes de criar a conta.' },
        { status: 400 }
      )
    }
    if (!mailToken || !consumeSignupEmailVerification(normalizedEmail, mailToken)) {
      return NextResponse.json(
        { error: 'Valide seu e-mail com o código antes de criar a conta.' },
        { status: 400 }
      )
    }

    // 1. Mesmo e-mail pode ter múltiplas lojas (cada cadastro exige nova validação).

    let referredByUserId: string | null = null;
    if (referralCode != null && typeof referralCode === 'string') {
      const code = referralCode.trim().toUpperCase();
      if (code.length >= 3) {
        const affiliateProfile = await prisma.affiliateProfile.findFirst({
          where: { code, isActive: true },
          include: { user: { select: { isActive: true } } },
        });
        if (affiliateProfile?.user?.isActive) {
          referredByUserId = affiliateProfile.userId;
        }
      }
    }

    // 2. Gerar slug para a loja
    let slug = storeName
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\w\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/--+/g, '-')
      .trim();

    // Verificar se o slug já existe e acrescentar número para evitar conflitos (ex: nomedaloja2, nomedaloja3)
    let finalSlug = slug;
    let counter = 1;
    while (true) {
      const existingTenant = await prisma.tenant.findUnique({
        where: { slug: finalSlug },
      });
      if (!existingTenant) break;
      finalSlug = `${slug}${counter}`;
      counter++;
    }

    // 3. Criptografar a senha
    const hashedPassword = await bcrypt.hash(password, 10);

    // 4. Criar Tenant e Usuário em uma transação
    const result = await prisma.$transaction(async (tx) => {
      const source = cleanParam(acquisition?.source, 120)
      const medium = cleanParam(acquisition?.medium, 120)
      const campaign = cleanParam(acquisition?.campaign, 150)
      const term = cleanParam(acquisition?.term, 150)
      const content = cleanParam(acquisition?.content, 150)
      const fbclid = cleanParam(acquisition?.fbclid, 200)
      const gclid = cleanParam(acquisition?.gclid, 200)
      const clickId = cleanParam(acquisition?.clickId, 200)
      const landingPage = cleanParam(acquisition?.landingPage, 500)
      const referrerUrl = cleanParam(acquisition?.referrerUrl, 500)
      const chosenOffer = cleanParam(selectedPlan, 40)
      const isPaidTraffic = detectPaidTraffic({ source, medium, fbclid, gclid })
      // Criar o Tenant primeiro
      const tenant = await tx.tenant.create({
        data: {
          name: storeName,
          slug: finalSlug,
          email: normalizedEmail,
          phone: normalizedPhone || null,
          status: 'ACTIVE',
          subscriptionPlan: 'FREE',
          subscriptionTier: 'STARTER',
          subscriptionBillingCycle: null,
          // Trial começa no uso real (onboarding concluído), não no instante do cadastro.
          subscriptionEnds: null,
          onboardingCompleted: false,
          whatsappEnabled: true, // Habilita por padrão para o onboarding
          whatsappWebhookUrl: getWhatsAppBotInternalBaseUrl(),
          referredByUserId,
        },
      });

      // Criar o Usuário vinculado ao Tenant
      const user = await tx.user.create({
        data: {
          name,
          email: normalizedEmail,
          password: hashedPassword,
          phone: normalizedPhone || null,
          role: 'TENANT_OWNER',
          tenantId: tenant.id,
        },
      });

      // Tracking de aquisição (UTM/fbclid/gclid) para marketing/tráfego pago
      await (tx as any).tenantAcquisition.create({
        data: {
          tenantId: tenant.id,
          source,
          medium,
          campaign,
          term,
          content,
          fbclid,
          gclid,
          clickId,
          landingPage,
          referrerUrl,
          isPaidTraffic,
          rawParams:
            {
              ...(acquisition?.rawParams && typeof acquisition.rawParams === 'object'
                ? acquisition.rawParams
                : {}),
              selectedPlanOffer: chosenOffer || null,
            },
        },
      })

      return { tenant, user };
    });

    if (referredByUserId) {
      await createPendingTenantReferralReward({
        referredTenantId: result.tenant.id,
        referredByUserId,
        referralCode: typeof referralCode === 'string' ? referralCode : null,
      }).catch((error) => {
        console.warn('[Register] Falha ao registrar indicação de lojista:', error)
      })
    }

    // 5. Criar cliente no Bot de WhatsApp em background (não bloqueia o registro)
    // Se falhar, o lojista ainda pode configurar depois no painel
    try {
      const botApiUrl = getWhatsAppBotInternalBaseUrl();
      console.log(`[Register] Criando instância Evolution para tenant: ${result.tenant.id}`);
      const created = await createBotClient(botApiUrl, storeName, result.tenant.id);
      if (created.success && created.data) {
        await prisma.tenant.update({
          where: { id: result.tenant.id },
          data: {
            whatsappClientId: created.data.id,
            whatsappBotToken: created.data.apiKey,
            whatsappWebhookUrl: botApiUrl,
          },
        });
        console.log(`[Register] Instância Evolution criada: ${created.data.id}`);
      } else {
        console.error(`[Register] Erro ao criar instância Evolution:`, created.error);
      }
    } catch (botError) {
      console.error('[Register] Erro ao integrar com bot de WhatsApp:', botError);
    }

    // 6. Automação comercial (canal separado do bot dos tenants)
    // Melhor esforço: não bloqueia o cadastro do lojista.
    void dispatchSalesWelcomeForNewTenant({
      tenantId: result.tenant.id,
      ownerName: result.user.name,
      storeName: result.tenant.name,
      phone: result.user.phone || result.tenant.phone,
    }).catch((error) => {
      console.error('[Register] Erro no envio comercial D0:', error)
    })

    return NextResponse.json({
      success: true,
      message: 'Cadastro realizado com sucesso',
      tenantId: result.tenant.id
    });

  } catch (error: any) {
    console.error('Erro no registro de lojista:', error);
    return NextResponse.json(
      { error: 'Erro interno ao realizar cadastro' },
      { status: 500 }
    );
  }
}
