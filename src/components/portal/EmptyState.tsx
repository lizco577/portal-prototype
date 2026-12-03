import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * Every empty state looks the same: everything centered, a title, one line, and at most one compact
 * action (never full-width).
 */
export function EmptyState({
  icon: Icon,
  title,
  line,
  action,
  className,
}: {
  icon?: LucideIcon
  title: string
  line?: ReactNode
  action?: ReactNode
  className?: string
}) {
  return (
    <div data-change="empty-state" className={cn('flex flex-col items-center justify-center gap-1 px-4 py-8 text-center', className)}>
      {Icon && (
        <span className="mb-2 flex size-9 items-center justify-center rounded-full bg-[#f5f5f5] text-[#525252]">
          <Icon className="size-4" />
        </span>
      )}
      <div className="text-[13.5px] font-semibold text-[#0a0a0a]">{title}</div>
      {line && <div className="text-[12.5px] text-[#737373]">{line}</div>}
      {action && <div className="mt-3 flex justify-center">{action}</div>}
    </div>
  )
}

/** The one compact button an empty state can have. */
export function EmptyStateButton({
  icon: Icon,
  children,
  onClick,
  ...rest
}: { icon?: LucideIcon; children: ReactNode; onClick?: () => void } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...rest}
      onClick={onClick}
      className="inline-flex h-[32px] w-auto items-center gap-1.5 rounded-[7px] border border-[#e5e5e5] bg-white px-3 text-[12.5px] font-medium text-[#171717] hover:bg-[#fafafa]"
    >
      {Icon && <Icon className="size-3.5" />}
      {children}
    </button>
  )
}
