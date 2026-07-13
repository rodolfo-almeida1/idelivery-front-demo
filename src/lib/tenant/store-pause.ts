const BR_TZ = 'America/Sao_Paulo'

/** Formata horário de retorno da pausa para mensagens ao cliente (fuso Brasília). */
export function formatStorePausedResumePortuguese(resumeAt: Date): string {
  const d = resumeAt instanceof Date ? resumeAt : new Date(resumeAt)
  if (Number.isNaN(d.getTime())) return 'em breve'

  const now = new Date()
  const fmtDate = (date: Date) =>
    date.toLocaleDateString('pt-BR', { timeZone: BR_TZ, day: '2-digit', month: '2-digit', year: 'numeric' })
  const fmtTime = (date: Date) =>
    date.toLocaleTimeString('pt-BR', { timeZone: BR_TZ, hour: '2-digit', minute: '2-digit', hour12: false })

  const todayStr = fmtDate(now)
  const targetStr = fmtDate(d)
  const timeStr = fmtTime(d)

  if (targetStr === todayStr) {
    return `hoje às ${timeStr}`
  }

  const tomorrow = new Date(now)
  tomorrow.setDate(tomorrow.getDate() + 1)
  if (targetStr === fmtDate(tomorrow)) {
    return `amanhã às ${timeStr}`
  }

  const weekday = d.toLocaleDateString('pt-BR', { timeZone: BR_TZ, weekday: 'long' })
  return `${weekday} às ${timeStr}`
}

export function buildStorePausedCustomerMessage(storeName: string, resumeAt: Date | null | undefined): string {
  const name = storeName.trim() || 'A loja'
  const when = resumeAt ? formatStorePausedResumePortuguese(resumeAt) : 'em breve'
  return (
    `A *${name}* está com muitos pedidos no momento e pausou novos atendimentos. ⏸️\n\n` +
    `Previsão para voltar a aceitar pedidos: *${when}*.\n\n` +
    `Obrigado pela compreensão — pode nos chamar de novo depois desse horário!`
  )
}

export function isStorePauseExpired(
  storePaused: boolean,
  storePausedUntil: Date | null | undefined,
  now = new Date()
): boolean {
  if (!storePaused) return false
  if (!storePausedUntil) return false
  return storePausedUntil.getTime() <= now.getTime()
}
