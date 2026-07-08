import type { ButtonHTMLAttributes } from 'react'
import { cn } from '@/utils/cn'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost'
}

export function Button({ className, variant = 'primary', ...props }: ButtonProps) {
  return (
    <button
      className={cn(
        'inline-flex min-h-10 items-center justify-center rounded-2xl px-4 py-2 text-center text-sm font-semibold transition duration-200 disabled:cursor-not-allowed disabled:opacity-60',
        variant === 'primary' &&
          'border border-accent/40 bg-accent text-background shadow-glow hover:bg-[#7dd3fc]',
        variant === 'secondary' &&
          'border border-border bg-white/[0.03] text-foreground hover:border-accent/35 hover:bg-accent/8',
        variant === 'ghost' && 'text-muted hover:bg-white/[0.04] hover:text-foreground',
        className,
      )}
      {...props}
    />
  )
}
