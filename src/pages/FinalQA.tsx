import { useMemo, useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import {
  Check,
  ExternalLink,
  Eye,
  FileBox,
  GripVertical,
  Hourglass,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UserCheck,
} from 'lucide-react'
import { AppShell } from '@/components/portal/AppShell'
import { ChoiceSelect } from '@/components/portal/ChoiceSelect'
import { EmptyState, EmptyStateButton } from '@/components/portal/EmptyState'
import { ClaimControl, PHOTO_TONES, RemodelNote, RoomPhoto, UnderlineTab } from '@/components/portal/taskBits'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { FINAL_QA_CHANGES } from '@/data/changes'
import { personActor } from '@/data/notifications'
import { currentUserId, personById } from '@/data/people'
import { RULE_CATEGORIES, RULES, type Rule } from '@/data/rules'
import { useStore } from '@/lib/store'
import { cn } from '@/lib/utils'

type Tab = 'line-items' | 'damage-labels' | 'images' | 'modelers' | 'point-cloud' | 'ifc'
const TABS: { key: Tab; label: string }[] = [
  { key: 'line-items', label: 'Line Items' },
  { key: 'damage-labels', label: 'Damage Labels' },
  { key: 'images', label: 'Images' },
  { key: 'modelers', label: 'Modelers' },
  { key: 'point-cloud', label: 'Point Cloud' },
  { key: 'ifc', label: 'IFC Viewer' },
]

type Filter = 'all' | 'notifier' | 'rule'
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'Filter: All Items' },
  { key: 'notifier', label: 'Application Notifiers' },
  { key: 'rule', label: 'Rules' },
]

const SELECTORS = ['All walls', 'North wall', 'East wall', 'South wall', 'West wall', 'Floor', 'Ceiling', 'Room']
const ACTIONS = ['Replace', 'Repair', 'Remove', 'Clean', 'Paint', 'Detach & Reset']

type LineItem = {
  id: string
  /** where the item came from: a rule, or an application notifier */
  source: Filter
  category: string
  selector: string
  action: string
  calculation: string
  rule: string
  description: string
  checked: boolean
}

const fromRule = (r: Rule, i: number, patch: Partial<LineItem> = {}): LineItem => ({
  id: `li-${Date.now()}-${i}`,
  source: 'rule',
  category: r.category,
  selector: r.category === 'Wall' ? 'All walls' : r.category === 'Floor' ? 'Floor' : r.category === 'Ceiling' ? 'Ceiling' : 'Room',
  action: 'Replace',
  calculation: '',
  rule: r.name,
  description: '',
  checked: false,
  ...patch,
})
const rule = (id: string) => RULES.find((r) => r.id === id)!

const START_RESTORATION = (): LineItem[] => [
  fromRule(rule('wall-drywall-patch'), 0, { id: 'r1', action: 'Repair', selector: 'North wall', calculation: 'Wall SF × 0.10', description: 'Patch the water stain under the window.' }),
  fromRule(rule('wall-paint-walls-two-coats'), 1, { id: 'r2', action: 'Paint', calculation: 'Wall SF', description: 'Paint all walls so the patch blends in.' }),
  {
    id: 'r3',
    source: 'notifier',
    category: 'Floor',
    selector: 'Floor',
    action: 'Remove',
    calculation: 'Floor perimeter LF',
    rule: '',
    description: 'Water notifier: remove and replace the swollen baseboard.',
    checked: false,
  },
  fromRule(rule('room-prep-content-manipulation-average-room'), 3, { id: 'r4', action: 'Detach & Reset', calculation: '1 EA' }),
]

// What the end user wrote when they filed the claim. Mock text.
const CUSTOMER_NOTE =
  "Water came through the ceiling from the upstairs bathroom on Nov 18. The carpet by the window is still wet and the baseboards are swelling. Please also check the closet door, it doesn't close anymore."

const REVIEWER_ID = 'jaguda'

/**
 * Final QA, rebuilt to match today's Final QA screen, using the prototype's own components. On top of it:
 * View ESX and the customer's notes on Line Items (D9), no download buttons on Modelers (D9), the remodel
 * note (F4) and Ready for Review next to Approve Task (F5).
 */
