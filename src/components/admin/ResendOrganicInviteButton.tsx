'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'
import { Mail } from 'lucide-react'

export function ResendOrganicInviteButton({
  tenantId,
  disabled,
  disabledReason,
}: {
  tenantId: string
  disabled: boolean
  disabledReason?: string
}) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)

  async function onClick() {
    if (disabled) return
    if (!confirm('Reenviar e-mail e WhatsApp com novo link para definir senha? O link anterior deixa de funcionar.')) {
      return
    }
    setLoading(true)
    try {
      const res = await fetch(`/api/admin/tenants/${tenantId}/resend-organic-invite`, {
        method: 'POST',
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || 'Erro ao reenviar')
        return
      }
      toast.success('Convite reenviado.')
      if (Array.isArray(data.warnings) && data.warnings.length) {
        for (const w of data.warnings) toast.info(String(w))
      }
      router.refresh()
    } catch {
      toast.error('Erro de rede')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={disabled || loading}
      title={disabled ? disabledReason : undefined}
      onClick={onClick}
      className="rounded-xl gap-2 shrink-0"
    >
      <Mail className="h-4 w-4" />
      {loading ? 'Enviando…' : 'Reenviar convite'}
    </Button>
  )
}
