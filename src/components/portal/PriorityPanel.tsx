import { Star } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ORGANIZATIONS, type Organization, type Task } from '@/data/tasks'
import { PRIORITY_TYPES, useStore, type PriorityType } from '@/lib/store'
import { cn } from '@/lib/utils'

/** The star in the table header: a lead marks whole customers as priority. Their tasks get a filled star. */
export function PriorityPanel({ tasks }: { tasks: Task[] }) {
  const { priorityOrgs, toggleOrgPriority, priorityTypes, toggleTypePriority } = useStore()
  const open = (org: Organization) => tasks.filter((t) => t.org === org && t.status !== 'Done').length
  const openOfType = (k: PriorityType) =>
    tasks.filter((t) => t.status !== 'Done' && (k === 'Ready for Review' ? t.status === 'Ready for Review' : t.type === k)).length
  const typeName = (k: PriorityType) => (k === 'Ready for Review' ? 'Ready for Review tasks' : k)
  const any = priorityOrgs.length > 0 || priorityTypes.length > 0
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          data-change="priority-settings"
          aria-label="Priority customers"
          title="Priority customers"
          className="group flex size-7 items-center justify-center rounded-md hover:bg-black/5 data-[state=open]:bg-black/5"
        >
          <Star className={cn('size-4', any ? 'text-[#171717]' : 'text-[#737373] group-hover:text-[#171717]')} />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" collisionPadding={12} className="max-h-[var(--radix-popover-content-available-height)] w-[300px] gap-0 overflow-y-auto rounded-[10px] p-0 shadow-[0px_6px_16px_0px_rgba(0,0,0,0.1)]">
        <div className="border-b border-[#e5e5e5] px-4 py-3">
          <div className="text-[13.5px] font-semibold">Priority customers</div>
        </div>
        <div className="flex flex-col p-[6px]">
          {ORGANIZATIONS.map((org) => {
            const on = priorityOrgs.includes(org)
            return (
              <button
                key={org}
                role="switch"
                aria-checked={on}
                onClick={() => toggleOrgPriority(org)}
                className={cn('flex items-center gap-[10px] rounded-md px-2 py-[7px] text-left hover:bg-[#f5f5f5]', on && 'bg-[#f5f5f5]')}
              >
                <Star className={cn('size-4', on ? 'fill-[#171717] text-[#171717]' : 'text-[#a3a3a3]')} />
                <span className="flex-1 text-[13px] text-[#171717]">{org}</span>
                <span className="text-[11.5px] text-[#737373] tabular-nums">{open(org)} open</span>
                <span
                  className={cn(
                    'relative h-[18px] w-[30px] shrink-0 rounded-full transition-colors',
                    on ? 'bg-[#171717]' : 'bg-[#d4d4d4]',
                  )}
                >
                  <span className={cn('absolute top-[2px] size-[14px] rounded-full bg-white transition-all', on ? 'left-[14px]' : 'left-[2px]')} />
                </span>
              </button>
            )
          })}
        </div>
        {/* D11: whole task types. Their tasks get the star automatically, like priority customers. */}
        <div data-change="priority-types">
          <div className="border-y border-[#e5e5e5] px-4 py-3">
            <div className="text-[13.5px] font-semibold">Task types</div>
          </div>
          <div className="flex flex-col p-[6px]">
            {PRIORITY_TYPES.map((k) => (
              <SwitchRow key={k} on={priorityTypes.includes(k)} label={typeName(k)} count={openOfType(k)} onClick={() => toggleTypePriority(k)} />
            ))}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}

function SwitchRow({ on, label, count, onClick }: { on: boolean; label: string; count: number; onClick: () => void }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      onClick={onClick}
      className={cn('flex items-center gap-[10px] rounded-md px-2 py-[7px] text-left hover:bg-[#f5f5f5]', on && 'bg-[#f5f5f5]')}
    >
      <Star className={cn('size-4', on ? 'fill-[#171717] text-[#171717]' : 'text-[#a3a3a3]')} />
      <span className="flex-1 text-[13px] text-[#171717]">{label}</span>
      <span className="text-[11.5px] text-[#737373] tabular-nums">{count} open</span>
      <span className={cn('relative h-[18px] w-[30px] shrink-0 rounded-full transition-colors', on ? 'bg-[#171717]' : 'bg-[#d4d4d4]')}>
        <span className={cn('absolute top-[2px] size-[14px] rounded-full bg-white transition-all', on ? 'left-[14px]' : 'left-[2px]')} />
      </span>
    </button>
  )
}
