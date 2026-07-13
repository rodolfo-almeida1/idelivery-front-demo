import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/auth/config'
import { prisma } from '@/lib/prisma/client'
import { sendResendTransactionalEmail } from '@/lib/email/resend-transactional'

/** Envia e-mail de aviso ao admin sobre pilotos pendentes há mais de 24h (ou disparo manual). */
export async function POST(request: NextRequest) {
  await requireRole('SUPER_ADMIN')

  const body = await request.json().catch(() => ({}))
  const adminEmail = String(body.adminEmail || process.env.ADMIN_EMAIL || '').trim()

  if (!adminEmail) return NextResponse.json({ error: 'adminEmail obrigatório ou configure ADMIN_EMAIL no .env' }, { status: 400 })

  const threshold = new Date(Date.now() - 24 * 60 * 60 * 1000)
  const pending = await prisma.driverAccount.findMany({
    where: { isPoolApproved: false, createdAt: { lt: threshold } },
    select: { id: true, name: true, phone: true, createdAt: true },
    orderBy: { createdAt: 'asc' },
  })

  if (pending.length === 0)
    return NextResponse.json({ ok: true, message: 'Nenhum piloto pendente há mais de 24h.' })

  const rows = pending
    .map(
      (p) =>
        `<tr>
          <td style="padding:6px 12px">${p.name}</td>
          <td style="padding:6px 12px">${p.phone}</td>
          <td style="padding:6px 12px">${new Date(p.createdAt).toLocaleDateString('pt-BR')}</td>
        </tr>`
    )
    .join('')

  const html = `
    <h2 style="font-family:sans-serif;color:#f97316">Pilotos aguardando aprovação</h2>
    <p style="font-family:sans-serif">${pending.length} piloto(s) cadastrado(s) há mais de 24 horas sem aprovação:</p>
    <table border="1" cellspacing="0" style="border-collapse:collapse;font-family:sans-serif;font-size:13px">
      <thead><tr style="background:#f1f5f9">
        <th style="padding:6px 12px">Nome</th>
        <th style="padding:6px 12px">Telefone</th>
        <th style="padding:6px 12px">Cadastro</th>
      </tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <p style="font-family:sans-serif;margin-top:16px">
      <a href="${process.env.NEXT_PUBLIC_ENTREGAS_URL || 'https://entregas.idelivery.app'}" style="color:#f97316">
        Acessar painel → Plataforma Entregadores
      </a>
    </p>
  `

  const result = await sendResendTransactionalEmail({
    to: [adminEmail],
    subject: `[iDelivery] ${pending.length} piloto(s) aguardando aprovação`,
    html,
  })

  return NextResponse.json({ ok: result.sent, pending: pending.length, emailResult: result })
}