export default function FinalQA() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { tasks, updateTask, showToast, addNotification } = useStore()
  const task = tasks.find((t) => t.id === id)
  const [tab, setTab] = useState<Tab>('line-items')
  const [filter, setFilter] = useState<Filter>('all')
  const [mitigation, setMitigation] = useState<LineItem[]>([])
  const [restoration, setRestoration] = useState<LineItem[]>(START_RESTORATION)
  const [addOpen, setAddOpen] = useState(false)
  const [remodelOpen, setRemodelOpen] = useState(false)

  if (!task)
    return (
      <AppShell crumbs={[{ label: 'Tasks', to: '/' }]}>
        <div className="p-8 text-[13px] text-[#737373]">This task doesn't exist in the mock data.</div>
      </AppShell>
    )

  const readyForReview = task.status === 'Ready for Review'
  const signedOff = readyForReview && task.reviewerSignedOff
  const reviewer = personById(REVIEWER_ID)!

  const approve = () => {
    updateTask(task.id, { status: 'Done', dueAt: null, claimedById: task.claimedById ?? currentUserId })
    showToast(`Approved ${task.roomType}`)
    navigate('/')
  }
  const setReady = (on: boolean) => {
    updateTask(task.id, { status: on ? 'Ready for Review' : 'In Progress', reviewerSignedOff: false })
    showToast(on ? 'Set to Ready for Review. A reviewer signs off before it can be approved.' : 'Back to In Progress')
    // The notification the reviewer gets.
    if (on) {
      const me = personById(currentUserId)!
      addNotification({
        actor: personActor(me.name),
        text: `${me.name} assigned you a task`,
        taskId: task.id,
        context: `Final QA · ${task.roomType} · Ready for Review`,
      })
    }
  }
  const soon = (label: string) => showToast(`${label} isn't part of this prototype`)
  const addMitigation = () =>
    setMitigation((xs) => [
      ...xs,
      { id: `m-${Date.now()}`, source: 'rule', category: '', selector: '', action: '', calculation: '', rule: '', description: '', checked: false },
    ])

  return (
    <AppShell
      changes={FINAL_QA_CHANGES}
      annotations={<ReviewerSignOff taskId={task.id} />}
      crumbs={[
        { label: 'Tasks', to: '/' },
        { label: task.roomId, to: '/' },
        { label: 'Final-qa' },
      ]}
    >
      <div className="flex min-h-full flex-col">
        <div className="flex flex-1 flex-col gap-4 px-[17px] pt-5 pb-6">
          {/* Header */}
          <div className="flex flex-wrap items-start gap-3">
            <div className="min-w-[260px] flex-1">
              <h1 className="text-[18px] font-semibold">Review and finalize Final QA</h1>
              <p className="mt-1 text-[12.5px] text-[#737373]">Review the FML, ESX, and line items and make any necessary adjustments</p>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <StagePill />
              <OutlineButton onClick={() => window.open(`${window.location.pathname}#/claims/${task.claimId}`, '_blank')}>
                <ExternalLink className="size-3.5" /> View claim in new tab
              </OutlineButton>
              {/* F5: Ready for Review sits next to Approve Task */}
              <div className="flex items-center gap-2" data-change="ready-for-review">
                {readyForReview ? (
                  <>
                    {signedOff ? (
                      <span className="flex items-center gap-1.5 text-[12.5px] text-[#15803d]">
                        <Check className="size-3.5" /> Signed off by {reviewer.short}
                      </span>
                    ) : (
                      <button onClick={() => setReady(false)} className="h-[32px] rounded-[7px] px-2 text-[12.5px] text-[#525252] hover:text-[#0a0a0a] hover:underline">
                        Cancel review
                      </button>
                    )}
                    {signedOff ? (
                      <DarkButton onClick={approve}>Approve Task</DarkButton>
                    ) : (
                      <span
                        data-testid="waiting-on-reviewer"
                        className="flex h-[32px] items-center gap-1.5 rounded-[7px] bg-[#f5f5f5] px-3 text-[12.5px] font-medium text-[#525252]"
                      >
                        <Hourglass className="size-3.5" /> Waiting on reviewer
                      </span>
                    )}
                  </>
                ) : (
                  <>
                    <OutlineButton onClick={() => setReady(true)}>
                      <UserCheck className="size-3.5" /> Ready for Review
                    </OutlineButton>
                    <DarkButton onClick={approve}>Approve Task</DarkButton>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Tabs */}
          <div className="flex items-center gap-5 overflow-x-auto border-b border-[#e5e5e5]">
            {TABS.map((t) => (
              <UnderlineTab key={t.key} active={tab === t.key} onClick={() => setTab(t.key)} dataChange={t.key === 'modelers' ? 'modelers-tab' : undefined}>
                <span className="whitespace-nowrap">{t.label}</span>
              </UnderlineTab>
            ))}
          </div>

          {tab === 'line-items' && (
            <div className="flex flex-col gap-4">
              {/* F4: the room came back from a remodel */}
              {task.remodelNote && <RemodelNote note={task.remodelNote} />}

              {/* View ESX and the end user's notes, so specialists don't need the Modelers tab */}
              <div data-change="customer-notes" className="flex items-start gap-3">
                <div className="min-w-0 flex-1 rounded-[10px] border border-[#e5e5e5] bg-[#fafafa] px-4 py-3">
                  <div className="text-[13px] font-semibold">Notes from the customer</div>
                  <p className="mt-1 text-[12.5px] leading-[1.5] text-[#262626]">{CUSTOMER_NOTE}</p>
                </div>
                <OutlineButton onClick={() => soon('View ESX')}>
                  <FileBox className="size-3.5" /> View ESX
                </OutlineButton>
              </div>

              {/* Filter chips */}
              <div className="flex flex-wrap items-center gap-2">
                {FILTERS.map((f) => (
                  <button
                    key={f.key}
                    onClick={() => setFilter(f.key)}
                    aria-pressed={filter === f.key}
                    className={cn(
                      'h-[30px] rounded-full border px-3 text-[12.5px] font-medium',
                      filter === f.key ? 'border-[#171717] bg-[#fafafa] text-[#0a0a0a]' : 'border-[#e5e5e5] bg-white text-[#525252] hover:bg-[#fafafa]',
                    )}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <ItemSection
                title="Mitigation Line Items"
                items={mitigation}
                setItems={setMitigation}
                filter={filter}
                action={
                  mitigation.length > 0 && (
                    <OutlineButton onClick={addMitigation}>
                      <Plus className="size-3.5" /> Add Mitigation Item
                    </OutlineButton>
                  )
                }
                empty={
                  <EmptyState
                    title="No mitigation line items yet"
                    line="Add mitigation work like drying or water extraction."
                    action={
                      <EmptyStateButton icon={Plus} onClick={addMitigation}>
                        Add First Mitigation Item
                      </EmptyStateButton>
                    }
                  />
                }
              />
              <ItemSection title="Restoration Line Items" items={restoration} setItems={setRestoration} filter={filter} />
            </div>
          )}

          {tab === 'damage-labels' && (
            <div className="flex flex-wrap gap-4">
              {['wall-water-damage-1', 'ceiling-stain-2', 'floor-water-damage-3', 'baseboard-swelling-4'].map((l, i) => (
                <div key={l} className="flex flex-col gap-1.5">
                  <RoomPhoto tone={PHOTO_TONES[i]} damage className="h-[150px] w-[200px]" />
                  <span className="self-start rounded-[3px] bg-[#f6c9c3] px-[7px] py-[2px] text-[11px] font-medium text-[#4a1d1a]">{l}</span>
                </div>
              ))}
            </div>
          )}

          {tab === 'images' && (
            <div className="flex flex-col gap-2">
              <div className="text-[13.5px] font-semibold">Damage Images</div>
              <div className="flex flex-wrap gap-3">
                {PHOTO_TONES.slice(0, 6).map((tone, i) => (
                  <RoomPhoto key={i} tone={tone} damage className="h-[130px] w-[180px]" />
                ))}
              </div>
            </div>
          )}

          {tab === 'modelers' && (
            <div className="flex max-w-[720px] flex-col gap-3 rounded-[10px] border border-[#e5e5e5] p-4">
              <div>
                <div className="text-[14px] font-semibold">Modeling files</div>
                <div className="text-[12.5px] text-[#737373]">Check the model and the ESX, or send the room back for a remodel.</div>
              </div>
              {/* D9: no Download Instructions or Download Modeling Files here */}
              <div className="flex flex-wrap gap-2" data-testid="modeler-buttons">
                <OutlineButton onClick={() => soon('View FML')}>
                  <Eye className="size-3.5" /> View FML
                </OutlineButton>
                <OutlineButton onClick={() => soon('View ESX')}>
                  <FileBox className="size-3.5" /> View ESX
                </OutlineButton>
                <DarkButton onClick={() => setRemodelOpen(true)}>
                  <RefreshCw className="size-3.5" /> Request Remodeling
                </DarkButton>
              </div>
            </div>
          )}

          {tab === 'point-cloud' && (
            <div className="flex h-[420px] items-center justify-center rounded-[10px] bg-black">
              <svg viewBox="0 0 300 200" className="h-[60%]">
                <polygon points="80,60 170,45 170,150 80,160" fill="#e9e2d3" />
                <polygon points="170,45 225,62 225,140 170,150" fill="#cfc6b4" />
                <polygon points="80,160 170,150 225,140 140,172" fill="#bdb5a5" />
                <rect x="182" y="72" width="18" height="60" fill="#f4f1ea" />
                <rect x="100" y="72" width="34" height="26" fill="#dde7ef" />
              </svg>
            </div>
          )}

          {tab === 'ifc' && (
            <div className="flex h-[420px] items-center justify-center rounded-[10px] border border-[#e5e5e5] bg-[#fafafa]">
              <svg viewBox="0 0 300 200" className="h-[60%]" fill="none" stroke="#525252" strokeWidth="1.2">
                <polygon points="80,60 170,45 225,62 135,78" fill="#f0f0f0" />
                <polygon points="80,60 135,78 135,168 80,150" fill="#e5e5e5" />
                <polygon points="135,78 225,62 225,152 135,168" fill="#ebebeb" />
                <polygon points="160,110 182,106 182,150 160,154" fill="#fff" />
                <polygon points="96,90 120,98 120,118 96,110" fill="#dbeafe" />
              </svg>
            </div>
          )}
        </div>

        {/* Bottom bar. Claim / Unclaim sits where it does on every task page: right side, before the main actions. */}
        <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-2 border-t border-[#e5e5e5] bg-white px-[17px] py-3">
          <OutlineButton onClick={() => navigate('/')}>Tasks Queue</OutlineButton>
          <OutlineButton onClick={() => soon('Abort Duplicate Room')}>Abort Duplicate Room</OutlineButton>
          <OutlineButton onClick={() => soon('Regenerate QA Materials')}>Regenerate QA Materials</OutlineButton>
          <div className="flex-1" />
          <ClaimControl task={task} onUnclaimed={() => navigate('/')} />
          <OutlineButton onClick={() => showToast('Saved')}>Save</OutlineButton>
          <DarkButton onClick={() => setAddOpen(true)} dataChange="add-rules">
            <Plus className="size-3.5" /> Add Rules
          </DarkButton>
        </div>
      </div>

      <AddRules
        open={addOpen}
        onOpenChange={setAddOpen}
        existing={restoration.map((i) => i.rule)}
        onAdd={(rules) => {
          setRestoration((xs) => [...xs, ...rules.map((r, i) => fromRule(r, i))])
          showToast(`Added ${rules.length} rule${rules.length > 1 ? 's' : ''}`)
        }}
      />
      <RequestRemodel
        open={remodelOpen}
        onOpenChange={setRemodelOpen}
        onSend={() => {
          showToast('Remodel requested. The room goes back to modeling with your note.')
          navigate('/')
        }}
      />
    </AppShell>
  )
}

function ItemSection({
  title,
  items,
  setItems,
  filter,
  action,
  empty,
}: {
  title: string
  items: LineItem[]
  setItems: (fn: (xs: LineItem[]) => LineItem[]) => void
  filter: Filter
  action?: ReactNode
  empty?: ReactNode
}) {
  const shown = items.filter((i) => filter === 'all' || i.source === filter)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }))
  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return
    setItems((xs) => arrayMove(xs, xs.findIndex((x) => x.id === e.active.id), xs.findIndex((x) => x.id === e.over!.id)))
  }
  const patch = (id: string, p: Partial<LineItem>) => setItems((xs) => xs.map((x) => (x.id === id ? { ...x, ...p } : x)))
  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex min-h-[32px] items-center gap-2">
        <h2 className="text-[14px] font-semibold">{title}</h2>
        <span className="text-[12.5px] text-[#a3a3a3] tabular-nums">{items.length}</span>
        <div className="flex-1" />
        {action}
      </div>
      {items.length === 0 && empty ? (
        <div className="rounded-[10px] border border-dashed border-[#e5e5e5]">{empty}</div>
      ) : shown.length === 0 ? (
        <div className="rounded-[10px] border border-dashed border-[#e5e5e5]">
          <EmptyState title="No items match this filter" />
        </div>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={shown.map((i) => i.id)} strategy={verticalListSortingStrategy}>
            <div className="flex flex-col gap-2">
              {shown.map((it) => (
                <ItemCard key={it.id} item={it} onChange={(p) => patch(it.id, p)} onDelete={() => setItems((xs) => xs.filter((x) => x.id !== it.id))} />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}
    </section>
  )
}

/** One line item: drag handle and checkbox on the left, the six fields, comment and delete on the right. */
function ItemCard({ item: it, onChange, onDelete }: { item: LineItem; onChange: (p: Partial<LineItem>) => void; onDelete: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: it.id })
  const [commenting, setCommenting] = useState(false)
  const rulesFor = RULES.filter((r) => !it.category || r.category === it.category).map((r) => r.name)
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn('flex gap-2 rounded-[10px] border border-[#e5e5e5] bg-white p-3', isDragging && 'relative z-10 shadow-md')}
    >
      <div className="flex shrink-0 items-start gap-1.5 pt-[22px]">
        <button {...attributes} {...listeners} aria-label="Drag to reorder" className="cursor-grab rounded p-0.5 text-[#a3a3a3] hover:bg-black/5 hover:text-[#525252] active:cursor-grabbing">
          <GripVertical className="size-4" />
        </button>
        <button
          role="checkbox"
          aria-checked={it.checked}
          aria-label="Select line item"
          onClick={() => onChange({ checked: !it.checked })}
          className={cn('mt-0.5 flex size-4 items-center justify-center rounded-[4px] border', it.checked ? 'border-[#171717] bg-[#171717] text-white' : 'border-[#d4d4d4] bg-white')}
        >
          {it.checked && <Check className="size-3" strokeWidth={3} />}
        </button>
      </div>
      <div className="grid min-w-0 flex-1 grid-cols-5 gap-x-3 gap-y-2.5">
        <Field label="Category">
          <ChoiceSelect value={it.category} options={[...RULE_CATEGORIES]} onChange={(v) => onChange({ category: v, rule: '' })} />
        </Field>
        <Field label="Selector">
          <ChoiceSelect value={it.selector} options={SELECTORS} onChange={(v) => onChange({ selector: v })} />
        </Field>
        <Field label="Action">
          <ChoiceSelect value={it.action} options={ACTIONS} onChange={(v) => onChange({ action: v })} />
        </Field>
        <Field label="Calculation">
          <input
            value={it.calculation}
            onChange={(e) => onChange({ calculation: e.target.value })}
            placeholder="e.g. Wall SF"
            className="h-[32px] w-full rounded-[6px] border border-[#e5e5e5] bg-white px-2.5 text-[12.5px] outline-none placeholder:text-[#a3a3a3] focus:border-[#a3a3a3]"
          />
        </Field>
        <Field label="Rules">
          <ChoiceSelect value={it.rule} options={rulesFor} placeholder={it.source === 'notifier' ? 'Application notifier' : 'Select…'} onChange={(v) => onChange({ rule: v })} />
        </Field>
        <Field label="Description" wide>
          <textarea
            value={it.description}
            onChange={(e) => onChange({ description: e.target.value })}
            rows={1}
            placeholder="Add a description"
            className="h-[32px] min-h-[32px] w-full resize-y rounded-[6px] border border-[#e5e5e5] bg-white px-2.5 py-[7px] text-[12.5px] leading-[1.4] outline-none placeholder:text-[#a3a3a3] focus:border-[#a3a3a3]"
          />
        </Field>
        {commenting && (
          <div className="col-span-full">
            <input
              autoFocus
              placeholder="Add a comment for this line item"
              onKeyDown={(e) => e.key === 'Escape' && setCommenting(false)}
              className="h-[32px] w-full rounded-[6px] border border-[#e5e5e5] bg-[#fafafa] px-2.5 text-[12.5px] outline-none placeholder:text-[#a3a3a3] focus:border-[#a3a3a3]"
            />
          </div>
        )}
      </div>
      <div className="flex shrink-0 items-start gap-0.5 pt-[18px]">
        <button onClick={() => setCommenting((c) => !c)} aria-label="Comment" className="rounded p-1.5 text-[#737373] hover:bg-black/5 hover:text-[#0a0a0a]">
          <MessageSquare className="size-3.5" />
        </button>
        <button onClick={onDelete} aria-label="Delete line item" className="rounded p-1.5 text-[#737373] hover:bg-black/5 hover:text-[#dc2626]">
          <Trash2 className="size-3.5" />
        </button>
      </div>
    </div>
  )
}

