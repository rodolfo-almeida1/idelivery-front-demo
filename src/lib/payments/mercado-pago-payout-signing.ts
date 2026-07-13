import { createPrivateKey, createSign, sign as cryptoSign } from 'crypto'

/** PEM em .env costuma usar `\n` literal em uma linha só. */
export function normalizeMultilinePem(value: string): string {
  return value.trim().replace(/\\n/g, '\n')
}

export type PayoutSignAlgorithm = 'ed25519' | 'rsa-sha256' | 'rsa-sha512'

/**
 * Doc oficial Payouts "Ir para produção": Ed25519 + assinatura do corpo em bytes → Base64 no header X-Signature.
 * @see https://www.mercadopago.com.br/developers/pt/docs/payouts/go-to-production
 */
export function signPayoutPayloadBase64(
  payloadUtf8: string,
  privateKeyPem: string
): { ok: true; base64: string; algorithm: PayoutSignAlgorithm } | { ok: false; error: string } {
  try {
    const pem = normalizeMultilinePem(privateKeyPem)
    const key = createPrivateKey(pem)
    const body = Buffer.from(payloadUtf8, 'utf8')
    const algoEnv = (process.env.MP_PAYOUT_SIGNING_ALGORITHM || '').trim().toLowerCase()
    const wantRsa =
      algoEnv === 'rsa' || algoEnv === 'rsa-sha256' || algoEnv === 'sha256' || algoEnv === 'rsa-sha512'

    if (key.asymmetricKeyType === 'ed25519') {
      if (wantRsa) {
        return {
          ok: false,
          error:
            'Chave Ed25519 incompatível com MP_PAYOUT_SIGNING_ALGORITHM pedindo RSA. Remova a variável ou use chave RSA.',
        }
      }
      const sigBuf = cryptoSign(null, body, key)
      return { ok: true, base64: sigBuf.toString('base64'), algorithm: 'ed25519' }
    }

    if (key.asymmetricKeyType === 'rsa') {
      const digest =
        algoEnv === 'rsa-sha512' ||
        (process.env.MP_PAYOUT_SIGNING_DIGEST || '').toUpperCase().includes('512')
          ? 'RSA-SHA512'
          : 'RSA-SHA256'
      const s = createSign(digest)
      s.update(body)
      s.end()
      const buf = s.sign(key)
      return {
        ok: true,
        base64: buf.toString('base64'),
        algorithm: digest === 'RSA-SHA512' ? 'rsa-sha512' : 'rsa-sha256',
      }
    }

    return {
      ok: false,
      error: `Tipo de chave não suportado: ${key.asymmetricKeyType}. A documentação do MP usa Ed25519 (openssl genpkey -algorithm ed25519).`,
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    return { ok: false, error: msg }
  }
}
