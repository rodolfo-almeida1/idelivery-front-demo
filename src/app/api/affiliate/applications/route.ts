import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'

function sanitizeWhatsapp(value: string) {
  return value.replace(/\D+/g, '')
}

function sanitizeInstagram(value: string) {
  const trimmed = value.trim()
  if (!trimmed) return ''
  const withoutAt = trimmed.startsWith('@') ? trimmed.slice(1) : trimmed
  return withoutAt.replace(/\s+/g, '')
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const fullName = String(body.fullName || '').trim()
    const instagramHandle = sanitizeInstagram(String(body.instagramHandle || ''))
    const whatsapp = sanitizeWhatsapp(String(body.whatsapp || ''))
    const notes = String(body.notes || '').trim()

    if (!fullName || fullName.length < 3) {
      return NextResponse.json({ error: 'Informe um nome válido (mín. 3 caracteres).' }, { status: 400 })
    }

    if (!instagramHandle || instagramHandle.length < 2) {
      return NextResponse.json({ error: 'Informe um perfil do Instagram válido.' }, { status: 400 })
    }

    if (!whatsapp || whatsapp.length < 10) {
      return NextResponse.json({ error: 'Informe um WhatsApp válido com DDD.' }, { status: 400 })
    }

    const created = await prisma.affiliateApplication.create({
      data: {
        fullName,
        instagramHandle,
        whatsapp,
        notes: notes || null,
      },
      select: {
        id: true,
        status: true,
        createdAt: true,
      },
    })

    return NextResponse.json({ application: created }, { status: 201 })
  } catch (error) {
    console.error('[POST /api/affiliate/applications]', error)
    return NextResponse.json({ error: 'Erro ao enviar cadastro de afiliado.' }, { status: 500 })
  }
}