function Field({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1', wide && 'col-span-full')}>
      <span className="text-[11.5px] text-[#737373]">{label}</span>
      {children}
    </div>
  )
}

/** The room's progress through the pipeline: all four stages, QA is the current one. */
function StagePill() {
  const steps = ['Image', 'Damage', 'Model', 'QA']
  return (
    <span className="flex h-[32px] items-center gap-1.5 rounded-full border border-[#e5e5e5] bg-white px-2.5 text-[11.5px]">
      {steps.map((s, i) => {
        const current = i === steps.length - 1
        return (
          <span key={s} className="flex items-center gap-1.5">
            <span className={cn('flex items-center gap-1', current ? 'font-medium text-[#1d4ed8]' : 'text-[#15803d]')}>
              <span className={cn('flex size-3.5 items-center justify-center rounded-full border', current ? 'border-[#1d4ed8] bg-[#dbeafe]' : 'border-[#15803d]')}>
                {!current && <Check className="size-2.5" strokeWidth={3} />}
              </span>
              {s}
            </span>
            {i < steps.length - 1 && <span className="h-px w-3 bg-[#15803d]" />}
          </span>
        )
      })}
      <span className="ml-1 text-[#737373] tabular-nums">4/4</span>
    </span>
  )
}

function OutlineButton({ children, onClick, dataChange }: { children: ReactNode; onClick: () => void; dataChange?: string }) {
  return (
    <button
      onClick={onClick}
      data-change={dataChange}
      className="flex h-[32px] shrink-0 items-center gap-1.5 rounded-[7px] border border-[#e5e5e5] bg-white px-3 text-[12.5px] font-medium whitespace-nowrap hover:bg-[#fafafa]"
    >
      {children}
    </button>
  )
}

