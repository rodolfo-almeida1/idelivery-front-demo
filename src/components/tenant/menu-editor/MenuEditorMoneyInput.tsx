'use client'

import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import {
  maskMoneyFromDigitsInput,
  moneyMaskKeyDown,
  moneyMaskPaste,
} from '@/lib/utils/currency-input-mask'

type Props = {
  id?: string
  value: string
  onChange: (value: string) => void
  inputClassName?: string
  prefixClassName?: string
}

export function MenuEditorMoneyInput({
  id,
  value,
  onChange,
  inputClassName,
  prefixClassName,
}: Props) {
  return (
    <>
      <span
        className={cn(
          'border-r border-gray-300 px-3 py-2 text-sm text-gray-500 dark:border-gray-600 dark:text-gray-400',
          prefixClassName
        )}
      >
        R$
      </span>
      <Input
        id={id}
        value={value}
        onKeyDown={(e) => moneyMaskKeyDown(e, value, onChange)}
        onChange={(e) => onChange(maskMoneyFromDigitsInput(e.target.value))}
        onPaste={(e) => moneyMaskPaste(e, onChange)}
        className={cn(
          'border-0 bg-transparent pl-2 focus-visible:ring-0 focus-visible:ring-offset-0 dark:bg-transparent',
          inputClassName
        )}
        inputMode="numeric"
      />
    </>
  )
}
