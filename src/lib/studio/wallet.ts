import { STUDIO_FREE_IMAGE_GENERATIONS_LIFETIME } from '@/lib/studio/constants'

export function studioRemainingFreeGenerations(freeConsumed: number): number {
  return Math.max(0, STUDIO_FREE_IMAGE_GENERATIONS_LIFETIME - Math.max(0, freeConsumed))
}

/** Quantas gerações o lojista pode disparar agora (grátis restantes + créditos). */
export function studioDisposableGenerations(freeConsumed: number, purchasedCredits: number): number {
  return studioRemainingFreeGenerations(freeConsumed) + Math.max(0, purchasedCredits)
}
