import { NextRequest, NextResponse } from 'next/server'
import fs from 'fs'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { requireTenantPlanCapability } from '@/lib/subscriptions/require-plan-capability-api'
import { prisma } from '@/lib/prisma/client'
import { STUDIO_FREE_IMAGE_GENERATIONS_LIFETIME } from '@/lib/studio/constants'
import {
  buildStudioImagePrompt,
  buildStudioProductDigestForRefine,
  generateStudioImageBufferWithGuard,
  refineStudioPromptIntent,
  studioAspectToOpenAISize,
  studioModelSupportsImageEdits,
  type StudioReferenceProductInput,
} from '@/lib/studio/openai-image'
import { loadTenantStudioBrief } from '@/lib/studio/load-tenant-studio-context'
import { STUDIO_MAX_REFERENCE_PRODUCTS } from '@/lib/studio/constants'
import { studioReferenceProductPriceReferenceStrings } from '@/lib/studio/product-reference-price'
import { normalizeStudioReferenceInputs, resolveStudioReferenceFilePath } from '@/lib/studio/reference-images'
import { synthesizeStudioReferenceGuidance } from '@/lib/studio/reference-vision'
import { compositeTenantLogoOnStudioPng } from '@/lib/studio/composite-tenant-logo'
import { saveStudioImagePng } from '@/lib/studio/save-image'
import {
  studioDisposableGenerations,
  studioRemainingFreeGenerations,
} from '@/lib/studio/wallet'

const ASPECT_RATIOS = new Set(['1:1', '4:5', '9:16', '16:9'])
const STYLE_MODES = new Set(['BRAND', 'GENERIC', 'TEMPLATE'])

function parseReferenceProductIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const x of raw) {
    if (typeof x !== 'string') continue
    const id = x.trim()
    if (!id || seen.has(id)) continue
    seen.add(id)
    out.push(id)
    if (out.length >= STUDIO_MAX_REFERENCE_PRODUCTS) break
  }
  return out
}

