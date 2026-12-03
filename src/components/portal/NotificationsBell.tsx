import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, BellOff, Box, ChevronLeft } from 'lucide-react'
import { EmptyState } from '@/components/portal/EmptyState'
import { shortAgo } from '@/components/portal/ReviewPanel'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { taskPath } from '@/data/tasks'
import type { Notification } from '@/data/notifications'
import { useStore, type NotifySettings } from '@/lib/store'
import { cn } from '@/lib/utils'

const CHANNELS: { key: keyof NotifySettings; label: string }[] = [
  { key: 'portal', label: 'Notify me in the portal' },
  { key: 'email', label: 'Notify me by email' },
  { key: 'slack', label: 'Notify me in Slack' },
]

/** Bell in the header: a dot while anything is unread; the list opens below it, newest first. */
export function NotificationsBell() {
  const { notifications, markNotificationRead, markAllNotificationsRead, notifySettings, setNotifySettings, tasks, now } = useStore()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [view, setView] = useState<'list' | 'settings'>('list')
  const unread = notifications.filter((n) => !n.read).length
  const sorted = [...notifications].sort((a, b) => b.at - a.at)

  const openOne = (n: Notification) => {
    markNotificationRead(n.id)
    setOpen(false)
    const t = tasks.find((x) => x.id === n.taskId)
    navigate(t ? taskPath(t) : '/')
  }

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o)
        if (!o) setView('list')
      }}
    >
      <PopoverTrigger asChild>
        <button data-change="notifications" className="relative rounded-md p-1.5 hover:bg-black/5" aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}>
          <Bell className="size-[15px]" />
          {unread > 0 && <span className="absolute top-[5px] right-[5px] size-[7px] rounded-full bg-[#dc2626] ring-2 ring-white" />}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[380px] gap-0 overflow-hidden rounded-[10px] p-0 shadow-[0px_6px_16px_0px_rgba(0,0,0,0.1)]">
        {view === 'list' ? (
          <>
            <div className="flex items-center border-b border-[#e5e5e5] px-4 py-3">
              <div className="flex-1 text-[13.5px] font-semibold">Notifications</div>
              <button
                onClick={markAllNotificationsRead}
                disabled={!unread}
                className="text-[12px] text-[#525252] hover:text-[#0a0a0a] hover:underline disabled:text-[#a3a3a3] disabled:no-underline"
              >
                Mark all as read
              </button>
            </div>
            <div className="max-h-[420px] overflow-y-auto">
              {sorted.length === 0 ? (
                <EmptyState icon={BellOff} title="No notifications" line="You're all caught up." />
              ) : (
                sorted.map((n) => (
                  <button
                    key={n.id}
                    onClick={() => openOne(n)}
                    className={cn(
                      'flex w-full items-start gap-3 border-b border-[#f0f0f0] px-4 py-3 text-left last:border-b-0',
                      n.read ? 'bg-white hover:bg-[#fafafa]' : 'bg-[#f5f8ff] hover:bg-[#eef3fe]',
                    )}
                  >
                    <NotificationAvatar n={n} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] text-[#0a0a0a]">{n.text}</span>
                      {n.context && <span className="block truncate text-[11.5px] text-[#737373]">{n.context}</span>}
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5 pt-px text-[11.5px] text-[#a3a3a3] tabular-nums">
                      {shortAgo(n.at, now)}
                      <span className={cn('size-[7px] rounded-full', n.read ? 'bg-transparent' : 'bg-[#dc2626]')} aria-label={n.read ? undefined : 'Unread'} />
                    </span>
                  </button>
                ))
              )}
            </div>
            <div className="border-t border-[#e5e5e5] px-4 py-2.5">
              <button onClick={() => setView('settings')} className="text-[12px] text-[#525252] hover:text-[#0a0a0a] hover:underline">
                Notification settings
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center gap-1.5 border-b border-[#e5e5e5] px-3 py-3">
              <button onClick={() => setView('list')} aria-label="Back to notifications" className="rounded p-0.5 hover:bg-black/5">
                <ChevronLeft className="size-4" />
              </button>
              <div className="text-[13.5px] font-semibold">Notification settings</div>
            </div>
            <div className="flex flex-col p-[6px]">
              {CHANNELS.map((c) => {
                const on = notifySettings[c.key]
                return (
                  <button
                    key={c.key}
                    role="switch"
                    aria-checked={on}
                    onClick={() => setNotifySettings({ ...notifySettings, [c.key]: !on })}
                    className="flex items-center gap-[10px] rounded-md px-2.5 py-2 text-left hover:bg-[#f5f5f5]"
                  >
                    <span className="flex-1 text-[13px] text-[#171717]">{c.label}</span>
                    <Toggle on={on} />
                  </button>
                )
              })}
            </div>
          </>
        )}
      </PopoverContent>
    </Popover>
  )
}

function NotificationAvatar({ n }: { n: Notification }) {
  if (!n.actor)
    return (
      // Same quiet outlined circle as the people, so nothing in the list shouts.
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full border border-[#d4d4d4] bg-white text-[#737373]">
        <Box className="size-3.5" />
      </span>
    )
  return (
    <span title={n.actor.name} className="flex size-7 shrink-0 items-center justify-center rounded-full border border-[#d4d4d4] bg-white text-[10.5px] font-semibold text-[#404040]">
      {n.actor.initials}
    </span>
  )
}

/** The same switch as Priority settings. */
export function Toggle({ on }: { on: boolean }) {
  return (
    <span className={cn('relative h-[18px] w-[30px] shrink-0 rounded-full transition-colors', on ? 'bg-[#171717]' : 'bg-[#d4d4d4]')}>
      <span className={cn('absolute top-[2px] size-[14px] rounded-full bg-white transition-all', on ? 'left-[14px]' : 'left-[2px]')} />
    </span>
  )
}
