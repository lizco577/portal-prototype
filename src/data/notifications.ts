import type { Task, TaskType } from '@/data/tasks'

/** Who a notification is from: a person (initials) or the portal itself. */
export type NotificationActor = { name: string; initials: string } | null

export type Notification = {
  id: string
  actor: NotificationActor
  text: string
  /** the task it opens; null for ones that aren't about one task */
  taskId: string | null
  /** "Damage Labeling · kitchen", shown under the text */
  context: string | null
  at: number
  read: boolean
}

const actor = (name: string): NotificationActor => ({
  name,
  initials: name
    .split(' ')
    .map((s) => s[0])
    .join('')
    .slice(0, 2)
    .toUpperCase(),
})
export const personActor = actor

/** The example notifications, newest first. The first three are unread. */
export function buildNotifications(tasks: Task[], now: number): Notification[] {
  const find = (type: TaskType, room: string) => tasks.find((t) => t.type === type && t.roomType === room)?.id ?? null
  const m = (mins: number) => now - mins * 60000
  return [
    { id: 'n1', actor: actor('Ana Ato'), text: 'Ana Ato asked you to review', taskId: find('Damage Labeling', 'kitchen'), context: 'Damage Labeling · kitchen', at: m(5), read: false },
    { id: 'n2', actor: actor('Ryan Borucki'), text: 'Ryan Borucki replied to your review', taskId: find('Damage Labeling', 'hallway'), context: 'Damage Labeling · hallway', at: m(20), read: false },
    { id: 'n3', actor: null, text: 'Your review was resolved', taskId: find('Damage Labeling', 'closet'), context: 'Damage Labeling · closet', at: m(60), read: false },
    { id: 'n4', actor: actor('Jermaine Leftwich'), text: 'Jermaine Leftwich assigned you a task', taskId: find('QA', 'bathroom'), context: 'Final QA · bathroom · Ready for Review', at: m(120), read: true },
    { id: 'n5', actor: null, text: "A task you're on is due in under an hour", taskId: find('Modelling', 'living'), context: 'Modelling · living', at: m(180), read: true },
    { id: 'n6', actor: null, text: '4 USAA rooms were marked priority', taskId: null, context: null, at: m(240), read: true },
  ]
}
