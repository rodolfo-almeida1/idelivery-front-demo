const merchantStatusUrl = (merchantId: string) =>
  `https://merchant-api.ifood.com.br/merchant/v1.0/merchants/${encodeURIComponent(merchantId)}/status`

/** GET /merchants/{id}/status — presença/validações da loja (homologação conectividade). */
export async function fetchIfoodMerchantStatus(
  accessToken: string,
  merchantId: string,
): Promise<{ ok: boolean; status: number }> {
  try {
    const res = await fetch(merchantStatusUrl(merchantId), {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        accept: 'application/json',
      },
      cache: 'no-store',
    })
    return { ok: res.ok || res.status === 204, status: res.status }
  } catch {
    return { ok: false, status: 0 }
  }
}
