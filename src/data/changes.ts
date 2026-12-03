// Rows for the "What's changed" panel: what's new or different from the current portal, per page.
// `target` matches a data-change="…" attribute on the page element that gets outlined.

export type Change = {
  id: string
  code: string // PRD number
  title: string
  kind: 'New' | 'Changed'
  detail: string
  target: string
  /**
   * What clicking the row opens: 'click' presses the outlined element (a menu or panel button);
   * any other value asks the page to open that modal (e.g. 'materials').
   */
  opens?: string
  /** With opens: 'click', the element to press when it isn't the outlined one (e.g. a menu's trigger). */
  press?: string
  /** Small grey tags to the right of the title */
  tags?: Tag[]
  /** Design improvements (not in the PRD) are listed in their own group under the PRD rows. */
  design?: boolean
  /** From the Dec 2 review call: own group, under the PRD rows and above Design improvements. */
  call?: boolean
}

export type Tag = 'Team lead+' | 'Already in the portal' | 'Needs data' | 'Paused'

// Design improvements (not in the PRD). Each page lists the ones that apply to it.
// Numbered UX1, UX2… like the PRD codes. Each one keeps its number on every page it shows on.
const D = (code: string, id: string, title: string, detail: string, target: string): Change => ({ id: `x-${id}`, code, title, kind: 'Changed', detail, target, design: true })
const WHOLE_ROW = D('UX1', 'row', 'Whole row opens the task', 'Clicking anywhere on a row opens it without claiming it.', 'task-row')
const TYPE_FILTER = D('UX2', 'type', 'Task Type filter', 'Shows the task types to pick from, without less than / more than options.', 'type-filter')
const FILTER_MENUS = D('UX3', 'menus', 'Filters and dropdowns', 'Cleaner filter menus and dropdowns across the table.', 'filters-button')
const CLAIM_ICON = D('UX4', 'icon', 'Claim icon', 'The lock is replaced with a hand icon.', 'claim-button')
const CLAIM_PLACE = D('UX7', 'place', 'Claim and Unclaim in one place', 'Same position on Image QA, Final QA and Modeling: bottom bar, right side. On Damage Labeling it sits at the top right, so the bottom bar keeps only its two buttons.', 'claim-control')
const ONE_TASK = (target: string) => D('UX5', `one-${target}`, 'One task at a time', 'You can only claim one task at a time.', target)
const POINTER = D('UX6', 'pointer', 'Pointer cursor', 'Anything clickable, like the summary cards, shows a pointer.', 'summary-cards')
const TASK_PAGE_DESIGN = [CLAIM_PLACE, ONE_TASK('claim-control')]
const ON_SHIFT: Change = {
  ...D('UX10', 'on-shift', 'On shift / Off shift', "The teammate picker shows who's on shift. The portal doesn't track shifts today, so this can only be added once we have that information.", 'reviewer-picker'),
  tags: ['Needs data'],
}
const FQA_BUTTONS = D(
  'UX8',
  'fqa-buttons',
  'Buttons grouped by what they do',
  'Claim, Save, Add Rules, Ready for Review and Approve Task sit together at the bottom right, in the order you use them. Regenerate QA Materials and Abort Duplicate Room sit on the left, as in today\'s portal. View ESX sits top right.',
  'task-actions',
)

/** Header rows, shown on every page that has a What's changed panel. */
export const HEADER_CHANGES: Change[] = [
  {
    id: 'c2',
    code: 'C2',
    title: 'Notifications',
    kind: 'New',
    detail: 'The bell shows a dot when something is unread. Click it for the list, newest first; click one to open its task. Mark all as read at the top, Notification settings at the bottom. Sending a review request adds one.',
    target: 'notifications',
    opens: 'click',
    call: true,
  },
]

