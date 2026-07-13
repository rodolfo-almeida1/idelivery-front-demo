import type { PrismaClient } from '@prisma/client'
import { normalizeByoRecheiosToComplementLibraryForTenant } from '@/lib/menu/normalize-byo-recheios-to-complement-library'
import { normalizeImportedCustomGroupsToComplementLibraryForTenant } from '@/lib/menu/normalize-imported-groups-to-complement-library'

export type NormalizeAllComplementsResult = {
  importedGroups: { productsUpdated: number; groupsAppendedToLibrary: number }
  byoRecheios: { productsUpdated: number; groupsAppendedToLibrary: number }
}

/** Orquestra normalização pós-importação para o editor de cardápio (biblioteca + tags). */
export async function normalizeAllComplementsToLibraryForTenant(
  prisma: PrismaClient,
  tenantId: string,
  opts?: { log?: (msg: string) => void }
): Promise<NormalizeAllComplementsResult> {
  const importedGroups = await normalizeImportedCustomGroupsToComplementLibraryForTenant(
    prisma,
    tenantId,
    opts
  )
  const byoRecheios = await normalizeByoRecheiosToComplementLibraryForTenant(prisma, tenantId, opts)
  return { importedGroups, byoRecheios }
}
