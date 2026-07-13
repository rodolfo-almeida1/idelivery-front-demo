import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithEffectiveTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { getSalesWhatsAppIntegration, sendSalesWhatsAppMessage } from '@/lib/marketing/sales-whatsapp'
import {
  mergeSalesContactInternalNotes,
  splitSalesContactInternalNotes,
} from '@/lib/marketing/sales-contact-internal-notes'
import {
  buildAssistedMenuDraft,
  sanitizeDraft,
  type AssistedFileInput,
  type DraftCategory,
} from '@/lib/menu-import/build-assisted-draft'

type OnboardingMode = 'ASSISTED' | 'SELF_SERVICE'

export async function GET() {
  try {
    const { session, tenantId } = await getSessionWithEffectiveTenant()
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Nao autorizado' }, { status: 401 })
    }

    const [contact, liveMenuProductCount, tenant] = await Promise.all([
      (prisma as any).salesOnboardingContact.findUnique({
        where: { tenantId },
        select: { internalNotes: true },
      }),
      prisma.product.count({ where: { tenantId } }),
      prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { onboardingCompleted: true },
      }),
    ])
    const notes = splitSalesContactInternalNotes(contact?.internalNotes).structured
    return NextResponse.json({
      onboardingCompleted: Boolean(tenant?.onboardingCompleted),
      liveMenuProductCount,
      mode: notes.onboardingMode === 'ASSISTED' ? 'ASSISTED' : notes.onboardingMode === 'SELF_SERVICE' ? 'SELF_SERVICE' : null,
      assistedBrief: typeof notes.assistedBrief === 'string' ? notes.assistedBrief : '',
      assistedFileName: typeof notes.assistedFileName === 'string' ? notes.assistedFileName : '',
      assistedSubmittedAt: typeof notes.assistedSubmittedAt === 'string' ? notes.assistedSubmittedAt : null,
      assistedMenuDraft: Array.isArray(notes.assistedMenuDraft) ? notes.assistedMenuDraft : [],
      assistedMenu: {
        totalProducts: typeof notes.assistedMenuTotalProducts === 'number' ? notes.assistedMenuTotalProducts : 0,
        pendingPrices: typeof notes.assistedMenuPendingPrices === 'number' ? notes.assistedMenuPendingPrices : 0,
        source: typeof notes.assistedMenuDraftSource === 'string' ? notes.assistedMenuDraftSource : null,
        error: typeof notes.assistedMenuDraftError === 'string' ? notes.assistedMenuDraftError : null,
      },
      trialIntakeSubmittedAt:
        typeof notes.trialIntakeSubmittedAt === 'string' ? notes.trialIntakeSubmittedAt : null,
    })
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Erro ao carregar modo de onboarding' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithEffectiveTenant()
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Nao autorizado' }, { status: 401 })
    }

    const body = await request.json().catch(() => ({}))
    const mode = String(body?.mode || '') as OnboardingMode
    if (mode !== 'ASSISTED' && mode !== 'SELF_SERVICE') {
      return NextResponse.json({ error: 'Modo invalido' }, { status: 400 })
    }

    const assistedBrief = String(body?.assistedBrief || '').trim().slice(0, 6000)
    const assistedFileName = String(body?.assistedFileName || '').trim().slice(0, 255)
    const assistedFile = (body?.assistedFile || {}) as AssistedFileInput
    const assistedFileUrl = String(assistedFile?.url || '').trim().slice(0, 1024)
    const assistedFileMimeType = String(assistedFile?.mimeType || '').trim().slice(0, 255)
    const assistedMenuDraftManual = Array.isArray(body?.assistedMenuDraft) ? body.assistedMenuDraft : null

    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true, name: true, phone: true },
    })
    if (!tenant) return NextResponse.json({ error: 'Tenant nao encontrado' }, { status: 404 })

    const prev = await (prisma as any).salesOnboardingContact.findUnique({
      where: { tenantId },
      select: { id: true, internalNotes: true, phone: true },
    })
    const prevSplit = splitSalesContactInternalNotes(prev?.internalNotes)
    const prevNotes = { ...prevSplit.structured }
    const nowIso = new Date().toISOString()

    const nextNotes: Record<string, unknown> = {
      ...prevNotes,
      onboardingMode: mode,
      onboardingModeUpdatedAt: nowIso,
    }
    if (mode === 'ASSISTED') {
      nextNotes.assistedBrief = assistedBrief
      nextNotes.assistedFileName = assistedFileName || null
      nextNotes.assistedFileUrl = assistedFileUrl || null
      nextNotes.assistedFileMimeType = assistedFileMimeType || null
      nextNotes.assistedSubmittedAt = nowIso

      if (assistedMenuDraftManual) {
        const draft = sanitizeDraft({ categories: assistedMenuDraftManual })
        nextNotes.assistedMenuDraft = draft.categories
        nextNotes.assistedMenuDraftSource = 'MANUAL'
        nextNotes.assistedMenuDraftGeneratedAt = nowIso
        nextNotes.assistedMenuTotalProducts = draft.totalProducts
        nextNotes.assistedMenuPendingPrices = draft.pendingPricesCount
        delete nextNotes.assistedMenuDraftError
      } else if (assistedBrief || assistedFile?.base64) {
        try {
          const draft = await buildAssistedMenuDraft({
            tenantId,
            assistedBrief,
            file: assistedFile,
          })
          nextNotes.assistedMenuDraft = draft.categories
          nextNotes.assistedMenuDraftSource = draft.sourceType
          nextNotes.assistedMenuDraftGeneratedAt = nowIso
          nextNotes.assistedMenuTotalProducts = draft.totalProducts
          nextNotes.assistedMenuPendingPrices = draft.pendingPricesCount
        } catch (error: any) {
          nextNotes.assistedMenuDraftError = error?.message || 'Falha ao gerar rascunho automatico'
        }
      }
    }

    const persistInternalNotes = () =>
      mergeSalesContactInternalNotes(nextNotes, prevSplit.freeformTail) ?? JSON.stringify(nextNotes)

    const phone = (tenant.phone || prev?.phone || `pending_${tenant.id}`).trim()
    const upserted = await (prisma as any).salesOnboardingContact.upsert({
      where: { tenantId },
      create: {
        tenantId,
        phone,
        status: mode === 'ASSISTED' ? 'HUMAN_ASSIGNED' : 'PENDING',
        internalNotes: persistInternalNotes(),
      },
      update: {
        phone,
        status: mode === 'ASSISTED' ? 'HUMAN_ASSIGNED' : undefined,
        internalNotes: persistInternalNotes(),
      },
    })

    // Envia confirmação no WhatsApp para onboarding assistido (uma única vez).
    const notifiedBefore = Boolean(prevNotes.assistedOptInNotifiedAt)
    if (mode === 'ASSISTED' && tenant.phone && !notifiedBefore) {
      const integration = await getSalesWhatsAppIntegration()
      const appHost = process.env.NEXT_PUBLIC_APP_DOMAIN || 'painel.idelivery.app'
      const intakeUrl = `https://${appHost}/ativar?from=onboarding&menuSource=ASSISTED`
      const message =
        `Perfeito! Voce optou por automatizar a criacao do cardapio da loja *${tenant.name}*.\n\n` +
        `Complete os dados da loja e do cardapio aqui:\n${intakeUrl}\n\n` +
        `Nossa equipe revisa e finaliza os detalhes em seguida.`
      const sent = await sendSalesWhatsAppMessage({
        toPhone: tenant.phone,
        message,
        integration: { ...integration, enabled: true },
      })

      if (sent.success) {
        nextNotes.assistedOptInNotifiedAt = nowIso
        await (prisma as any).salesOnboardingContact.update({
          where: { id: upserted.id },
          data: {
            internalNotes: persistInternalNotes(),
            lastAttemptAt: new Date(),
            lastError: null,
          },
        })
        await (prisma as any).salesOnboardingMessage.create({
          data: {
            contactId: upserted.id,
            stage: 'MANUAL',
            variant: null,
            message,
            wasSuccessful: true,
            error: null,
          },
        })
      }
    }

    return NextResponse.json({
      success: true,
      mode,
      assistedMenu: mode === 'ASSISTED'
        ? {
            totalProducts:
              typeof nextNotes.assistedMenuTotalProducts === 'number' ? nextNotes.assistedMenuTotalProducts : 0,
            pendingPrices:
              typeof nextNotes.assistedMenuPendingPrices === 'number' ? nextNotes.assistedMenuPendingPrices : 0,
            source:
              typeof nextNotes.assistedMenuDraftSource === 'string' ? nextNotes.assistedMenuDraftSource : null,
            error:
              typeof nextNotes.assistedMenuDraftError === 'string' ? nextNotes.assistedMenuDraftError : null,
          }
        : null,
      assistedMenuDraft: mode === 'ASSISTED' && Array.isArray(nextNotes.assistedMenuDraft) ? nextNotes.assistedMenuDraft : [],
    })
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Erro ao salvar modo de onboarding' }, { status: 500 })
  }
}

