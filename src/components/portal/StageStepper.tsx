import { useState } from 'react'
import { Check, X } from 'lucide-react'
import { cn } from '@/lib/utils'

/** The room's progress through the pipeline as a small pill: done steps green, current blue, next ones dashed. Can be hidden. */
export function StageStepper({ steps, current, className }: { steps: string[]; current: number; className?: string }) {
  const [hidden, setHidden] = useState(false)
  if (hidden) return null
  return (
    <div
      aria-label="Stage progress"
      className={cn(
        'flex w-fit shrink-0 items-center gap-1.5 rounded-full border border-[#e5e5e5] bg-white px-2.5 py-1 text-[11.5px] shadow-[0px_1px_2px_rgba(0,0,0,0.05)]',
        className,
      )}
    >
      {steps.map((s, i) => (
        <Step key={s} label={s} state={i < current ? 'done' : i === current ? 'current' : 'todo'} last={i === steps.length - 1} />
      ))}
      <span className="ml-1 text-[#737373] tabular-nums">
        {current + 1}/{steps.length}
      </span>
      <button onClick={() => setHidden(true)} aria-label="Hide progress" className="ml-0.5 rounded p-0.5 text-[#737373] hover:bg-black/5">
        <X className="size-3" />
      </button>
    </div>
  )
}

function Step({ label, state, last }: { label: string; state: 'done' | 'current' | 'todo'; last: boolean }) {
  return (
    <>
      <span
        className={cn(
          'flex items-center gap-1',
          state === 'done' && 'text-[#15803d]',
          state === 'current' && 'font-medium text-[#1d4ed8]',
          state === 'todo' && 'text-[#a3a3a3]',
        )}
      >
        <span
          className={cn(
            'flex size-3.5 items-center justify-center rounded-full border',
            state === 'done' && 'border-[#15803d]',
            state === 'current' && 'border-[#1d4ed8] bg-[#dbeafe]',
            state === 'todo' && 'border-dashed border-[#a3a3a3]',
          )}
        >
          {state === 'done' && <Check className="size-2.5" strokeWidth={3} />}
        </span>
        {label}
      </span>
      {!last && <span className={cn('h-px w-3', state === 'done' ? 'bg-[#15803d]' : 'bg-[#d4d4d4]')} />}
    </>
  )
}
