import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowDown,
  ArrowUp,
  Building2,
  CalendarClock,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  Clock,
  Columns3,
  Ellipsis,
  Hand,
  Hash,
  ListFilter,
  Search,
  SearchX,
  Star,
  User,
  X,
  type LucideIcon,
} from 'lucide-react'
import { AppShell } from '@/components/portal/AppShell'
import { AssigneeCell, ClaimerCell } from '@/components/portal/assignee'
import { SlaPill, TaskStatusChip, TaskTypeChip } from '@/components/portal/chips'
import { ColumnFilter } from '@/components/portal/FilterPicker'
import { EmptyState, EmptyStateButton } from '@/components/portal/EmptyState'
import { FiltersPanel } from '@/components/portal/FiltersPanel'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { PriorityPanel } from '@/components/portal/PriorityPanel'
import { TaskTypeMenuItems } from '@/components/portal/TaskTypeMenu'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { currentUserId, personById } from '@/data/people'
import { taskPath, type Task, type TaskType } from '@/data/tasks'
import {
  CARD_LABEL,
  cardMatch,
  COL_LABEL,
  colOptions,
  emptyCols,
  facetCounts,
  passes,
  valueLabel,
  type CardKey,
  type ColKey,
  type Filters,
} from '@/lib/filters'
import { minutesLeft, slaState } from '@/lib/sla'
import { TASK_LIST_CHANGES } from '@/data/changes'
import { useStore } from '@/lib/store'
import { cn } from '@/lib/utils'

const COLUMNS = [
  { key: 'sla', label: 'SLA' },
  { key: 'type', label: 'Task Type' },
  { key: 'room', label: 'Room Type' },
  { key: 'roomId', label: 'Room ID' },
  { key: 'org', label: 'Organization' },
  { key: 'status', label: 'Status' },
  { key: 'claimed', label: 'Claimed by' },
  { key: 'assignee', label: 'Assigned to' },
] as const
type ShowKey = (typeof COLUMNS)[number]['key']
const FILTER_COLS: ColKey[] = ['type', 'room', 'org', 'status', 'claimed', 'assignee']
const PICKER_COLS: ColKey[] = ['room', 'org', 'status', 'claimed', 'assignee'] // task type has its own dropdown

const CARDS: { key: CardKey; icon: LucideIcon; hint: string; danger?: boolean }[] = [
  { key: 'mine', icon: User, hint: 'Assigned to you, including reviews' },
  { key: 'overdue', icon: CircleAlert, hint: 'Past due date', danger: true },
  { key: 'today', icon: CalendarClock, hint: 'Must finish today to meet SLA' },
  { key: 'inProgress', icon: Clock, hint: 'Currently being worked on' },
]

const emptyFilters = (): Filters => ({ card: null, query: '', priority: false, cols: emptyCols() })

export { taskPath } from '@/data/tasks'

