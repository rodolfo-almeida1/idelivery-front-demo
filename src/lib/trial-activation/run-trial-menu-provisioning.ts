/**
 * Job assíncrono de import de cardápio após provisionamento do trial.
 * Chamado com `void` após o submit da API — não bloqueia a resposta HTTP.
 */
import { prisma } from '@/lib/prisma/client'
import { updateTrialProvisioningStatus } from './provision-trial-tenant'
import { applyNormalizedMenuToTenant } from '@/lib/menu-import/apply-menu-to-tenant'
import { fetchAnotaMenuPayload, normalizeAnotaPayload, isAnotaUrl } from '@/lib/menu-import/anota-catalog'
import {
  fetchIfoodMenuPayload,
  isIfoodMenuUrl,
  normalizeIfoodPayload,
} from '@/lib/menu-import/ifood-catalog'
import type { MenuInput } from './provision-trial-tenant'
import type { NormalizedMenu } from '@/lib/menu-import/types'
import { cleanMenu } from '@/lib/menu-import/clean-menu'

function parseJsonSafe(input: string): any | null {
  try {
    return JSON.parse(input)
  } catch {
    const match = input.match(/\{[\s\S]*\}/)
    if (!match) return null
    try {
      return JSON.parse(match[0])
    } catch {
      return null
    }
  }
}

async function fetchAndNormalizeUrl(url: string): Promise<NormalizedMenu | null> {
  // Anota AI
  if (isAnotaUrl(url)) {
    const payload = await fetchAnotaMenuPayload(url)
    if (payload) {
      const parsed = parseJsonSafe(payload)
      if (parsed) {
        const normalized = normalizeAnotaPayload(parsed)
        if (normalized) return cleanMenu(normalized)
      }
    }
    return null
  }

  // iFood
  if (isIfoodMenuUrl(url)) {
    const payload = await fetchIfoodMenuPayload(url)
    if (payload) {
      const parsed = parseJsonSafe(payload)
      if (parsed) {
        const normalized = normalizeIfoodPayload(parsed)
        if (normalized) return cleanMenu(normalized)
      }
    }
    return null
  }

  // Outras URLs — tentativa simples de fetch JSON
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json,*/*', 'User-Agent': 'iDeliveryImporter/1.0' },
      cache: 'no-store',
    })
    if (!res.ok) return null
    const text = await res.text()
    const parsed = parseJsonSafe(text)
    if (parsed?.categories && Array.isArray(parsed.categories)) {
      return cleanMenu(parsed as NormalizedMenu)
    }
  } catch {
    // Falha silenciosa — status vai para MENU_FAILED
  }

  return null
}

export async function runTrialMenuProvisioning(input: {
  tenantId: string
  menu: MenuInput
}): Promise<void> {
  const { tenantId, menu } = input
  const startMs = Date.now()

  console.log(`[trial-menu] Iniciando job para tenant=${tenantId} source=${menu.source}`)

  if (menu.source === 'SKIP') {
    await updateTrialProvisioningStatus(tenantId, { provisioningStatus: 'MENU_SKIPPED' })
    return
  }

  if (menu.source === 'ASSISTED') {
    // Para modo assistido: salva brief nas notes e marca revisão admin
    // O rascunho gerado por IA é feito pelo admin na fila (não auto-apply)
    await updateTrialProvisioningStatus(tenantId, {
      provisioningStatus: 'NEEDS_ADMIN_REVIEW',
      assistedBrief: menu.brief || '',
      assistedFileUrl: menu.fileUrl || null,
      assistedFileMimeType: menu.fileMimeType || null,
    })
    return
  }

  // Para URL ou FILE: tenta import automático
  await updateTrialProvisioningStatus(tenantId, { provisioningStatus: 'MENU_IMPORTING' })

  try {
    let normalizedMenu: NormalizedMenu | null = null

    if (
      menu.source === 'ANOTA_URL' ||
      menu.source === 'IFOOD_URL' ||
      menu.source === 'OTHER_URL'
    ) {
      normalizedMenu = await fetchAndNormalizeUrl(menu.url)
    } else if (menu.source === 'FILE') {
      // Para arquivos: usa a URL salva no upload (processamento delegado ao admin se base64 não disponível)
      if (menu.fileUrl) {
        // Tenta tratar como JSON direto
        try {
          const res = await fetch(menu.fileUrl, { cache: 'no-store' })
          if (res.ok) {
            const text = await res.text()
            const parsed = parseJsonSafe(text)
            if (parsed?.categories) {
              normalizedMenu = cleanMenu(parsed as NormalizedMenu)
            }
          }
        } catch {
          // Arquivo não acessível por URL — deixa para revisão admin
        }
      }

      if (!normalizedMenu) {
        // Arquivo precisará de revisão manual (PDF/imagem)
        await updateTrialProvisioningStatus(tenantId, {
          provisioningStatus: 'NEEDS_ADMIN_REVIEW',
          provisioningError: 'Arquivo enviado requer processamento manual (PDF/imagem).',
        })
        return
      }
    }

    if (!normalizedMenu || normalizedMenu.categories.length === 0) {
      await updateTrialProvisioningStatus(tenantId, {
        provisioningStatus: 'MENU_FAILED',
        provisioningError: 'Não foi possível extrair itens do cardápio. Verifique o link e tente novamente.',
      })
      return
    }

    const result = await applyNormalizedMenuToTenant({
      tenantId,
      menu: normalizedMenu,
      overwriteExisting: false,
    })

    await updateTrialProvisioningStatus(tenantId, {
      provisioningStatus: 'MENU_APPLIED',
      provisioningError: null,
      menuImportStats: result,
    })

    const elapsed = Date.now() - startMs
    console.log(`[trial-menu] MENU_APPLIED tenant=${tenantId} source=${menu.source} elapsed=${elapsed}ms`, result)
  } catch (err: any) {
    const elapsed = Date.now() - startMs
    console.error(`[trial-menu] MENU_FAILED tenant=${tenantId} source=${menu.source} elapsed=${elapsed}ms:`, err)
    await updateTrialProvisioningStatus(tenantId, {
      provisioningStatus: 'MENU_FAILED',
      provisioningError: err?.message || 'Erro inesperado no import.',
    }).catch(() => {})
  }
}
