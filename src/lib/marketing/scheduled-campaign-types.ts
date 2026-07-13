export type ScheduledCampaignContentMode = 'TEXT' | 'IMAGE' | 'IMAGE_TEXT'

export type ScheduledCampaignAudience =
  | 'ALL'
  | 'NEW'
  | 'RETURNING'
  | 'INACTIVE'
  | 'FREQUENCY'

export const SCHEDULED_CONTENT_MODE_OPTIONS: {
  value: ScheduledCampaignContentMode
  label: string
  description: string
}[] = [
  { value: 'TEXT', label: 'Só texto', description: 'Mensagem de texto no WhatsApp' },
  { value: 'IMAGE', label: 'Só imagem', description: 'Envia apenas a foto (sem legenda)' },
  {
    value: 'IMAGE_TEXT',
    label: 'Imagem + texto',
    description: 'Foto com a mensagem como legenda',
  },
]

export const SCHEDULED_AUDIENCE_OPTIONS: {
  value: ScheduledCampaignAudience
  label: string
  description: string
}[] = [
  { value: 'ALL', label: 'Todos os contatos', description: 'Quem conversou no WhatsApp da loja' },
  { value: 'NEW', label: 'Ainda não compraram', description: 'Nunca finalizaram um pedido' },
  { value: 'RETURNING', label: 'Já compraram', description: 'Clientes com pelo menos 1 pedido' },
  {
    value: 'FREQUENCY',
    label: 'Sumidos (14–60 dias)',
    description: 'Já pediram, mas estão há 2 semanas a 2 meses sem comprar',
  },
  {
    value: 'INACTIVE',
    label: 'Inativos (90+ dias)',
    description: 'Clientes que não compram há 3 meses ou mais',
  },
]

export function normalizeScheduledContentMode(raw: unknown): ScheduledCampaignContentMode {
  if (raw === 'IMAGE' || raw === 'IMAGE_TEXT') return raw
  return 'TEXT'
}

export function normalizeScheduledAudience(raw: unknown): ScheduledCampaignAudience {
  if (
    raw === 'NEW' ||
    raw === 'RETURNING' ||
    raw === 'INACTIVE' ||
    raw === 'FREQUENCY'
  ) {
    return raw
  }
  return 'ALL'
}

export function validateScheduledCampaignInput(input: {
  contentMode: ScheduledCampaignContentMode
  message: string
  imageUrl: string | null
}): string | null {
  const message = input.message.trim()
  const imageUrl = input.imageUrl?.trim() || null
  if (input.contentMode === 'TEXT' && !message) {
    return 'Escreva a mensagem ou gere com IA'
  }
  if (input.contentMode === 'IMAGE' && !imageUrl) {
    return 'Adicione uma imagem para o modo "Só imagem"'
  }
  if (input.contentMode === 'IMAGE_TEXT') {
    if (!imageUrl) return 'Adicione uma imagem para o modo "Imagem + texto"'
    if (!message) return 'Escreva a legenda da imagem ou gere com IA'
  }
  return null
}
