import type { HTMLAttributes } from 'react'
import { cn } from '@/utils/cn'

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'min-w-0 rounded-3xl border border-border bg-panel/88 p-4 shadow-soft backdrop-blur-xl transition duration-200 hover:border-accent/25 hover:shadow-glow sm:p-5',
        className,
      )}
      {...props}
    />
  )
}
