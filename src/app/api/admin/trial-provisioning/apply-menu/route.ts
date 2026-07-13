import { NextRequest, NextResponse } from 'next/server'
import { getToken } from 'next-auth/jwt'
import { prisma } from '@/lib/prisma/client'
import { applyNormalizedMenuToTenant } from '@/lib/menu-import/apply-menu-to-tenant'
import { buildAssistedMenuDraft } from '@/lib/menu-import/build-assisted-draft'
import { updateTrialProvisioningStatus } from '@/lib/trial-activation/provision-trial-tenant'
import { splitSalesContactInternalNotes } from '@/lib/marketing/sales-contact-internal-notes'
import { createAuditLog } from '@/lib/utils/audit'
import { AuditAction } from '@prisma/client'
import type { NormalizedMenu } from '@/lib/menu-import/types'
import { runTrialMenuProvisioning } from '@/lib/trial-activation/run-trial-menu-provisioning'
import type { MenuInput } from '@/lib/trial-activation/provision-trial-tenant'

export async function POST(request: NextRequest) {
  try {
    const jwt = await getToken({ req: request, secret: process.env.NEXTAUTH_SECRET })
    if (!jwt || jwt.role !== 'SUPER_ADMIN') {
      return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })
    }

    const body = await request.json().catch(() => ({})) as Record<string, unknown>
    const tenantId = typeof body.tenantId === 'string' ? body.tenantId.trim() : ''
    const action = typeof body.action === 'string' ? body.action : 'auto'
    // action: 'auto' = tenta re-rodar o job | 'apply_draft' = aplica o rascunho IA existente

    if (!tenantId) {
      return NextResponse.json({ error: 'tenantId é obrigatório.' }, { status: 400 })
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true, name: true },
    })
    if (!tenant) {
      return NextResponse.json({ error: 'Tenant não encontrado.' }, { status: 404 })
    }

    const contact = await (prisma as any).salesOnboardingContact.findUnique({
      where: { tenantId },
      select: { internalNotes: true },
    })
    const { structured } = splitSalesContactInternalNotes(contact?.internalNotes)

    if (action === 'apply_draft') {
      // Aplica o rascunho de IA já existente nas notes
      const draft = structured.assistedMenuDraft
      if (!Array.isArray(draft) || draft.length === 0) {
        return NextResponse.json({ error: 'Nenhum rascunho de cardápio encontrado nas notas.' }, { status: 400 })
      }

      const menuToApply: NormalizedMenu = { categories: draft as any }
      const result = await applyNormalizedMenuToTenant({
        tenantId,
        menu: menuToApply,
        overwriteExisting: false,
      })

      await updateTrialProvisioningStatus(tenantId, {
        provisioningStatus: 'MENU_APPLIED',
        provisioningError: null,
        menuImportStats: result,
        menuAppliedAt: new Date().toISOString(),
        menuAppliedBy: String(jwt.sub || jwt.email || 'admin'),
      })

      await createAuditLog({
        action: AuditAction.UPDATE,
        entityType: 'Tenant',
        entityId: tenantId,
        userId: String(jwt.sub || ''),
        changes: { trialAction: 'trial_apply_menu_draft', result },
      })

      return NextResponse.json({ success: true, action: 'apply_draft', imported: result })
    }

    if (action === 'generate_assisted') {
      // Gera rascunho IA a partir do brief e depois aplica (modo assistido)
      const brief = typeof structured.assistedBrief === 'string' ? structured.assistedBrief : ''
      if (!brief) {
        return NextResponse.json({ error: 'Nenhum brief de onboarding assistido encontrado.' }, { status: 400 })
      }

      const draft = await buildAssistedMenuDraft({
        tenantId,
        assistedBrief: brief,
        file: structured.assistedFileMimeType && structured.assistedFileUrl
          ? {
              url: String(structured.assistedFileUrl),
              mimeType: String(structured.assistedFileMimeType),
            }
          : undefined,
      })

      const menuToApply: NormalizedMenu = { categories: draft.categories as any }
      const result = await applyNormalizedMenuToTenant({
        tenantId,
        menu: menuToApply,
        overwriteExisting: false,
      })

      await updateTrialProvisioningStatus(tenantId, {
        provisioningStatus: 'MENU_APPLIED',
        assistedMenuDraft: draft.categories,
        assistedMenuTotalProducts: draft.totalProducts,
        assistedMenuPendingPrices: draft.pendingPricesCount,
        assistedMenuDraftSource: draft.sourceType,
        assistedMenuDraftGeneratedAt: new Date().toISOString(),
        provisioningError: null,
        menuImportStats: result,
        menuAppliedAt: new Date().toISOString(),
        menuAppliedBy: String(jwt.sub || jwt.email || 'admin'),
      })

      await createAuditLog({
        action: AuditAction.UPDATE,
        entityType: 'Tenant',
        entityId: tenantId,
        userId: String(jwt.sub || ''),
        changes: { trialAction: 'trial_generate_and_apply_menu', result },
      })

      return NextResponse.json({ success: true, action: 'generate_assisted', imported: result, draftStats: { total: draft.totalProducts, pending: draft.pendingPricesCount } })
    }

    // action: 'auto' — re-roda o job completo
    const menuSource = structured.menuSource as string | undefined
    if (!menuSource || menuSource === 'SKIP') {
      return NextResponse.json({ error: 'Fonte do cardápio não definida ou SKIP — nada para re-importar.' }, { status: 400 })
    }

    let menuInput: MenuInput
    if (menuSource === 'ASSISTED') {
      menuInput = {
        source: 'ASSISTED',
        brief: typeof structured.assistedBrief === 'string' ? structured.assistedBrief : '',
        fileUrl: typeof structured.assistedFileUrl === 'string' ? structured.assistedFileUrl : undefined,
        fileMimeType: typeof structured.assistedFileMimeType === 'string' ? structured.assistedFileMimeType : undefined,
      }
    } else if (menuSource === 'FILE') {
      menuInput = {
        source: 'FILE',
        fileUrl: typeof structured.menuSourceUrl === 'string' ? structured.menuSourceUrl : '',
        fileMimeType: typeof structured.menuFileMimeType === 'string' ? structured.menuFileMimeType : '',
        fileName: typeof structured.menuFileName === 'string' ? structured.menuFileName : undefined,
      }
    } else {
      menuInput = {
        source: menuSource as 'ANOTA_URL' | 'IFOOD_URL' | 'OTHER_URL',
        url: typeof structured.menuSourceUrl === 'string' ? structured.menuSourceUrl : '',
      }
    }

    await runTrialMenuProvisioning({ tenantId, menu: menuInput })

    await createAuditLog({
      action: AuditAction.UPDATE,
      entityType: 'Tenant',
      entityId: tenantId,
      userId: String(jwt.sub || ''),
      changes: { trialAction: 'trial_rerun_menu_job', menuSource },
    })

    return NextResponse.json({ success: true, action: 'auto', message: 'Job de import re-executado.' })
  } catch (error: any) {
    console.error('[admin/trial-provisioning/apply-menu] erro:', error)
    return NextResponse.json({ error: error?.message || 'Erro interno.' }, { status: 500 })
  }
}
