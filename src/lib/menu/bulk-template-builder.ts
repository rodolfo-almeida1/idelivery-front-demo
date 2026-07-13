import {
  cloneDefaultGroups,
  getMenuTemplate,
  storedGroupsToComposerDraft,
  type MenuTemplateKey,
  type StoredOptionGroup,
  type TemplateSelectionType,
} from '@/lib/menu/menu-templates'

export type BulkTemplateItemDraft = {
  id: string
  name: string
  price: string
}

export type BulkTemplateGroupDraft = {
  id: string
  key: string
  name: string
  selectionType: TemplateSelectionType
  minRequired: string
  maxAllowed: string
  items: BulkTemplateItemDraft[]
}

export type CustomMenuSetupPayload = {
  groups: StoredOptionGroup[]
  items: Array<{
    name: string
    price: number
    kind: 'GROUP' | 'RECHEIO' | 'EXTRA'
    groupKey: string | null
  }>
}

function slugKey(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'etapa'
}

function newId(): string {
  return `g-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
}

export function menuTemplateToBuilderDraft(templateKey: MenuTemplateKey): BulkTemplateGroupDraft[] {
  const template = getMenuTemplate(templateKey)
  if (!template?.defaultGroups?.length) return []
  const stored = cloneDefaultGroups(template)
  return storedGroupsToComposerDraft(stored).map((g) => ({
    id: newId(),
    key: g.key,
    name: g.name,
    selectionType: g.selectionType,
    minRequired: g.minRequired,
    maxAllowed: g.maxAllowed,
    items: g.items.map((item) => ({
      id: newId(),
      name: item.name,
      price: item.price,
    })),
  }))
}

export function createEmptyGroupDraft(order: number): BulkTemplateGroupDraft {
  const name = `Etapa ${order + 1}`
  return {
    id: newId(),
    key: slugKey(name),
    name,
    selectionType: 'CHECKBOX',
    minRequired: '0',
    maxAllowed: '',
    items: [{ id: newId(), name: '', price: '' }],
  }
}

export function builderDraftToCustomSetup(draft: BulkTemplateGroupDraft[]): CustomMenuSetupPayload {
  const groups: StoredOptionGroup[] = []
  const items: CustomMenuSetupPayload['items'] = []

  draft.forEach((group, idx) => {
    const key = slugKey(group.key || group.name)
    const name = group.name.trim() || `Etapa ${idx + 1}`
    if (!name) return

    const minRequired = group.minRequired.trim() ? Math.max(0, Number(group.minRequired) || 0) : 0
    const maxAllowed = group.maxAllowed.trim() ? Math.max(0, Number(group.maxAllowed) || 0) : null

    groups.push({
      key,
      name,
      selectionType: group.selectionType,
      minRequired,
      maxAllowed,
      includedCount: group.selectionType === 'RADIO' ? 1 : 0,
      order: idx,
      autoAdvance: group.selectionType === 'RADIO',
    })

    for (const item of group.items) {
      const itemName = item.name.trim()
      if (!itemName) continue
      const price = Math.max(0, Number(String(item.price).replace(',', '.')) || 0)
      items.push({
        name: itemName,
        price,
        kind: 'GROUP',
        groupKey: key,
      })
    }
  })

  return { groups, items }
}