export const TASK_LIST_CHANGES: Change[] = [
  {
    id: 'd6',
    code: 'D6',
    title: 'SLA warnings',
    kind: 'Changed',
    detail: 'SLA is now the first column. Overdue dark red, under 1 hour light red, everything else grey.',
    target: 'sla-header',
  },
  {
    id: 'd1-5',
    code: 'D1–D5',
    title: 'Summary cards',
    kind: 'Changed',
    detail: 'Each card shows a live count and filters the list when clicked. Total Tasks card removed. Clicking Tasks Queue in the nav clears all filters.',
    target: 'summary-cards',
  },
  {
    id: 'd2',
    code: 'D2',
    title: 'Task type counts',
    kind: 'Changed',
    detail: 'Counts per task type live in this dropdown instead of a Total Tasks card.',
    target: 'type-dropdown',
    opens: 'click',
  },
  {
    id: 'd11-star',
    code: 'D11',
    title: 'Priority star',
    kind: 'New',
    detail: 'Star a single task to mark it priority: the star turns black and the task moves to the top of the list. Click the star in the table header to mark whole customers as priority. Filterable from the Filters menu.',
    target: 'priority-settings',
    opens: 'click',
    tags: ['Team lead+'],
  },
  {
    id: 'd11-types',
    code: 'D11',
    title: 'Priority by task type',
    kind: 'New',
    detail: 'Priority settings has a second section, Task types. Mark a whole task type as priority, for example Remodel or Ready for Review, and its tasks get the star automatically, the same as priority customers.',
    target: 'priority-types',
    press: 'priority-settings',
    opens: 'click',
    tags: ['Team lead+'],
  },
  {
    id: 'm1',
    code: 'M1',
    title: 'Labeling indicator',
    kind: 'New',
    detail: "Modelling rows show a small icon after the task type: a dashed grey circle when damage labeling isn't done yet, and the same circle solid with a check inside when it's done. Hover for the words. Modelers can claim either way.",
    target: 'labeling-indicator',
  },
  {
    id: 'd7',
    code: 'D7',
    title: 'Claimed by and Assigned to',
    kind: 'Changed',
    detail: 'Two columns: Claimed by shows who picked the task up, Assigned to who it is with now. Both show initials in a white circle, with the full name on hover; a dashed circle with a plus means nobody. Click either circle to pick someone. Both can be filtered.',
    target: 'assignee-header',
  },
  {
    id: 'd8',
    code: 'D8',
    title: 'Claim button',
    kind: 'Changed',
    detail: 'Lock icon replaced with a clear Claim button, only on unclaimed tasks.',
    target: 'claim-button',
  },
  WHOLE_ROW,
  TYPE_FILTER,
  FILTER_MENUS,
  CLAIM_ICON,
  ONE_TASK('claim-button'),
  POINTER,
]

export const DAMAGE_LABELING_CHANGES: Change[] = [
  {
    id: 'l3',
    code: 'L3',
    title: 'Persistent draw',
    kind: 'Changed',
    detail: 'Drawing stays on after each shape until Esc. The hint sits on the photo.',
    target: 'draw-hint',
    tags: ['Already in the portal'],
  },
  {
    id: 'l7',
    code: 'L7',
    title: 'Magic wand removed',
    kind: 'Changed',
    detail: 'The magic wand is gone from the toolbar. The pen is the first tool and is on by default.',
    target: 'draw-tools',
  },
  {
    id: 'l5-finish',
    code: 'L5',
    title: 'Finish labeling',
    kind: 'Changed',
    detail: '"Complete" renamed to "Finish labeling", next to one "No damage, next photo" button that reads "Next photo" once the photo has labels. The bar stays fixed and the same under both tabs.',
    target: 'photo-buttons',
    tags: ['Already in the portal'],
  },
  {
    id: 'l6',
    code: 'L6',
    title: 'Review',
    kind: 'New',
    detail: 'A Review tab, always next to Labels, replaces the Send for review modal. Before anyone is asked it says "Not sure about this room?" with one Choose a teammate button; "Not sure? Ask for review" under the questions opens it too. Picking a teammate asks them right away: "You asked [name]" shows in the thread, they get a notification and the task goes in their My Tasks. Click the Reviewer field to add more people; nobody is replaced, and with two or more it reads Reviewers. Replies are a comment thread; a reply can be resolved. A number on Review counts new comments since you last looked. Use Review state above to see each state.',
    target: 'review-tab',
    opens: 'click',
  },
  {
    id: 'l4',
    code: 'L4',
    title: 'Space to draw',
    kind: 'New',
    detail: 'Press Space to start a new shape, the same as clicking the photo. The hint on the photo says so.',
    target: 'draw-hint',
    tags: ['Already in the portal'],
  },
  {
    id: 'l1',
    code: 'L1',
    title: 'Materials',
    kind: 'Changed',
    detail: 'Materials open in a modal. One box searches and adds: type a new name and press Enter to create it. Rename, delete, and sort A to Z, Most used or by drag. Only team lead and above can add, rename or delete. Typing a name close to an existing one, like "Tile floor" when "Tile" exists, lists the similar materials and still lets you add it.',
    target: 'manage-materials',
    opens: 'materials',
    tags: ['Team lead+'],
  },
  CLAIM_PLACE,
  ON_SHIFT,
]

