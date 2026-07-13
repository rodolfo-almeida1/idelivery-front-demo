'use client'

import { Loader2 } from 'lucide-react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'

export type IfoodCancelReasonOption = {
  code: string
  description: string
}

type Props = {
  open: boolean
  orderNumber: string
  loading: boolean
  reasons: IfoodCancelReasonOption[]
  selectedCode: string
  onSelectedCodeChange: (code: string) => void
  submitting: boolean
  onConfirm: () => void
  onOpenChange: (open: boolean) => void
}

export function PdvIfoodCancelDialog({
  open,
  orderNumber,
  loading,
  reasons,
  selectedCode,
  onSelectedCodeChange,
  submitting,
  onConfirm,
  onOpenChange,
}: Props) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Cancelar pedido iFood #{orderNumber}</AlertDialogTitle>
          <AlertDialogDescription>
            Selecione o motivo de cancelamento exigido pelo iFood. A solicitação será enviada à
            plataforma.
          </AlertDialogDescription>
        </AlertDialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-6 text-sm text-muted-foreground">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Carregando motivos…
          </div>
        ) : reasons.length === 0 ? (
          <p className="text-sm text-destructive">
            Não há motivos de cancelamento disponíveis para este pedido no iFood.
          </p>
        ) : (
          <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
            {reasons.map((reason) => (
              <label
                key={reason.code}
                className="flex cursor-pointer items-start gap-2 rounded-md border p-3 text-sm hover:bg-muted/50"
              >
                <input
                  type="radio"
                  name="ifood-cancel-reason"
                  value={reason.code}
                  checked={selectedCode === reason.code}
                  onChange={() => onSelectedCodeChange(reason.code)}
                  className="mt-0.5"
                />
                <span>
                  <span className="font-medium">{reason.description}</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    Código {reason.code}
                  </span>
                </span>
              </label>
            ))}
          </div>
        )}

        <AlertDialogFooter>
          <AlertDialogCancel disabled={submitting}>Voltar</AlertDialogCancel>
          <AlertDialogAction
            disabled={loading || submitting || !selectedCode}
            onClick={(e) => {
              e.preventDefault()
              onConfirm()
            }}
          >
            {submitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Cancelando…
              </>
            ) : (
              'Confirmar cancelamento'
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
