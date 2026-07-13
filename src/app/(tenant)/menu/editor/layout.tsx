import { cn } from '@/lib/utils'

/**
 * Editor de cardápio: no mobile ocupa a largura inteira (compensa padding do layout tenant).
 */
export default function MenuEditorLayout({ children }: { children: React.ReactNode }) {
  return (
    <div
      className={cn(
        'w-full min-w-0',
        'max-lg:-mx-4 max-lg:w-[calc(100%+2rem)]',
        'sm:max-lg:-mx-6 sm:max-lg:w-[calc(100%+3rem)]',
        'lg:mx-0 lg:w-full'
      )}
    >
      {children}
    </div>
  )
}
