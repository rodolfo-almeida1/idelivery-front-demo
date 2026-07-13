import * as React from 'react'

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'outline' | 'ghost' | 'destructive'
  size?: 'default' | 'sm' | 'lg' | 'icon'
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className = '', variant = 'default', size = 'default', ...props }, ref) => {
    const baseClasses =
      'inline-flex items-center justify-center rounded-xl font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/30 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98]'
    
    const variantClasses = {
      default: 'bg-blue-600 text-white shadow-sm shadow-blue-600/20 hover:bg-blue-700 dark:shadow-blue-900/30',
      outline:
        'border border-gray-200/90 bg-white text-gray-700 shadow-sm hover:border-gray-300 hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-800/90 dark:text-gray-300 dark:hover:bg-gray-700/80',
      ghost: 'hover:bg-gray-100 dark:hover:bg-gray-800',
      destructive: 'bg-red-500 text-white shadow-sm hover:bg-red-600',
    }
    
    const sizeClasses = {
      default: 'h-11 px-5 py-2.5',
      sm: 'h-9 px-3.5 text-sm',
      lg: 'h-12 px-8',
      icon: 'h-11 w-11',
    }
    
    const classes = `${baseClasses} ${variantClasses[variant]} ${sizeClasses[size]} ${className}`.trim()
    
    return (
      <button
        className={classes}
        ref={ref}
        {...props}
      />
    )
  }
)
Button.displayName = 'Button'

export function buttonVariants({ variant = 'default', size = 'default', className = '' }: { variant?: 'default' | 'outline' | 'ghost' | 'destructive', size?: 'default' | 'sm' | 'lg' | 'icon', className?: string } = {}) {
  const baseClasses =
    'inline-flex items-center justify-center rounded-xl font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/30 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98]'
  
  const variantClasses = {
    default: 'bg-blue-600 text-white shadow-sm shadow-blue-600/20 hover:bg-blue-700 dark:shadow-blue-900/30',
    outline:
      'border border-gray-200/90 bg-white text-gray-700 shadow-sm hover:border-gray-300 hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-800/90 dark:text-gray-300 dark:hover:bg-gray-700/80',
    ghost: 'hover:bg-gray-100 dark:hover:bg-gray-800',
    destructive: 'bg-red-500 text-white shadow-sm hover:bg-red-600',
  }
  
  const sizeClasses = {
    default: 'h-11 px-5 py-2.5',
    sm: 'h-9 px-3.5 text-sm',
    lg: 'h-12 px-8',
    icon: 'h-11 w-11',
  }
  
  return `${baseClasses} ${variantClasses[variant]} ${sizeClasses[size]} ${className}`.trim()
}

export { Button }