export const IMAGE_QA_CHANGES: Change[] = [
  {
    id: 'q1',
    code: 'Q1',
    title: 'Auto-pass',
    kind: 'New',
    detail: 'Photos passed by automation show an icon. Confidence shows on hover.',
    target: 'auto-pass',
  },
  {
    id: 'q2',
    code: 'Q2',
    title: 'Rotate a photo',
    kind: 'New',
    detail: 'Every photo has its own small rotate button on hover. Once any photo has been rotated, Regenerate point cloud shows at the top. The rest of the flow is the same.',
    target: 'rotate-photo',
  },
  ...TASK_PAGE_DESIGN,
]

export const FINAL_QA_CHANGES: Change[] = [
  {
    id: 'c1',
    code: 'C1',
    title: 'View ESX and customer notes',
    kind: 'New',
    detail: "View ESX sits top right on the title line. Under the header, on every tab, a slim strip shows the end user's note on one line; Show more opens the rest. Specialists don't need to open the Modelers tab.",
    target: 'customer-notes',
    call: true,
  },
  {
    id: 'd9',
    code: 'D9',
    title: 'Download buttons hidden',
    kind: 'Changed',
    detail: 'The Modelers tab no longer shows Download Instructions or Download Modeling Files. View FML, View ESX and Request Remodeling stay.',
    target: 'modelers-tab',
    opens: 'click',
  },
  {
    id: 'f4',
    code: 'F4',
    title: 'Remodel history',
    kind: 'New',
    detail: 'A room back from a remodel shows the note the claim specialist sent with the request, full width right under the header. Open the dining Final QA task to see it.',
    target: 'remodel-note',
  },
  {
    id: 'f5',
    code: 'F5',
    title: 'Ready for Review',
    kind: 'New',
    detail: 'Ready for Review sits next to Approve Task. Setting it means a reviewer signs off before the task can be approved: Approve Task reads Waiting on reviewer until then. Use Reviewer above to sign off.',
    target: 'ready-for-review',
  },
  {
    id: 'f2',
    code: 'F2',
    title: 'Rule search',
    kind: 'Changed',
    detail: 'Rule search already added by Adam.',
    target: 'add-rules',
    opens: 'click',
    tags: ['Already in the portal'],
  },
  ...TASK_PAGE_DESIGN,
  FQA_BUTTONS,
  D(
    'UX9',
    'fqa-header',
    'Quieter header',
    'Under the title, one line: room type, the claim as a link that opens in a new tab (it replaces View claim in new tab), carrier, SLA, then the stage progress pill (the same one as on Modeling). Tabs are underlined like Labels / Review, and Line Items shows its count. Filters are a small segmented tab set, and an empty section is one short line.',
    'room-details',
  ),
]

export const MODELING_CHANGES: Change[] = [
  {
    id: 'm3',
    code: 'M3',
    title: 'Room ID and Claim ID',
    kind: 'New',
    detail: 'Room ID and Claim ID sit right under Task ID in Task Information, each with a copy button.',
    target: 'room-claim-ids',
  },
  {
    id: 'm2',
    code: 'M2',
    title: 'Claim with Image QA',
    kind: 'New',
    detail: "Claiming a Modelling task also claims the Image QA task for the same room, so the room stays with one modeler. Claim the bedroom, dining or living Modelling task in the list and its Image QA row shows you under Claimed by. On hold while Ryan rewrites this requirement.",
    target: 'claim-modeling',
    tags: ['Paused'],
  },
  ...TASK_PAGE_DESIGN,
]

export const RULE_SETS_CHANGES: Change[] = [
  {
    id: 'r1',
    code: 'R1',
    title: 'Apply to carriers',
    kind: 'New',
    detail: 'Saving a rule asks where it applies: This carrier, All carriers, or Choose carriers. One change can reach every carrier rule set in one step. Open a ruleset, then a rule, to see it.',
    target: 'apply-to',
  },
]
