import { createHash, randomInt } from 'node:crypto'
import { prisma } from '@/lib/prisma/client'
import { normalizeDigits } from '@/lib/utils/brazil-phone'
import { signMenuCustomerJwt } from '@/lib/menu/customer-menu-jwt'

const OTP_TTL_MS = 10 * 60 * 1000
const RESEND_COOLDOWN_MS = 45 * 1000
const MAX_OTP_ATTEMPTS = 5
const TRUST_TTL_MS = 365 * 24 * 60 * 60 * 1000

export function hashMenuDeviceId(deviceId: string): string {
  return createHash('sha256').update(`menu-device:${deviceId}`).digest('hex')
}

function hashOtpCode(code: string): string {
  return createHash('sha256').update(`menu-otp:${code}`).digest('hex')
}

export function normalizeMenuCustomerPhone(phone: string): string {
  return normalizeDigits(phone)
}

export async function createMenuDeviceOtpChallenge(input: {
  tenantId: string
  phone: string
  deviceId: string
}): Promise<
  | { ok: true; code: string; expiresInSec: number }
  | { ok: false; error: string; retryAfterMs?: number }
> {
  const phone = normalizeMenuCustomerPhone(input.phone)
  if (phone.length < 10) {
    return { ok: false, error: 'Informe um WhatsApp válido.' }
  }
  const deviceIdHash = hashMenuDeviceId(input.deviceId)
  const now = new Date()

  const recent = await prisma.customerMenuOtpChallenge.findFirst({
    where: {
      tenantId: input.tenantId,
      phone,
      deviceIdHash,
      createdAt: { gte: new Date(now.getTime() - RESEND_COOLDOWN_MS) },
    },
    orderBy: { createdAt: 'desc' },
    select: { createdAt: true },
  })
  if (recent) {
    const retryAfterMs = RESEND_COOLDOWN_MS - (now.getTime() - recent.createdAt.getTime())
    if (retryAfterMs > 0) {
      return {
        ok: false,
        error: 'Aguarde alguns segundos para solicitar um novo código.',
        retryAfterMs,
      }
    }
  }

  const code = String(randomInt(100000, 1000000))
  const expiresAt = new Date(now.getTime() + OTP_TTL_MS)

  await prisma.customerMenuOtpChallenge.deleteMany({
    where: { tenantId: input.tenantId, phone, deviceIdHash },
  })
  await prisma.customerMenuOtpChallenge.create({
    data: {
      tenantId: input.tenantId,
      phone,
      deviceIdHash,
      codeHash: hashOtpCode(code),
      expiresAt,
    },
  })

  return { ok: true, code, expiresInSec: Math.floor(OTP_TTL_MS / 1000) }
}

export async function confirmMenuDeviceOtp(input: {
  tenantId: string
  phone: string
  deviceId: string
  code: string
}): Promise<{ ok: true; sessionToken: string } | { ok: false; error: string }> {
  const phone = normalizeMenuCustomerPhone(input.phone)
  const deviceIdHash = hashMenuDeviceId(input.deviceId)
  const now = new Date()

  const challenge = await prisma.customerMenuOtpChallenge.findFirst({
    where: { tenantId: input.tenantId, phone, deviceIdHash },
    orderBy: { createdAt: 'desc' },
  })
  if (!challenge || challenge.expiresAt <= now) {
    return { ok: false, error: 'Código expirado. Solicite um novo código.' }
  }
  if (challenge.attempts >= MAX_OTP_ATTEMPTS) {
    return { ok: false, error: 'Muitas tentativas inválidas. Solicite um novo código.' }
  }
  if (challenge.codeHash !== hashOtpCode(String(input.code || '').trim())) {
    await prisma.customerMenuOtpChallenge.update({
      where: { id: challenge.id },
      data: { attempts: { increment: 1 } },
    })
    return { ok: false, error: 'Código inválido.' }
  }

  const expiresAt = new Date(now.getTime() + TRUST_TTL_MS)
  await prisma.$transaction([
    prisma.customerMenuOtpChallenge.deleteMany({
      where: { tenantId: input.tenantId, phone, deviceIdHash },
    }),
    prisma.customerMenuDeviceTrust.upsert({
      where: {
        tenantId_phone_deviceIdHash: {
          tenantId: input.tenantId,
          phone,
          deviceIdHash,
        },
      },
      create: {
        tenantId: input.tenantId,
        phone,
        deviceIdHash,
        verifiedAt: now,
        lastSeenAt: now,
        expiresAt,
      },
      update: {
        lastSeenAt: now,
        expiresAt,
      },
    }),
  ])

  const sessionToken = signMenuCustomerJwt({
    tenantId: input.tenantId,
    phone,
    deviceIdHash,
  })

  return { ok: true, sessionToken }
}

export async function assertMenuCustomerSession(input: {
  tenantId: string
  phone: string
  deviceIdHash: string
}): Promise<boolean> {
  const trust = await prisma.customerMenuDeviceTrust.findUnique({
    where: {
      tenantId_phone_deviceIdHash: {
        tenantId: input.tenantId,
        phone: input.phone,
        deviceIdHash: input.deviceIdHash,
      },
    },
    select: { id: true, expiresAt: true },
  })
  if (!trust) return false
  if (trust.expiresAt && trust.expiresAt <= new Date()) return false

  await prisma.customerMenuDeviceTrust
    .update({
      where: { id: trust.id },
      data: { lastSeenAt: new Date() },
    })
    .catch(() => null)

  return true
}

export async function hasTrustedMenuDevice(input: {
  tenantId: string
  phone: string
  deviceId: string
}): Promise<boolean> {
  const phone = normalizeMenuCustomerPhone(input.phone)
  const deviceIdHash = hashMenuDeviceId(input.deviceId)
  return assertMenuCustomerSession({ tenantId: input.tenantId, phone, deviceIdHash })
}