function DarkButton({ children, onClick, dataChange }: { children: ReactNode; onClick: () => void; dataChange?: string }) {
  return (
    <button
      onClick={onClick}
      data-change={dataChange}
      className="flex h-[32px] shrink-0 items-center gap-1.5 rounded-[7px] bg-[#171717] px-3 text-[12.5px] font-medium whitespace-nowrap text-white hover:bg-[#262626]"
    >
      {children}
    </button>
  )
}

/** Add Rules: search and pick. The list is as it is in the portal today (Adam's search, no sorting). */
function AddRules({
  open,
  onOpenChange,
  existing,
  onAdd,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  existing: string[]
  onAdd: (rules: Rule[]) => void
}) {
  const [q, setQ] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const list = useMemo(() => {
    const query = q.trim().toLowerCase()
    return RULES.filter((r) => !query || `${r.name} ${r.category}`.toLowerCase().includes(query))
  }, [q])
  const close = (o: boolean) => {
    onOpenChange(o)
    if (!o) {
      setQ('')
      setPicked([])
    }
  }
  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="flex max-h-[80vh] w-[520px] max-w-[calc(100vw-32px)] flex-col gap-0 p-0">
        <div className="px-[22px] pt-5 pb-3">
          <DialogTitle className="text-[15px] font-semibold">Add Rules</DialogTitle>
          <DialogDescription className="text-[12.5px] text-[#737373]">Pick the rules to add. Each one adds a restoration line item.</DialogDescription>
        </div>
        <div className="px-[22px] pb-3">
          <label className="flex h-[34px] items-center gap-2 rounded-[8px] border border-[#e5e5e5] px-3 focus-within:border-[#a3a3a3]">
            <Search className="size-3.5 text-[#a3a3a3]" />
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search rules" className="w-full bg-transparent text-[13px] outline-none placeholder:text-[#a3a3a3]" />
          </label>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto border-t border-[#f0f0f0] px-[14px] py-2">
          {list.map((r) => {
            const added = existing.includes(r.name)
            const on = picked.includes(r.id)
            return (
              <button
                key={r.id}
                disabled={added}
                onClick={() => setPicked((p) => (on ? p.filter((x) => x !== r.id) : [...p, r.id]))}
                className="flex w-full items-center gap-[10px] rounded-md px-2 py-[7px] text-left text-[13px] hover:bg-[#f5f5f5] disabled:pointer-events-none disabled:opacity-50"
              >
                <span className={cn('flex size-4 shrink-0 items-center justify-center rounded-[4px] border', on || added ? 'border-[#171717] bg-[#171717] text-white' : 'border-[#d4d4d4]')}>
                  {(on || added) && <Check className="size-3" strokeWidth={3} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{r.name}</span>
                  <span className="block text-[11.5px] text-[#737373]">
                    {r.category}
                    {added ? ' · Already added' : ''}
                  </span>
                </span>
              </button>
            )
          })}
          {list.length === 0 && <EmptyState title="No rules match" line="Try another word." />}
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-[#e5e5e5] px-[22px] py-3">
          <button onClick={() => close(false)} className="h-[32px] rounded-[7px] border border-[#e5e5e5] px-3 text-[12.5px] font-medium hover:bg-[#fafafa]">
            Cancel
          </button>
          <button
            disabled={!picked.length}
            onClick={() => {
              onAdd(RULES.filter((r) => picked.includes(r.id)))
              close(false)
            }}
            className="h-[32px] rounded-[7px] bg-[#171717] px-3 text-[12.5px] font-medium text-white hover:bg-[#262626] disabled:pointer-events-none disabled:bg-[#e5e5e5] disabled:text-[#a3a3a3]"
          >
            Add {picked.length || ''}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function RequestRemodel({ open, onOpenChange, onSend }: { open: boolean; onOpenChange: (o: boolean) => void; onSend: () => void }) {
  const [note, setNote] = useState('')
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[460px] max-w-[calc(100vw-32px)] gap-3 p-[22px]">
        <DialogTitle className="text-[15px] font-semibold">Request remodeling</DialogTitle>
        <DialogDescription className="text-[12.5px] text-[#737373]">
          Say what's wrong with the model. Your note shows to the modeler, and to whoever picks up Final QA when the room comes back.
        </DialogDescription>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="e.g. The door on the north wall is missing"
          className="h-[100px] resize-none rounded-[8px] border border-[#e5e5e5] p-3 text-[13px] outline-none placeholder:text-[#a3a3a3] focus:border-[#a3a3a3]"
        />
        <div className="flex justify-end gap-2">
          <button onClick={() => onOpenChange(false)} className="h-[32px] rounded-[7px] border border-[#e5e5e5] px-3 text-[12.5px] font-medium hover:bg-[#fafafa]">
            Cancel
          </button>
          <button
            disabled={!note.trim()}
            onClick={() => {
              onOpenChange(false)
              onSend()
            }}
            className="h-[32px] rounded-[7px] bg-[#171717] px-3 text-[12.5px] font-medium text-white hover:bg-[#262626] disabled:pointer-events-none disabled:bg-[#e5e5e5] disabled:text-[#a3a3a3]"
          >
            Send for remodel
          </button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

/** Prototype control in the What's changed panel: a reviewer signs off a Ready for Review task (F5). */
function ReviewerSignOff({ taskId }: { taskId: string }) {
  const { tasks, updateTask, showToast } = useStore()
  const task = tasks.find((t) => t.id === taskId)
  if (!task) return null
  const waiting = task.status === 'Ready for Review' && !task.reviewerSignedOff
  return (
    <div className="flex flex-col gap-2 border-b border-[#e5e5e5] px-4 py-3">
      <div className="text-[12px] font-medium text-[#737373]">Reviewer</div>
      <button
        disabled={!waiting}
        onClick={() => {
          updateTask(taskId, { reviewerSignedOff: true })
          showToast(`${personById(REVIEWER_ID)!.short} signed off`)
        }}
        className="h-[30px] rounded-[7px] border border-[#e5e5e5] bg-white px-2 text-[12px] font-medium hover:bg-[#f5f5f5] disabled:pointer-events-none disabled:text-[#a3a3a3]"
      >
        {task.status !== 'Ready for Review' ? 'Set Ready for Review first' : task.reviewerSignedOff ? 'Signed off' : `Sign off as ${personById(REVIEWER_ID)!.short}`}
      </button>
    </div>
  )
}