export default function TaskQueue() {
  const { tasks: allTasks, now, updateTask, claim: claimOne, unclaim: unclaimOne, isPriority, toggleStar, showToast } = useStore()
  // Done tasks are gone from the list completely: rows, counts and filters.
  const tasks = useMemo(() => allTasks.filter((t) => t.status !== 'Done'), [allTasks])
  const navigate = useNavigate()
  const [filters, setFilters] = useState<Filters>(emptyFilters)
  const [slaAsc, setSlaAsc] = useState(true)
  const [hidden, setHidden] = useState<Set<ShowKey>>(new Set())
  const [pageSize, setPageSize] = useState(20)
  const [page, setPage] = useState(0)
  const [detailsId, setDetailsId] = useState<string | null>(null)

  // Any filter change goes back to page 1.
  const update = (fn: (f: Filters) => Filters) => {
    setFilters(fn)
    setPage(0)
  }
  const setCol = (col: ColKey, values: string[]) => update((f) => ({ ...f, cols: { ...f.cols, [col]: values } }))
  const setType = (t: TaskType | null) => setCol('type', t ? [t] : [])
  const toggleCard = (card: CardKey) => {
    if (card === 'overdue') setSlaAsc(true) // overdue reads oldest first
    update((f) => ({ ...f, card: f.card === card ? null : card }))
  }
  const clearAll = () => update((f) => ({ ...f, card: null, priority: false, cols: emptyCols() }))

  const rows = useMemo(() => {
    const dir = slaAsc ? 1 : -1
    return tasks
      .filter((t) => passes(t, filters, now, isPriority))
      .sort((a, b) => {
        if ((a.dueAt == null) !== (b.dueAt == null)) return a.dueAt == null ? 1 : -1 // done at the bottom
        // Priority tasks (starred, or from a priority customer) go to the top, then by time left.
        const pa = isPriority(a) ? 0 : 1
        const pb = isPriority(b) ? 0 : 1
        if (pa !== pb) return pa - pb
        if (a.dueAt == null || b.dueAt == null) return 0
        return (a.dueAt - b.dueAt) * dir
      })
  }, [tasks, filters, now, slaAsc, isPriority])

  // Faceted counts: each number is how many rows you'd see by picking that option.
  const facets = useMemo(
    () =>
      Object.fromEntries(FILTER_COLS.map((c) => [c, facetCounts(c, tasks, filters, now, isPriority)])) as Record<
        ColKey,
        Map<string, number>
      >,
    [tasks, filters, now, isPriority],
  )
  const options = useMemo(
    () => Object.fromEntries(FILTER_COLS.map((c) => [c, colOptions(c, tasks)])) as Record<ColKey, string[]>,
    [tasks],
  )
  const cardCount = (card: CardKey) =>
    tasks.filter((t) => passes(t, filters, now, isPriority, 'card') && cardMatch(card, t, now)).length
  const priorityCount = tasks.filter((t) => passes(t, filters, now, isPriority, 'priority') && isPriority(t)).length
  const typeTotal = [...facets.type.values()].reduce((a, b) => a + b, 0)
  const typeSel = (filters.cols.type[0] as TaskType | undefined) ?? null
  const activeFilterCount = PICKER_COLS.filter((c) => filters.cols[c].length).length + (typeSel ? 1 : 0) + (filters.priority ? 1 : 0)

  const pages = Math.max(1, Math.ceil(rows.length / pageSize))
  const safePage = Math.min(page, pages - 1)
  const pageRows = rows.slice(safePage * pageSize, safePage * pageSize + pageSize)
  const show = (k: ShowKey) => !hidden.has(k)
  const firstClaimId = pageRows.find((t) => t.claimedById == null)?.id
  const firstModellingId = pageRows.find((t) => t.type === 'Modelling')?.id
  const filterProps = (col: ColKey) => ({
    col,
    options: options[col],
    counts: facets[col],
    selected: filters.cols[col],
    onChange: (v: string[]) => setCol(col, v),
  })
  const hasChips = !!(filters.card || filters.priority || PICKER_COLS.some((c) => filters.cols[c].length))
  const chips = (
    <>
      {filters.card && <FilterChip label={CARD_LABEL[filters.card]} onRemove={() => update((f) => ({ ...f, card: null }))} />}
      {filters.priority && <FilterChip label="Priority" onRemove={() => update((f) => ({ ...f, priority: false }))} />}
      {PICKER_COLS.filter((c) => filters.cols[c].length).map((c) => (
        <FilterChip
          key={c}
          label={`${COL_LABEL[c]}: ${options[c]
            .filter((v) => filters.cols[c].includes(v))
            .map((v) => valueLabel(c, v))
            .join(', ')}`}
          onRemove={() => setCol(c, [])}
        />
      ))}
    </>
  )
  const clearAllButton = (
    <button onClick={clearAll} className="h-[35px] px-1.5 text-[13px] whitespace-nowrap text-[#525252] hover:text-[#0a0a0a] hover:underline">
      Clear all
    </button>
  )
  const typeMenu = <TaskTypeMenuItems selected={typeSel} counts={facets.type} total={typeTotal} onSelect={setType} />

  // One task at a time: claiming while I already have one shows a message with a link to it instead.
  const claim = (t: Task) => claimOne(t.id)
  const unclaim = (t: Task) => unclaimOne(t.id)
  // Claimed by picker: claiming it myself works like the Claim button (M2 included); someone else claims it
  // for them; Not claimed releases it.
  const setClaimer = (t: Task, id: string | null) => {
    if (id === t.claimedById) return
    if (!id) return unclaim(t)
    if (id === currentUserId) return claim(t)
    updateTask(t.id, {
      claimedById: id,
      assigneeId: t.assigneeId ?? id,
      status: t.status === 'Not started' ? 'In Progress' : t.status,
    })
    showToast(`Claimed by ${personById(id)!.name}`)
  }
  // Reassigning a claimed task hands the claim over too; unassigning releases it.
  const reassign = (t: Task, id: string | null) => {
    const claimed = t.claimedById != null
    updateTask(t.id, {
      assigneeId: id,
      sentById: null,
      claimedById: claimed ? id : null,
      status: claimed && !id && t.status === 'In Progress' ? 'Not started' : t.status,
    })
    const who = personById(id)
    showToast(who ? `Assigned to ${who.name}` : 'Unassigned')
  }
  const copy = (label: string, value: string) => {
    navigator.clipboard?.writeText(value).catch(() => {})
    showToast(`${label} copied`)
  }
  const open = (t: Task) => {
    const path = taskPath(t)
    navigate(path)
  }
  const star = (t: Task) => {
    const next = !isPriority(t)
    toggleStar(t)
    showToast(next ? 'Marked as priority' : 'Removed from priority')
  }

  return (
    <AppShell crumbs={[{ label: 'Tasks' }]} changes={TASK_LIST_CHANGES} search={{ value: filters.query, onChange: (q) => update((f) => ({ ...f, query: q })) }}>
      <div className="@container/page flex flex-col gap-4 px-[17px] pt-4 pb-6">
        {/* Summary cards: click to filter, click again to clear */}
        <div className="grid grid-cols-4 gap-[18px] @max-[640px]/page:grid-cols-2" data-change="summary-cards">
          {CARDS.map((c) => (
            <SummaryCard
              key={c.key}
              title={CARD_LABEL[c.key]}
              icon={c.icon}
              value={cardCount(c.key)}
              hint={c.hint}
              danger={c.danger}
              selected={filters.card === c.key}
              onClick={() => toggleCard(c.key)}
            />
          ))}
        </div>

        {/* Toolbar. It's a container so it adapts to its own width (the page gets narrower when the
            sidebar or the What's changed panel is open): the search box shrinks first, filter chips move
            to their own row, and on very narrow widths two buttons drop to icon only. */}
        <div className="@container flex flex-col gap-[10px]">
        <div className="flex flex-wrap items-center gap-[10px]">
          <label className="flex h-9 max-w-[260px] min-w-[150px] flex-[1_1_150px] items-center gap-2 rounded-lg border border-[#e5e5e5] px-[13px] focus-within:border-[#a3a3a3]">
            <Search className="size-3.5 text-[#a3a3a3]" />
            <input
              value={filters.query}
              onChange={(e) => update((f) => ({ ...f, query: e.target.value }))}
              placeholder="Search tasks..."
              className="w-full bg-transparent text-[13px] outline-none placeholder:text-[#a3a3a3]"
            />
            {filters.query && (
              <button onClick={() => update((f) => ({ ...f, query: '' }))} aria-label="Clear search">
                <X className="size-3.5 text-[#737373]" />
              </button>
            )}
          </label>

          {/* Filters: one panel that drills in place */}
          <FiltersPanel
            priority={filters.priority}
            priorityCount={priorityCount}
            onPriority={(on) => update((f) => ({ ...f, priority: on }))}
            typeSel={typeSel}
            typeTotal={typeTotal}
            typeCounts={facets.type}
            onType={setType}
            pickerCols={PICKER_COLS}
            listProps={filterProps}
            activeCount={activeFilterCount}
            onClearAll={() => update((f) => ({ ...f, priority: false, cols: emptyCols() }))}
          />

          {/* Task type dropdown: the one task type filter */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <ToolbarButton active={!!typeSel} data-change="type-dropdown">
                {typeSel ?? 'All task types'}
                <span className="font-normal text-[#a3a3a3] tabular-nums">{typeSel ? (facets.type.get(typeSel) ?? 0) : typeTotal}</span>
                <ChevronDown className="size-3.5" />
              </ToolbarButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-[240px] p-[5px]">
              {typeMenu}
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Wide: chips sit inline, on one line, so the table never jumps while a picker is open */}
          {hasChips && (
            <>
              <div className="hidden min-w-0 shrink items-center gap-[10px] overflow-x-auto [scrollbar-width:none] @min-[1100px]:flex">{chips}</div>
              <div className="hidden shrink-0 @min-[1100px]:block">{clearAllButton}</div>
            </>
          )}
          <div className="flex-1" />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <ToolbarButton active={hidden.size > 0} aria-label="Columns">
                <Columns3 className="size-3.5" />
                <span className="@max-[680px]:hidden">Columns</span>
              </ToolbarButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-[180px]">
              {COLUMNS.map((c) => (
                <DropdownMenuCheckboxItem
                  key={c.key}
                  checked={show(c.key)}
                  onSelect={(e) => e.preventDefault()}
                  onCheckedChange={(v) =>
                    setHidden((h) => {
                      const n = new Set(h)
                      if (v) n.delete(c.key)
                      else n.add(c.key)
                      return n
                    })
                  }
                  className="text-[13px]"
                >
                  {c.label}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {/* Narrower: chips get their own row */}
        {hasChips && (
          <div className="flex flex-wrap items-center gap-[10px] @min-[1100px]:hidden">
            {chips}
            {clearAllButton}
          </div>
        )}
        </div>

        {/* Table */}
        <div className="overflow-hidden rounded-xl border border-[#e5e5e5]">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1150px] border-collapse text-[12.5px] text-[#262626]">
              <thead>
                <tr className="h-11 border-b border-[#e5e5e5] bg-[#fafafa] text-left text-[#0a0a0a]">
                  <th className="w-[34px] pl-[6px]" aria-label="Priority" data-change="star-header">
                    <PriorityPanel tasks={tasks} />
                  </th>
                  {show('sla') && (
                    <Th className="w-[158px] pl-1" dataChange="sla-header">
                      <button className="flex items-center gap-1.5" onClick={() => setSlaAsc((v) => !v)} title="Sort by time left">
                        SLA {slaAsc ? <ArrowUp className="size-[13px]" /> : <ArrowDown className="size-[13px]" />}
                      </button>
                    </Th>
                  )}
                  {show('type') && (
                    <Th
                      className="w-[160px]"
                      filter={
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button
                              aria-label="Filter Task type"
                              data-change="type-filter"
                              className={cn(
                                'flex size-6 items-center justify-center rounded-md',
                                typeSel ? 'bg-[#171717] text-white' : 'text-[#a3a3a3] hover:bg-black/5 hover:text-[#525252]',
                              )}
                            >
                              <ListFilter className="size-3.5" />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="start" className="w-[240px] p-[5px]">
                            {typeMenu}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      }
                    >
                      Task Type
                    </Th>
                  )}
                  {show('room') && (
                    <Th className="w-[115px]" filter={<ColumnFilter {...filterProps('room')} />}>
                      Room Type
                    </Th>
                  )}
                  {show('roomId') && <Th>Room ID</Th>}
                  {show('org') && (
                    <Th className="w-[125px]" filter={<ColumnFilter {...filterProps('org')} />}>
                      Organization
                    </Th>
                  )}
                  {show('status') && (
                    <Th className="w-[125px]" filter={<ColumnFilter {...filterProps('status')} />}>
                      Status
                    </Th>
                  )}
                  {show('claimed') && (
                    <Th className="w-[110px]" dataChange="claimed-header" filter={<ColumnFilter {...filterProps('claimed')} />}>
                      Claimed by
                    </Th>
                  )}
                  {show('assignee') && (
                    <Th className="w-[122px]" dataChange="assignee-header" filter={<ColumnFilter {...filterProps('assignee')} />}>
                      Assigned to
                    </Th>
                  )}
                  <Th className="w-[110px]" />
                </tr>
              </thead>
              <tbody>
                {pageRows.map((t, i) => (
                  <Row
                    key={t.id}
                    first={i === 0}
                    firstModelling={t.id === firstModellingId}
                    firstClaim={t.id === firstClaimId}
                    task={t}
                    now={now}
                    show={show}
                    priority={isPriority(t)}
                    onStar={() => star(t)}
                    onAssign={(id) => reassign(t, id)}
                    onClaimBy={(id) => setClaimer(t, id)}
                    onOpen={() => open(t)}
                    onDetails={() => setDetailsId(t.id)}
                    onClaim={() => claim(t)}
                    onUnclaim={() => unclaim(t)}
                    onCopy={copy}
                  />
                ))}
                {pageRows.length === 0 && (
                  <tr>
                    <td colSpan={10}>
                      <EmptyState
                        icon={SearchX}
                        title="No tasks match"
                        line="Try other filters, or clear them to see every task."
                        action={<EmptyStateButton onClick={() => update(emptyFilters)}>Clear filters and search</EmptyStateButton>}
                      />
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {/* Footer */}
          <div className="flex h-11 items-center justify-end gap-7 border-t border-[#e5e5e5] px-4 text-[12.5px]">
            <div className="flex items-center gap-[10px]">
              Page Size:
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button className="flex items-center gap-1.5 rounded-[7px] border border-[#e5e5e5] py-1.5 pr-[10px] pl-3 hover:bg-[#fafafa]">
                    {pageSize} <ChevronDown className="size-[13px]" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  {[10, 20, 50].map((n) => (
                    <DropdownMenuItem
                      key={n}
                      onSelect={() => {
                        setPageSize(n)
                        setPage(0)
                      }}
                    >
                      <span className="flex-1">{n}</span>
                      {n === pageSize && <Check className="size-3.5" />}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            <span data-testid="footer-range">
              {rows.length === 0 ? 0 : safePage * pageSize + 1} to {Math.min(rows.length, (safePage + 1) * pageSize)} of {rows.length}
            </span>
            <div className="flex items-center gap-3">
              <PageBtn label="First page" disabled={safePage === 0} onClick={() => setPage(0)} icon={ChevronsLeft} />
              <PageBtn label="Previous page" disabled={safePage === 0} onClick={() => setPage(safePage - 1)} icon={ChevronLeft} />
              <span>
                Page {safePage + 1} of {pages}
              </span>
              <PageBtn label="Next page" disabled={safePage >= pages - 1} onClick={() => setPage(safePage + 1)} icon={ChevronRight} />
              <PageBtn label="Last page" disabled={safePage >= pages - 1} onClick={() => setPage(pages - 1)} icon={ChevronsRight} />
            </div>
          </div>
        </div>
      </div>

      <TaskDetails task={tasks.find((t) => t.id === detailsId) ?? null} onClose={() => setDetailsId(null)} />
    </AppShell>
  )
}

function Row({
  first,
  firstModelling,
  firstClaim,
  task: t,
  now,
  show,
  priority,
  onStar,
  onAssign,
  onClaimBy,
  onOpen,
  onDetails,
  onClaim,
  onUnclaim,
  onCopy,
}: {
  first: boolean
  firstModelling: boolean
  firstClaim: boolean
  task: Task
  now: number
  show: (k: ShowKey) => boolean
  priority: boolean
  onStar: () => void
  onAssign: (id: string | null) => void
  onClaimBy: (id: string | null) => void
  onOpen: () => void
  onDetails: () => void
  onClaim: () => void
  onUnclaim: () => void
  onCopy: (label: string, value: string) => void
}) {
  const mins = minutesLeft(t.dueAt, now)
  const overdue = slaState(mins) === 'overdue'
  const claimedByMe = t.claimedById === currentUserId
  return (
    <tr
      // The whole row opens the task. Buttons in the row (star, Claim, assignee, menu) keep their own
      // action, and clicks inside menus or pickers (which render elsewhere on the page) are ignored.
      onClick={(e) => {
        const target = e.target as HTMLElement
        if (!e.currentTarget.contains(target)) return
        if (target.closest('button, a, input, [role=menuitem]')) return
        onOpen()
      }}
      data-change={first ? 'task-row' : undefined}
      className={cn(
        'h-[42px] cursor-pointer border-b border-[#f0f0f0] last:border-b-0',
        overdue ? 'bg-[#fef2f2] hover:bg-[#fde8e8]' : 'hover:bg-[#fafafa]',
      )}
    >
      <td className="pl-[6px]">
        <button
          onClick={onStar}
          onDoubleClick={(e) => e.stopPropagation()}
          aria-label={priority ? 'Remove priority' : 'Mark as priority'}
          aria-pressed={priority}
          // Like Gmail: no background on hover, only the star itself darkens
          className="group flex size-7 items-center justify-center rounded-md focus-visible:outline-2 focus-visible:outline-[#a3a3a3]"
        >
          <Star
            className={cn(
              'size-4 transition-colors',
              priority ? 'fill-[#171717] text-[#171717]' : 'text-[#c4c4c4] group-hover:text-[#525252]',
            )}
          />
        </button>
      </td>
      {show('sla') && (
        <Td className="pl-1">
          <SlaPill mins={mins} />
        </Td>
      )}
      {show('type') && (
        <Td>
          <span className="flex items-center gap-1.5">
            <TaskTypeChip type={t.type} />
            {t.type === 'Modelling' && <LabelingIndicator done={t.damageLabeled} dataChange={firstModelling ? 'labeling-indicator' : undefined} />}
          </span>
        </Td>
      )}
      {show('room') && <Td>{t.roomType}</Td>}
      {show('roomId') && (
        <Td className="max-w-0">
          <span className="block truncate" title={t.roomId}>
            {t.roomId}
          </span>
        </Td>
      )}
      {show('org') && <Td>{t.org}</Td>}
      {show('status') && (
        <Td>
          <TaskStatusChip status={t.status} />
        </Td>
      )}
      {show('claimed') && (
        // Claimed by: initials like Assigned to, full name on hover; click to claim it for yourself or someone else
        <Td>
          <ClaimerCell claimedById={t.claimedById} onChange={onClaimBy} />
        </Td>
      )}
      {show('assignee') && (
        <td className="px-[10px]">
          <AssigneeCell assigneeId={t.assigneeId} onChange={onAssign} />
        </td>
      )}
      <td className="pr-[12px] pl-[8px]">
        <div className="flex items-center justify-end gap-[8px] text-[#262626]">
          {t.claimedById == null && (
            <button
              onClick={onClaim}
              data-change={firstClaim ? 'claim-button' : undefined}
              onDoubleClick={(e) => e.stopPropagation()}
              className="flex h-[26px] items-center gap-1 rounded-[7px] border border-[#e5e5e5] bg-white px-2 text-[12px] font-medium hover:bg-[#f5f5f5]"
            >
              <Hand className="size-3.5" /> Claim
            </button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="rounded p-0.5 hover:bg-black/5" aria-label="More actions">
                <Ellipsis className="size-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-[190px]">
              <DropdownMenuItem className="text-[13px]" onSelect={onOpen}>
                Open task
              </DropdownMenuItem>
              <DropdownMenuItem className="text-[13px]" onSelect={onDetails}>
                Task details
              </DropdownMenuItem>
              {claimedByMe && t.status !== 'Done' && (
                <DropdownMenuItem className="text-[13px]" onSelect={onUnclaim}>
                  Release claim
                </DropdownMenuItem>
              )}
              {t.assigneeId !== currentUserId && (
                <DropdownMenuItem className="text-[13px]" onSelect={() => onAssign(currentUserId)}>
                  Assign to me
                </DropdownMenuItem>
              )}
              {t.assigneeId && (
                <DropdownMenuItem className="text-[13px]" onSelect={() => onAssign(null)}>
                  Unassign
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem className="text-[13px]" onSelect={() => onCopy('Room ID', t.roomId)}>
                Copy room ID
              </DropdownMenuItem>
              <DropdownMenuItem className="text-[13px]" onSelect={() => onCopy('Claim ID', t.claimId)}>
                Copy claim ID
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </td>
    </tr>
  )
}

/** M1: on Modelling rows, whether damage labeling for the room is done. Modelers can claim either way. */
function LabelingIndicator({ done, dataChange }: { done: boolean; dataChange?: string }) {
  const label = done ? 'Damage labeling done' : 'Damage labeling not done yet'
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={0} aria-label={label} data-change={dataChange} className="flex size-4 items-center justify-center text-[#a3a3a3]">
          {done ? <CircleCheck className="size-3.5" /> : <CircleDashed className="size-3.5" />}
        </span>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

/** Task details, laid out like the row hover card in "UI TQ1 · C2 · Overdue selected". */
function TaskDetails({ task, onClose }: { task: Task | null; onClose: () => void }) {
  const assignee = personById(task?.assigneeId)
  return (
    <Dialog open={!!task} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="w-[380px] gap-0 p-0">
        {task && (
          <>
            <div className="flex flex-col gap-3 p-4">
              <div className="flex items-center justify-between pr-6">
                <TaskTypeChip type={task.type} />
                <TaskStatusChip status={task.status} />
              </div>
              <DialogHeader className="gap-0.5 text-left">
                <DialogTitle className="text-[14px] font-semibold">{task.roomType}</DialogTitle>
                <DialogDescription className="text-[11.5px] text-[#737373]">{task.roomId}</DialogDescription>
              </DialogHeader>
              <div className="h-px bg-[#e5e5e5]" />
              <Field icon={Hash} label="Claim ID" value={task.claimId} />
              <Field icon={Building2} label="Organization" value={task.org} />
              <Field icon={User} label="Assigned To" value={assignee ? `${assignee.name} · ${assignee.email}` : 'Unassigned'} />
              <Field icon={CalendarDays} label="Claim Opened" value={task.claimOpened} />
            </div>
            {!taskPath(task) && (
              <div className="rounded-b-xl border-t border-[#e5e5e5] bg-[#fafafa] px-4 py-2.5 text-[11.5px] text-[#737373]">
                {task.type} task pages aren't part of this prototype.
              </div>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

function Field({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return (
    <div className="flex gap-2">
      <Icon className="mt-px size-[13px] text-[#737373]" />
      <div className="min-w-0">
        <div className="text-[11px] text-[#737373]">{label}</div>
        <div className="truncate text-[12.5px] text-[#0a0a0a]">{value}</div>
      </div>
    </div>
  )
}

function SummaryCard({
  title,
  icon: Icon,
  value,
  hint,
  danger,
  selected,
  onClick,
}: {
  title: string
  icon: LucideIcon
  value: number
  hint: string
  danger?: boolean
  selected: boolean
  onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        'flex flex-col gap-3 rounded-xl border px-5 pt-5 pb-[18px] text-left transition-colors',
        // selected state from "UI TQ1 · C2 · Overdue selected": dark border + light fill
        selected ? 'border-transparent bg-[#fafafa] outline-[1.5px] outline-[#171717] outline-solid' : 'border-[#e5e5e5] bg-white hover:border-[#d4d4d4] hover:bg-[#fcfcfc]',
      )}
    >
      <div className="flex w-full items-center justify-between text-[13.5px] font-medium">
        {title}
        <Icon className="size-4 text-[#525252]" />
      </div>
      <div className={cn('text-[24px] leading-none font-semibold', danger && 'text-[#dc2626]')}>{value}</div>
      <div className="text-[11.5px] text-[#737373]">{hint}</div>
    </button>
  )
}

function ToolbarButton({ children, active, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }) {
  return (
    <button
      {...props}
      className={cn(
        'flex h-[35px] shrink-0 items-center gap-[7px] rounded-[7px] border bg-white pr-[14px] pl-[13px] text-[12.5px] font-medium whitespace-nowrap hover:bg-[#fafafa]',
        active ? 'border-[#a3a3a3]' : 'border-[#e5e5e5]',
      )}
    >
      {children}
    </button>
  )
}

function FilterChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className="flex h-[35px] max-w-[300px] shrink-0 items-center gap-1.5 rounded-lg border border-[#e5e5e5] bg-[#f5f5f5] pr-2 pl-[10px] text-[13px] font-medium text-[#171717]">
      <span className="truncate">{label}</span>
      <button onClick={onRemove} aria-label={`Remove ${label}`} className="rounded p-0.5 hover:bg-black/10">
        <X className="size-[13px]" />
      </button>
    </span>
  )
}

function Th({
  children,
  className,
  filter,
  dataChange,
}: {
  children?: React.ReactNode
  className?: string
  filter?: React.ReactNode
  dataChange?: string
}) {
  return (
    <th className={cn('px-[12px] font-medium whitespace-nowrap', className)} data-change={dataChange}>
      {filter ? (
        <span className="flex items-center justify-between gap-2">
          {children}
          {filter}
        </span>
      ) : (
        children
      )}
    </th>
  )
}

function Td({ children, className }: { children: React.ReactNode; className?: string }) {
  return <td className={cn('px-[12px] whitespace-nowrap', className)}>{children}</td>
}

function PageBtn({ icon: Icon, disabled, onClick, label }: { icon: LucideIcon; disabled: boolean; onClick: () => void; label: string }) {
  return (
    <button disabled={disabled} onClick={onClick} aria-label={label} className="disabled:text-[#d4d4d4]">
      <Icon className="size-4" />
    </button>
  )
}
