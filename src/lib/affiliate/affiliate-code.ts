import { randomBytes } from 'crypto'

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

function randomSegment(length: number): string {
  const buf = randomBytes(length)
  let s = ''
  for (let i = 0; i < length; i++) {
    s += ALPHABET[buf[i]! % ALPHABET.length]
  }
  return s
}

/**
 * Gera códigos no formato REF + 6 caracteres (ex.: REF7K2M9P).
 */
export async function createUniqueAffiliateCode(
  isTaken: (code: string) => Promise<boolean>
): Promise<string> {
  for (let i = 0; i < 80; i++) {
    const code = `REF${randomSegment(6)}`
    if (!(await isTaken(code))) {
      return code
    }
  }
  throw new Error('Não foi possível gerar código de afiliado único')
}