export async function POST(
  request: NextRequest,
  { params }: { params: { projectId: string } }
) {
  let absolutePath: string | null = null

  try {
    const auth = await requireTenantPlanCapability(request, 'studioAi')
    if (auth instanceof Response) return auth
    const { tenantId } = auth

const { projectId } = params
    const project = await prisma.studioProject.findFirst({
      where: { id: projectId, tenantId },
      select: { id: true, brandProfileId: true },
    })
    if (!project) {
      return NextResponse.json({ error: 'Projeto não encontrado' }, { status: 404 })
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        name: true,
        businessType: true,
        logo: true,
        studioImageCredits: true,
        studioFreeGenerationsConsumed: true,
      },
    })
    if (!tenant) {
      return NextResponse.json({ error: 'Loja não encontrada' }, { status: 404 })
    }

    const disposable = studioDisposableGenerations(
      tenant.studioFreeGenerationsConsumed,
      tenant.studioImageCredits
    )
    if (disposable < 1) {
      return NextResponse.json(
        {
          error:
            'Você usou as 3 imagens gratuitas de teste. Compre créditos para continuar gerando (1 crédito = 1 imagem).',
          code: 'STUDIO_OUT_OF_CREDITS',
        },
        { status: 402 }
      )
    }

    const body = await request.json().catch(() => ({}))

    const aspectRatio =
      typeof body.aspectRatio === 'string' && ASPECT_RATIOS.has(body.aspectRatio) ? body.aspectRatio : '9:16'
    const sceneNotes = typeof body.sceneNotes === 'string' ? body.sceneNotes.slice(0, 8000) : null
    const artText = typeof body.artText === 'string' ? body.artText.slice(0, 8000) : null
    const styleMode =
      typeof body.styleMode === 'string' && STYLE_MODES.has(body.styleMode) ? body.styleMode : 'GENERIC'
    const addLogo = Boolean(body.addLogo)
    const trafficMargin = Boolean(body.trafficMargin)

    const useReferenceArt = Boolean(body.useReferenceArt)
    /** Só desliga com boolean JSON explícito `false` (evita string "false" ou omitido tratado errado). */
    const useTenantContext = body?.useTenantContext === false ? false : true
    const referenceArtUrlRaw =
      typeof body.referenceArtUrl === 'string' ? body.referenceArtUrl.trim().slice(0, 2048) : ''
    const referenceArtUrl = referenceArtUrlRaw.length > 0 ? referenceArtUrlRaw : null
    const referencePhotoUrlsUnknown = body.referencePhotoUrls

    const referenceProductIds = parseReferenceProductIds(body.referenceProductIds)
    const referenceProductIncludePrices = body?.referenceProductIncludePrices === true
    let referenceProducts: StudioReferenceProductInput[] = []
    if (referenceProductIds.length > 0) {
      const found = await prisma.product.findMany({
        where: { tenantId, id: { in: referenceProductIds }, isActive: true },
        select: {
          id: true,
          name: true,
          description: true,
          price: true,
          comparePrice: true,
          isBuildYourOwn: true,
          buildYourOwnBasePrice: true,
        },
      })
      const byId = new Map(found.map((p) => [p.id, p]))
      referenceProducts = referenceProductIds
        .map((id) => byId.get(id))
        .filter((p): p is (typeof found)[number] => Boolean(p))
        .map((p) => {
          const row: StudioReferenceProductInput = { name: p.name, description: p.description }
          if (referenceProductIncludePrices) {
            const { porFormatted, deFormatted } = studioReferenceProductPriceReferenceStrings(p)
            if (porFormatted) row.priceBrlFormatted = porFormatted
            if (deFormatted) row.comparePriceBrlFormatted = deFormatted
          }
          return row
        })
    }
    const referenceProductDigest = buildStudioProductDigestForRefine(referenceProducts)

    const tenantBrief = useTenantContext
      ? await loadTenantStudioBrief(tenantId, { brandProfileId: project.brandProfileId })
      : null
    const promptRefinement = await refineStudioPromptIntent({
      sceneNotes,
      artText,
      styleMode,
      businessType: tenant.businessType,
      useTenantContext,
      referenceProductDigest,
    }).catch((e) => {
      console.warn('[studio] prompt refinement falhou, seguindo com prompt original:', e)
      return null
    })

    let referenceGuidance: string | null = null
    const normalizedRefs = normalizeStudioReferenceInputs({
      tenantId,
      useReferenceArt,
      referenceArtUrl,
      referencePhotoUrls: referencePhotoUrlsUnknown,
    })
    if (normalizedRefs.length > 0) {
      try {
        referenceGuidance = await synthesizeStudioReferenceGuidance({
          tenantId,
          tenantName: tenant.name,
          includeStoreIdentity: useTenantContext,
          useReferenceArt,
          referenceArtUrl,
          referencePhotoUrls: referencePhotoUrlsUnknown,
          sceneNotes,
          artText,
          referencePoseFreedom: Boolean(body.referencePoseFreedom),
        })
      } catch (e) {
        console.warn('[studio/creatives] visão sobre referências ignorada:', e)
      }
    }

    const prompt = buildStudioImagePrompt({
      tenantName: tenant.name,
      businessType: tenant.businessType,
      styleMode,
      sceneNotes,
      artText,
      addLogo,
      trafficMargin,
      useTenantContext,
      tenantBrief,
      referenceGuidance,
      promptRefinement,
      referenceProducts: referenceProducts.length ? referenceProducts : null,
    }).slice(0, 4600)

    const studioModel = (process.env.STUDIO_OPENAI_IMAGE_MODEL || 'gpt-image-1').trim()
    const size = studioAspectToOpenAISize(aspectRatio, studioModel)
    const editReferenceAbsPaths = normalizedRefs
      .map((u) => resolveStudioReferenceFilePath(u, tenantId))
      .filter((p): p is string => Boolean(p))
    const useImageEditsPipeline =
      editReferenceAbsPaths.length > 0 &&
      studioModelSupportsImageEdits(studioModel) &&
      process.env.STUDIO_DISABLE_IMAGE_EDITS !== '1'

    const referencePriceBlob = referenceProducts
      .flatMap((p) => [p.priceBrlFormatted, p.comparePriceBrlFormatted].filter(Boolean))
      .join(' ')
    const hasCriticalOfferCopy = /(r\$\s*\d|oferta|promo|promoção|de\s*r\$|por\s*r\$)/i.test(
      `${sceneNotes || ''} ${artText || ''} ${referencePriceBlob}`
    )
    const guarded = await generateStudioImageBufferWithGuard({
      prompt,
      size,
      sceneNotes,
      artText,
      enableGuard: hasCriticalOfferCopy,
      allowRetry: hasCriticalOfferCopy,
      editReferenceAbsPaths: useImageEditsPipeline ? editReferenceAbsPaths : null,
      editInputFidelity: useReferenceArt ? 'high' : 'low',
    })
    let imageBuffer = guarded.buffer

    let logoOverlayApplied = false
    if (addLogo) {
      const composed = await compositeTenantLogoOnStudioPng(imageBuffer, {
        logoUrl: tenant.logo,
        tenantId,
      })
      imageBuffer = composed.buffer
      logoOverlayApplied = composed.applied
    }

    const saved = saveStudioImagePng(tenantId, imageBuffer)
    absolutePath = saved.absolutePath
    const publicUrl = saved.url

    let chargeType: 'free' | 'paid' = 'paid'

    const creative = await prisma.$transaction(async (tx) => {
      const freeHit = await tx.tenant.updateMany({
        where: {
          id: tenantId,
          studioFreeGenerationsConsumed: { lt: STUDIO_FREE_IMAGE_GENERATIONS_LIFETIME },
        },
        data: { studioFreeGenerationsConsumed: { increment: 1 } },
      })

      if (freeHit.count === 1) {
        chargeType = 'free'
      } else {
        const paidHit = await tx.tenant.updateMany({
          where: { id: tenantId, studioImageCredits: { gte: 1 } },
          data: { studioImageCredits: { decrement: 1 } },
        })
        if (paidHit.count !== 1) {
          throw new Error('STUDIO_DEBIT_CONFLICT')
        }
        chargeType = 'paid'
      }

      const snapshot = JSON.stringify({
        aspectRatio,
        sceneNotes,
        artText,
        styleMode,
        addLogo,
        trafficMargin,
        brandProfileId: project.brandProfileId,
        chargeType,
        size,
        imageModel: studioModel,
        imageQuality: process.env.STUDIO_OPENAI_IMAGE_QUALITY?.trim() || 'medium',
        tenantContextUsed: useTenantContext,
        contextStats: {
          productsSampled: tenantBrief?.productLines.length || 0,
          activePromotions: tenantBrief?.promotionLines.length || 0,
          campaigns: tenantBrief?.campaignLines.length || 0,
          hasLogo: Boolean(tenantBrief?.hasLogoRegistered),
        },
        referenceImagesCount: normalizedRefs.length,
        referenceVisionUsed: Boolean(referenceGuidance?.trim()),
        referenceProductIdsCount: referenceProducts.length,
        referenceProductIncludePrices,
        useReferenceArt,
        referencePoseFreedom: Boolean(body.referencePoseFreedom),
        logoOverlayApplied,
        promptRefinementUsed: Boolean(promptRefinement),
        generationAttempts: guarded.attempts,
        guardEnabled: hasCriticalOfferCopy,
        guardValidation: guarded.validation,
        imagePipeline: guarded.pipelineUsed,
        editReferenceFiles: editReferenceAbsPaths.length,
      })

      return tx.studioCreative.create({
        data: {
          projectId,
          aspectRatio,
          sceneNotes,
          artText,
          styleMode,
          addLogo,
          trafficMargin,
          imageUrl: publicUrl,
          promptSnapshot: snapshot,
        },
      })
    })

    const refreshed = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { studioImageCredits: true, studioFreeGenerationsConsumed: true },
    })

    const wallet = refreshed
      ? {
          remainingFree: studioRemainingFreeGenerations(refreshed.studioFreeGenerationsConsumed),
          purchasedCredits: refreshed.studioImageCredits,
          disposable: studioDisposableGenerations(
            refreshed.studioFreeGenerationsConsumed,
            refreshed.studioImageCredits
          ),
        }
      : null

    absolutePath = null

    return NextResponse.json({
      creative: {
        ...creative,
        createdAt: creative.createdAt.toISOString(),
      },
      chargeType,
      wallet,
    })
  } catch (error) {
    if (absolutePath) {
      try {
        fs.unlinkSync(absolutePath)
      } catch {
        //
      }
    }

    const msg = error instanceof Error ? error.message : ''
    if (msg === 'STUDIO_DEBIT_CONFLICT') {
      return NextResponse.json(
        {
          error: 'Saldo insuficiente ou alterado enquanto a imagem era gerada. Atualize a página e tente novamente.',
          code: 'STUDIO_DEBIT_CONFLICT',
        },
        { status: 409 }
      )
    }

    console.error('[studio/creatives POST]', error)
    const readable =
      error instanceof Error ? error.message : 'Erro ao gerar criativo'

    const isOpenAi = readable.includes('OpenAI')
    const isKey = readable.includes('OPENAI_API_KEY')

    return NextResponse.json(
      {
        error: isKey
          ? 'Geração de imagem indisponível: configure OPENAI_API_KEY no servidor.'
          : readable || 'Erro ao gerar imagem',
        code: isOpenAi ? 'OPENAI_IMAGE_ERROR' : 'STUDIO_GENERATION_FAILED',
      },
      { status: 500 }
    )
  }
}
