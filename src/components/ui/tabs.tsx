'use client'

import * as React from 'react'

interface TabsContextValue {
  value: string
  onValueChange: (v: string) => void
}
const TabsContext = React.createContext<TabsContextValue | null>(null)

export function Tabs({
  children,
  className = '',
  value,
  onValueChange,
}: {
  children: React.ReactNode
  className?: string
  value?: string
  onValueChange?: (v: string) => void
}) {
  const [internalValue, setInternal] = React.useState(value ?? '')
  const isControlled = value !== undefined && onValueChange !== undefined
  const current = isControlled ? value! : internalValue
  const handleChange = React.useCallback(
    (v: string) => {
      if (!isControlled) setInternal(v)
      onValueChange?.(v)
    },
    [isControlled, onValueChange]
  )
  return (
    <TabsContext.Provider value={{ value: current, onValueChange: handleChange }}>
      <div className={className}>{children}</div>
    </TabsContext.Provider>
  )
}

export function TabsList({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={`flex gap-2 ${className}`}>{children}</div>
}

export function TabsTrigger({
  children,
  value,
  onClick,
  className = '',
}: {
  children: React.ReactNode
  value: string
  onClick?: () => void
  className?: string
}) {
  const ctx = React.useContext(TabsContext)
  const isActive = ctx?.value === value
  const handleClick = () => {
    ctx?.onValueChange(value)
    onClick?.()
  }
  return (
    <button type="button" onClick={handleClick} className={className} data-state={isActive ? 'active' : 'inactive'}>
      {children}
    </button>
  )
}

export function TabsContent({
  children,
  value,
  className = '',
}: {
  children: React.ReactNode
  value: string
  className?: string
}) {
  const ctx = React.useContext(TabsContext)
  if (ctx?.value !== value) return null
  return <div className={className}>{children}</div>
}
