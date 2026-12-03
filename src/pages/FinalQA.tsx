import { useMemo, useState, type ReactNode } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  Bell,
  Box,
  Check,
  CircleCheck,
  ExternalLink,
  Eye,
  FileBox,
  FileCog,
  FileImage,
  FileInput,
  FileScan,
  Filter as FilterIcon,
  GripVertical,
  Hourglass,
  Info,
  ListChecks,
  MessageSquare,
  Plus,
  Save,
  Ellipsis,
  RefreshCw,
  Search,
  Shapes,
  Trash2,
  TriangleAlert,
  UserCheck,
  type LucideIcon,
} from "lucide-react";
import { AppShell } from "@/components/portal/AppShell";
import { SlaPill } from "@/components/portal/chips";
import { EmptyState } from "@/components/portal/EmptyState";
import { ChoiceSelect } from "@/components/portal/ChoiceSelect";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ClaimControl,
  PHOTO_TONES,
  RemodelNote,
  RoomPhoto,
} from "@/components/portal/taskBits";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { FINAL_QA_CHANGES } from "@/data/changes";
import { personActor } from "@/data/notifications";
import { currentUserId, personById } from "@/data/people";
import { RULES, type Rule } from "@/data/rules";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";

type Tab =
  | "line-items"
  | "damage-labels"
  | "images"
  | "modelers"
  | "point-cloud"
  | "ifc";
const TABS: { key: Tab; label: string; icon: LucideIcon }[] = [
  { key: "line-items", label: "Line Items", icon: FileInput },
  { key: "damage-labels", label: "Damage Labels", icon: Shapes },
  { key: "images", label: "Images", icon: FileImage },
  { key: "modelers", label: "Modelers", icon: FileCog },
  { key: "point-cloud", label: "Point Cloud", icon: FileScan },
  { key: "ifc", label: "IFC Viewer", icon: Box },
];

type Source = "notifier" | "rule" | "manual";
type Filter = "all" | "notifier" | "rule";
const FILTERS: { key: Filter; label: string; icon: LucideIcon }[] = [
  { key: "all", label: "Filter: All Items", icon: FilterIcon },
  { key: "notifier", label: "Application Notifiers", icon: Bell },
  { key: "rule", label: "Rules", icon: ListChecks },
];

// Xactimate-style codes, as on today's screen
const CATEGORIES = ["CON", "DRY", "FCC", "FNC", "PNT", "WTR", "CLN", "DMO"];
const SELECTORS = ["ROOM<", "B3", "B1SP", "DRYW", "FCCS", "EQA", "S1/2"];
const ACTIONS = ["+", "-", "&", "R", "D"];

type LineItem = {
  id: string;
  /** where the item came from: an application notifier, a rule, or added by hand */
  source: Source;
  category: string;
  selector: string;
  action: string;
  calculation: string;
  /** the rule that added it; read-only */
  rule: string;
  description: string;
  checked: boolean;
};

const item = (
  id: string,
  source: Source,
  category: string,
  selector: string,
  action: string,
  calculation: string,
  rule: string,
  description: string,
): LineItem => ({
  id,
  source,
  category,
  selector,
  action,
  calculation,
  rule,
  description,
  checked: false,
});
const blank = (): LineItem =>
  item(`li-${Date.now()}`, "manual", "", "", "", "", "", "");

const START_RESTORATION = (): LineItem[] => [
  item(
    "r1",
    "rule",
    "CON",
    "ROOM<",
    "+",
    "1",
    "content_manipulation_small_room",
    "room less than 100 sqft",
  ),
  item(
    "r2",
    "rule",
    "FNC",
    "B3",
    "+",
    "PF",
    "paint_grade_baseboard_some_removed",
    'Replace 3 1/4" paint grade baseboard..',
  ),
  item(
    "r3",
    "rule",
    "PNT",
    "B1SP",
    "+",
    "PF",
    "paint_baseboard_one_coat",
    "Seal & paint baseboard - one coat",
  ),
  item(
    "r4",
    "notifier",
    "WTR",
    "DRYW",
    "+",
    "SF*0.1",
    "water_notifier_flood_cut",
    "Tear out wet drywall, cleanup, bag - flood cut",
  ),
  item(
    "r5",
    "manual",
    "DRY",
    "S1/2",
    "+",
    "SF*0.1",
    "",
    "Drywall patch under the window",
  ),
  item(
    "r6",
    "manual",
    "CLN",
    "FCCS",
    "+",
    "F",
    "",
    "Clean floor after repairs",
  ),
];

// What the end user wrote when they filed the claim. Mock text.
const CUSTOMER_NOTE =
  "Water came through the ceiling from the upstairs bathroom on Nov 18. The carpet by the window is still wet and the baseboards are swelling. Please also check the closet door, it doesn't close anymore.";

const REVIEWER_ID = "jaguda";

/**
 * Final QA, matched to the screenshot of today's Final QA. On top of it: View ESX and the customer's notes
 * on Line Items (D9), no download buttons on Modelers (D9), the remodel note (F4) and Ready for Review next
 * to Approve Task (F5). Unclaim sits where it does on every task page.
 */
export default function FinalQA() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const { tasks, updateTask, showToast, addNotification, now } = useStore();
  const task = tasks.find((t) => t.id === id);
  const [tab, setTab] = useState<Tab>("line-items");
  const [filter, setFilter] = useState<Filter>("all");
  const [mitigation, setMitigation] = useState<LineItem[]>([]);
  const [restoration, setRestoration] = useState<LineItem[]>(START_RESTORATION);
  const [dirty, setDirty] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [remodelOpen, setRemodelOpen] = useState(false);

  if (!task)
    return (
      <AppShell crumbs={[{ label: "Tasks", to: "/" }]}>
        <div className="p-8 text-[13px] text-[#737373]">
          This task doesn't exist in the mock data.
        </div>
      </AppShell>
    );

  const readyForReview = task.status === "Ready for Review";
  const signedOff = readyForReview && task.reviewerSignedOff;
  const reviewer = personById(REVIEWER_ID)!;
  const all = [...mitigation, ...restoration];
  const count = (f: Filter) =>
    f === "all" ? all.length : all.filter((i) => i.source === f).length;
  const edit =
    (set: typeof setRestoration) => (fn: (xs: LineItem[]) => LineItem[]) => {
      set(fn);
      setDirty(true);
    };

  const approve = () => {
    updateTask(task.id, {
      status: "Done",
      dueAt: null,
      claimedById: task.claimedById ?? currentUserId,
    });
    showToast(`Approved ${task.roomType}`);
    navigate("/");
  };
  const setReady = (on: boolean) => {
    updateTask(task.id, {
      status: on ? "Ready for Review" : "In Progress",
      reviewerSignedOff: false,
    });
    showToast(
      on
        ? "Set to Ready for Review. A reviewer signs off before it can be approved."
        : "Back to In Progress",
    );
    // The notification the reviewer gets.
    if (on) {
      const me = personById(currentUserId)!;
      addNotification({
        actor: personActor(me.name),
        text: `${me.name} assigned you a task`,
        taskId: task.id,
        context: `Final QA · ${task.roomType} · Ready for Review`,
      });
    }
  };
  const soon = (label: string) =>
    showToast(`${label} isn't part of this prototype`);

  return (
    <AppShell
      changes={FINAL_QA_CHANGES}
      annotations={<ReviewerSignOff taskId={task.id} />}
      crumbs={[
        { label: "Tasks", to: "/" },
        { label: task.roomId, to: "/" },
        { label: "Final-qa" },
      ]}
    >
      <div className="flex min-h-full flex-col">
        <div className="flex flex-1 flex-col gap-5 px-[17px] pt-5 pb-6">
          {/* Header: title and View ESX on one line; room details and stage progress under the title */}
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-4">
              <h1 className="min-w-0 flex-1 text-[20px] leading-tight font-semibold">
                Review and finalize Final QA
              </h1>
              <span data-change="view-esx">
                <OutlineButton onClick={() => soon("View ESX")}>
                  <FileBox className="size-3.5" /> View ESX
                </OutlineButton>
              </span>
            </div>
            <div
              data-change="room-details"
              className="flex w-fit max-w-full flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-[#525252]"
            >
              <span className="capitalize">{task.roomType}</span>
              <Dot />
              {/* Opens the claim in a new tab, like the old View claim in new tab button */}
              <a
                href={`${window.location.pathname}#/claims/${task.claimId}`}
                target="_blank"
                rel="noreferrer"
                title={`Claim ${task.claimId}`}
                className="inline-flex items-center gap-1 text-[#262626] underline decoration-[#a3a3a3] underline-offset-2 hover:decoration-[#262626]"
              >
                Claim {task.claimId.slice(0, 8)}
                <ExternalLink className="size-3" />
              </a>
              <Dot />
              <span>{task.org}</span>
              <Dot />
              <SlaPill mins={task.dueAt == null ? null : Math.round((task.dueAt - now) / 60000)} />
              <span aria-hidden className="mx-1 h-3.5 w-px bg-[#e5e5e5]" />
              <StageProgress />
            </div>
          </div>

          {/* F4: the room came back from a remodel. Full width, right under the header. */}
          {task.remodelNote && <RemodelNote note={task.remodelNote} />}

          {/* The end user's note (D9): one line, Show more opens the rest */}
          <CustomerNote text={CUSTOMER_NOTE} />

          {/* Tabs: underlined, like Labels / Review on Damage Labeling */}
          <div className="flex gap-5 overflow-x-auto border-b border-[#e5e5e5]">
            {TABS.map((t) => (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                aria-pressed={tab === t.key}
                data-change={t.key === "modelers" ? "modelers-tab" : undefined}
                className={cn(
                  "-mb-px flex shrink-0 items-center gap-1.5 border-b-2 pb-2 text-[13px] whitespace-nowrap",
                  tab === t.key
                    ? "border-[#0a0a0a] font-semibold text-[#0a0a0a]"
                    : "border-transparent text-[#737373] hover:text-[#0a0a0a]",
                )}
              >
                <t.icon className="size-3.5" /> {t.label}
                {t.key === "line-items" && (
                  <span className="font-normal text-[#737373] tabular-nums">{all.length}</span>
                )}
              </button>
            ))}
          </div>

          {tab === "line-items" && (
            <div className="flex flex-col gap-5">
              {/* Filter chips on the left, Add Rules on the right, right above the sections */}
              <div className="flex flex-wrap items-center gap-2">
                {/* Filters as a small segmented tab set: one grey track, the selected one is a white tab */}
                <div role="tablist" aria-label="Filter line items" className="flex rounded-[8px] bg-[#f5f5f5] p-[3px]">
                  {FILTERS.map((f) => (
                    <button
                      key={f.key}
                      role="tab"
                      onClick={() => setFilter(f.key)}
                      aria-selected={filter === f.key}
                      aria-pressed={filter === f.key}
                      className={cn(
                        "flex h-[28px] items-center gap-1.5 rounded-[6px] px-2.5 text-[12px] font-medium whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-[#a3a3a3]",
                        filter === f.key
                          ? "bg-white text-[#0a0a0a] shadow-[0px_1px_2px_rgba(0,0,0,0.08)]"
                          : "text-[#525252] hover:text-[#0a0a0a]",
                      )}
                    >
                      <f.icon className="size-3.5" /> {f.label}
                      <span className="text-[11.5px] font-normal text-[#737373] tabular-nums">
                        {count(f.key)}
                      </span>
                    </button>
                  ))}
                </div>
                <div className="flex-1" />
                <OutlineButton
                  onClick={() => setAddOpen(true)}
                  dataChange="add-rules"
                >
                  <Plus className="size-3.5" /> Add Rules
                </OutlineButton>
              </div>

              <ItemSection
                title="Mitigation Line Items"
                addLabel="Add Mitigation Item"
                items={mitigation}
                setItems={edit(setMitigation)}
                filter={filter}
                empty="No mitigation line items yet"
              />
              <ItemSection
                title="Restoration Line Items"
                addLabel="Add Restoration Item"
                items={restoration}
                setItems={edit(setRestoration)}
                filter={filter}
              />
            </div>
          )}

          {tab === "damage-labels" && (
            <div className="flex flex-wrap gap-4">
              {[
                "wall-water-damage-1",
                "ceiling-stain-2",
                "floor-water-damage-3",
                "baseboard-swelling-4",
              ].map((l, i) => (
                <div key={l} className="flex flex-col gap-1.5">
                  <RoomPhoto
                    tone={PHOTO_TONES[i]}
                    damage
                    className="h-[150px] w-[200px]"
                  />
                  <span className="self-start rounded-[3px] bg-[#f6c9c3] px-[7px] py-[2px] text-[11px] font-medium text-[#4a1d1a]">
                    {l}
                  </span>
                </div>
              ))}
            </div>
          )}

          {tab === "images" && (
            <div className="flex flex-col gap-2">
              <div className="text-[13.5px] font-semibold">Damage Images</div>
              <div className="flex flex-wrap gap-3">
                {PHOTO_TONES.slice(0, 6).map((tone, i) => (
                  <RoomPhoto
                    key={i}
                    tone={tone}
                    damage
                    className="h-[130px] w-[180px]"
                  />
                ))}
              </div>
            </div>
          )}

          {tab === "modelers" && (
            <div className="flex max-w-[720px] flex-col gap-3 rounded-[10px] border border-[#e5e5e5] p-4">
              <div>
                <div className="text-[14px] font-semibold">Modeling files</div>
                <div className="text-[12.5px] text-[#737373]">
                  Check the model and the ESX, or send the room back for a
                  remodel.
                </div>
              </div>
              {/* D9: no Download Instructions or Download Modeling Files here */}
              <div
                className="flex flex-wrap gap-2"
                data-testid="modeler-buttons"
              >
                <OutlineButton onClick={() => soon("View FML")}>
                  <Eye className="size-3.5" /> View FML
                </OutlineButton>
                <OutlineButton onClick={() => soon("View ESX")}>
                  <FileBox className="size-3.5" /> View ESX
                </OutlineButton>
                <DarkButton onClick={() => setRemodelOpen(true)}>
                  <RefreshCw className="size-3.5" /> Request Remodeling
                </DarkButton>
              </div>
            </div>
          )}

          {tab === "point-cloud" && (
            <div className="flex h-[420px] items-center justify-center rounded-[10px] bg-black">
              <svg viewBox="0 0 300 200" className="h-[60%]">
                <polygon points="80,60 170,45 170,150 80,160" fill="#e9e2d3" />
                <polygon
                  points="170,45 225,62 225,140 170,150"
                  fill="#cfc6b4"
                />
                <polygon
                  points="80,160 170,150 225,140 140,172"
                  fill="#bdb5a5"
                />
                <rect x="182" y="72" width="18" height="60" fill="#f4f1ea" />
                <rect x="100" y="72" width="34" height="26" fill="#dde7ef" />
              </svg>
            </div>
          )}

          {tab === "ifc" && (
            <div className="flex h-[420px] items-center justify-center rounded-[10px] border border-[#e5e5e5] bg-[#fafafa]">
              <svg
                viewBox="0 0 300 200"
                className="h-[60%]"
                fill="none"
                stroke="#525252"
                strokeWidth="1.2"
              >
                <polygon points="80,60 170,45 225,62 135,78" fill="#f0f0f0" />
                <polygon points="80,60 135,78 135,168 80,150" fill="#e5e5e5" />
                <polygon
                  points="135,78 225,62 225,152 135,168"
                  fill="#ebebeb"
                />
                <polygon points="160,110 182,106 182,150 160,154" fill="#fff" />
                <polygon points="96,90 120,98 120,118 96,110" fill="#dbeafe" />
              </svg>
            </div>
          )}
        </div>

        {/* Bottom bar. Left: leave or redo the room. Right, in order of use: Claim, Save, Ready for Review, Approve Task. */}
        <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-2 border-t border-[#e5e5e5] bg-white px-[17px] py-3">
          <OutlineButton onClick={() => navigate("/")}>
            Tasks Queue
          </OutlineButton>
          {/* Rare room-level actions stay one click away instead of filling the bar */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                aria-label="More actions"
                className="flex h-[32px] items-center gap-1.5 rounded-[7px] border border-[#e5e5e5] bg-white px-2.5 text-[12.5px] font-medium hover:bg-[#fafafa]"
              >
                <Ellipsis className="size-4" /> More
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="start" className="w-[230px]">
              <DropdownMenuItem
                className="text-[13px]"
                onSelect={() => soon("Regenerate QA Materials")}
              >
                <RefreshCw className="size-3.5" /> Regenerate QA Materials
              </DropdownMenuItem>
              <DropdownMenuItem
                className="text-[13px] text-[#b91c1c] focus:text-[#b91c1c]"
                onSelect={() => soon("Abort Duplicate Room")}
              >
                <TriangleAlert className="size-3.5 text-[#b91c1c]" /> Abort
                Duplicate Room
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <div className="flex-1" />
          <div className="flex items-center gap-2" data-change="task-actions">
            <ClaimControl task={task} onUnclaimed={() => navigate("/")} />
            {/* Save is greyed out until something changes */}
            <GreyButton
              active={dirty}
              onClick={() => {
                if (!dirty) return;
                setDirty(false);
                showToast("Saved");
              }}
            >
              <Save className="size-3.5" /> Save
            </GreyButton>
            {/* F5: Ready for Review sits next to Approve Task */}
            <div
              className="flex items-center gap-2"
              data-change="ready-for-review"
            >
              {readyForReview ? (
                <>
                  {signedOff ? (
                    <span className="flex items-center gap-1.5 text-[12.5px] text-[#15803d]">
                      <Check className="size-3.5" /> Signed off by{" "}
                      {reviewer.short}
                    </span>
                  ) : (
                    <button
                      onClick={() => setReady(false)}
                      className="h-[32px] rounded-[7px] px-2 text-[12.5px] text-[#525252] hover:text-[#0a0a0a] hover:underline"
                    >
                      Cancel review
                    </button>
                  )}
                  {signedOff ? (
                    <DarkButton onClick={approve}>
                      <CircleCheck className="size-3.5" /> Approve Task
                    </DarkButton>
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
                  <DarkButton onClick={approve}>
                    <CircleCheck className="size-3.5" /> Approve Task
                  </DarkButton>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      <AddRules
        open={addOpen}
        onOpenChange={setAddOpen}
        existing={restoration.map((i) => i.rule)}
        onAdd={(rules) => {
          edit(setRestoration)((xs) => [
            ...xs,
            ...rules.map((r, i) =>
              item(
                `li-${Date.now()}-${i}`,
                "rule",
                "",
                "",
                "+",
                "",
                ruleKey(r),
                r.name,
              ),
            ),
          ]);
          showToast(`Added ${rules.length} rule${rules.length > 1 ? "s" : ""}`);
        }}
      />
      <RequestRemodel
        open={remodelOpen}
        onOpenChange={setRemodelOpen}
        onSend={() => {
          showToast(
            "Remodel requested. The room goes back to modeling with your note.",
          );
          navigate("/");
        }}
      />
    </AppShell>
  );
}

const ruleKey = (r: Rule) =>
  r.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");

function ItemSection({
  title,
  addLabel,
  items,
  setItems,
  filter,
  empty,
}: {
  title: string;
  addLabel: string;
  items: LineItem[];
  setItems: (fn: (xs: LineItem[]) => LineItem[]) => void;
  filter: Filter;
  empty?: string;
}) {
  const shown = items.filter((i) => filter === "all" || i.source === filter);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    setItems((xs) =>
      arrayMove(
        xs,
        xs.findIndex((x) => x.id === e.active.id),
        xs.findIndex((x) => x.id === e.over!.id),
      ),
    );
  };
  const patch = (id: string, p: Partial<LineItem>) =>
    setItems((xs) => xs.map((x) => (x.id === id ? { ...x, ...p } : x)));
  return (
    <section className="flex flex-col gap-3">
      <div className="flex min-h-[40px] items-center gap-1.5 border-b border-[#e5e5e5] pb-2">
        <h2 className="text-[16px] font-semibold">{title}</h2>
        <span className="text-[12px] text-[#737373] tabular-nums">
          ({items.length})
        </span>
        <div className="flex-1" />
        {/* Quiet text button: Add Rules is the only outlined button in this area */}
        <button
          onClick={() => setItems((xs) => [...xs, blank()])}
          className="flex h-[28px] items-center gap-1 rounded-[6px] px-2 text-[12.5px] font-medium text-[#525252] hover:bg-[#f5f5f5] hover:text-[#0a0a0a]"
        >
          <Plus className="size-3.5" /> {addLabel}
        </button>
      </div>
      {items.length === 0 && empty ? (
        <div className="rounded-[8px] border border-dashed border-[#e5e5e5] py-3 text-center text-[12.5px] text-[#737373]">
          {empty}
        </div>
      ) : shown.length === 0 ? (
        <div className="rounded-[8px] border border-dashed border-[#e5e5e5] py-3 text-center text-[12.5px] text-[#737373]">
          No items match this filter
        </div>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={onDragEnd}
        >
          <SortableContext
            items={shown.map((i) => i.id)}
            strategy={verticalListSortingStrategy}
          >
            <div className="flex flex-col gap-3">
              {shown.map((it) => (
                <ItemCard
                  key={it.id}
                  item={it}
                  onChange={(p) => patch(it.id, p)}
                  onDelete={() =>
                    setItems((xs) => xs.filter((x) => x.id !== it.id))
                  }
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}
    </section>
  );
}

/** One line item, as on today's screen: checkbox and drag handle, Category/Selector/Action/Calculation, then Rules and Description, comment and delete on the right. */
function ItemCard({
  item: it,
  onChange,
  onDelete,
}: {
  item: LineItem;
  onChange: (p: Partial<LineItem>) => void;
  onDelete: () => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: it.id });
  const [commenting, setCommenting] = useState(false);
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "flex gap-3 rounded-[8px] border border-l-[3px] border-[#bfdbfe] border-l-[#3b82f6] bg-white py-3 pr-3 pl-3",
        isDragging && "relative z-10 shadow-md",
      )}
    >
      <div className="flex shrink-0 items-start gap-2 pt-[20px]">
        <button
          role="checkbox"
          aria-checked={it.checked}
          aria-label="Select line item"
          onClick={() => onChange({ checked: !it.checked })}
          className={cn(
            "flex size-4 items-center justify-center rounded-[4px] border",
            it.checked
              ? "border-[#171717] bg-[#171717] text-white"
              : "border-[#737373] bg-white",
          )}
        >
          {it.checked && <Check className="size-3" strokeWidth={3} />}
        </button>
        <button
          {...attributes}
          {...listeners}
          aria-label="Drag to reorder"
          className="cursor-grab rounded text-[#a3a3a3] hover:text-[#525252] active:cursor-grabbing"
        >
          <GripVertical className="size-4" />
        </button>
      </div>
      <div className="grid min-w-0 flex-1 grid-cols-4 gap-x-3 gap-y-2.5">
        <Field label="Category" required>
          <ChoiceSelect
            value={it.category}
            options={CATEGORIES}
            onChange={(v) => onChange({ category: v })}
          />
        </Field>
        <Field label="Selector" required>
          <ChoiceSelect
            value={it.selector}
            options={SELECTORS}
            onChange={(v) => onChange({ selector: v })}
          />
        </Field>
        <Field label="Action" required>
          <ChoiceSelect
            value={it.action}
            options={ACTIONS}
            onChange={(v) => onChange({ action: v })}
          />
        </Field>
        <Field label="Calculation" required>
          <input
            value={it.calculation}
            onChange={(e) => onChange({ calculation: e.target.value })}
            className="h-[32px] w-full rounded-[6px] border border-[#e5e5e5] bg-white px-2.5 text-[12.5px] outline-none placeholder:text-[#a3a3a3] focus:border-[#a3a3a3]"
          />
        </Field>
        <Field label="Rules" span>
          {/* Set by the rule that added the item, so it's read-only */}
          <div className="flex h-[32px] items-center gap-2 rounded-[6px] border border-[#e5e5e5] bg-[#fafafa] px-2.5 text-[12.5px]">
            <span
              className={cn("flex-1 truncate", !it.rule && "text-[#a3a3a3]")}
            >
              {it.rule || (it.source === "manual" ? "Added by hand" : "")}
            </span>
            <Tooltip>
              <TooltipTrigger asChild>
                <Info
                  tabIndex={0}
                  className="size-3.5 shrink-0 text-[#737373]"
                />
              </TooltipTrigger>
              <TooltipContent>
                {it.source === "notifier"
                  ? "Added by an application notifier"
                  : it.source === "rule"
                    ? "Added by this rule"
                    : "Added by hand, no rule"}
              </TooltipContent>
            </Tooltip>
          </div>
        </Field>
        <Field label="Description" span>
          <input
            value={it.description}
            onChange={(e) => onChange({ description: e.target.value })}
            className="h-[32px] w-full rounded-[6px] border border-[#e5e5e5] bg-[#fafafa] px-2.5 text-[12.5px] outline-none placeholder:text-[#a3a3a3] focus:border-[#a3a3a3] focus:bg-white"
          />
        </Field>
        {commenting && (
          <div className="col-span-full">
            <input
              autoFocus
              placeholder="Add a comment for this line item"
              onKeyDown={(e) => e.key === "Escape" && setCommenting(false)}
              className="h-[32px] w-full rounded-[6px] border border-[#e5e5e5] bg-white px-2.5 text-[12.5px] outline-none placeholder:text-[#a3a3a3] focus:border-[#a3a3a3]"
            />
          </div>
        )}
      </div>
      <div className="flex shrink-0 flex-col items-center gap-1 pt-[14px]">
        <button
          onClick={() => setCommenting((c) => !c)}
          aria-label="Comment"
          className="rounded p-1.5 text-[#404040] hover:bg-black/5 hover:text-[#0a0a0a]"
        >
          <MessageSquare className="size-4" />
        </button>
        <button
          onClick={onDelete}
          aria-label="Delete line item"
          className="rounded p-1.5 text-[#404040] hover:bg-black/5 hover:text-[#dc2626]"
        >
          <Trash2 className="size-4" />
        </button>
      </div>
    </div>
  );
}

function Field({
  label,
  required,
  span,
  children,
}: {
  label: string;
  required?: boolean;
  span?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", span && "col-span-2")}>
      <span className="text-[11.5px] text-[#404040]">
        {label}
        {required && " *"}
      </span>
      {children}
    </div>
  );
}

/** The room's progress through the pipeline: Image, Damage and Model done, QA current. Can be hidden. */
/** Where the room is in the pipeline: done steps grey with a small check, the current step dark. */
function StageProgress() {
  const steps = ["Image", "Damage", "Model", "QA"];
  return (
    <span aria-label="Stage progress" className="flex shrink-0 items-center gap-2.5 text-[12px]">
      {steps.map((s, i) => {
        const current = i === steps.length - 1;
        return (
          <span
            key={s}
            className={cn(
              "flex items-center gap-1",
              current ? "font-medium text-[#0a0a0a]" : "text-[#737373]",
            )}
          >
            {current ? (
              <span className="size-1.5 rounded-full bg-[#0a0a0a]" />
            ) : (
              <Check className="size-3" strokeWidth={2.5} />
            )}
            {s}
          </span>
        );
      })}
    </span>
  );
}

/** Slim grey strip: the customer's note cut to one line, Show more opens the whole note. */
function CustomerNote({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div
      data-change="customer-notes"
      className="flex items-start gap-2 rounded-[8px] bg-[#f5f5f5] px-3 py-2 text-[12.5px]"
    >
      <MessageSquare className="mt-[2px] size-3.5 shrink-0 text-[#737373]" />
      <p className={cn("min-w-0 flex-1 leading-[1.5]", !open && "truncate")}>
        <span className="font-medium text-[#0a0a0a]">Customer note:</span>{" "}
        <span className="text-[#525252]">{text}</span>
      </p>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="shrink-0 leading-[1.5] font-medium text-[#262626] underline decoration-[#a3a3a3] underline-offset-2 hover:decoration-[#262626]"
      >
        {open ? "Show less" : "Show more"}
      </button>
    </div>
  );
}

const Dot = () => <span className="text-[#d4d4d4]">·</span>;

function OutlineButton({
  children,
  onClick,
  dataChange,
  muted,
}: {
  children: ReactNode;
  onClick: () => void;
  dataChange?: string;
  muted?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      data-change={dataChange}
      className={cn(
        "flex h-[32px] shrink-0 items-center gap-1.5 rounded-[7px] border border-[#e5e5e5] bg-white px-3 text-[12.5px] font-medium whitespace-nowrap hover:bg-[#fafafa]",
        muted && "text-[#a3a3a3] hover:text-[#525252]",
      )}
    >
      {children}
    </button>
  );
}

function DarkButton({
  children,
  onClick,
  dataChange,
}: {
  children: ReactNode;
  onClick: () => void;
  dataChange?: string;
}) {
  return (
    <button
      onClick={onClick}
      data-change={dataChange}
      className="flex h-[32px] shrink-0 items-center gap-1.5 rounded-[7px] bg-[#171717] px-3 text-[12.5px] font-medium whitespace-nowrap text-white hover:bg-[#262626]"
    >
      {children}
    </button>
  );
}

/** Save: outlined like the other secondary buttons, greyed out until something changes. */
function GreyButton({
  children,
  onClick,
  active,
  dataChange,
}: {
  children: ReactNode;
  onClick: () => void;
  active?: boolean;
  dataChange?: string;
}) {
  return (
    <button
      onClick={onClick}
      data-change={dataChange}
      aria-disabled={active === false || undefined}
      className={cn(
        "flex h-[32px] shrink-0 items-center gap-1.5 rounded-[7px] border border-[#e5e5e5] bg-white px-3 text-[12.5px] font-medium whitespace-nowrap",
        active
          ? "text-[#0a0a0a] hover:bg-[#fafafa]"
          : "cursor-default text-[#a3a3a3]",
      )}
    >
      {children}
    </button>
  );
}

/** Add Rules: search and pick. The list is as it is in the portal today (Adam's search, no sorting). */
function AddRules({
  open,
  onOpenChange,
  existing,
  onAdd,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  existing: string[];
  onAdd: (rules: Rule[]) => void;
}) {
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const list = useMemo(() => {
    const query = q.trim().toLowerCase();
    return RULES.filter(
      (r) => !query || `${r.name} ${r.category}`.toLowerCase().includes(query),
    );
  }, [q]);
  const close = (o: boolean) => {
    onOpenChange(o);
    if (!o) {
      setQ("");
      setPicked([]);
    }
  };
  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="flex max-h-[80vh] w-[520px] max-w-[calc(100vw-32px)] flex-col gap-0 p-0">
        <div className="px-[22px] pt-5 pb-3">
          <DialogTitle className="text-[15px] font-semibold">
            Add Rules
          </DialogTitle>
          <DialogDescription className="text-[12.5px] text-[#737373]">
            Pick the rules to add. Each one adds a restoration line item.
          </DialogDescription>
        </div>
        <div className="px-[22px] pb-3">
          <label className="flex h-[34px] items-center gap-2 rounded-[8px] border border-[#e5e5e5] px-3 focus-within:border-[#a3a3a3]">
            <Search className="size-3.5 text-[#a3a3a3]" />
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search rules"
              className="w-full bg-transparent text-[13px] outline-none placeholder:text-[#a3a3a3]"
            />
          </label>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto border-t border-[#f0f0f0] px-[14px] py-2">
          {list.map((r) => {
            const added = existing.includes(ruleKey(r));
            const on = picked.includes(r.id);
            return (
              <button
                key={r.id}
                disabled={added}
                onClick={() =>
                  setPicked((p) =>
                    on ? p.filter((x) => x !== r.id) : [...p, r.id],
                  )
                }
                className="flex w-full items-center gap-[10px] rounded-md px-2 py-[7px] text-left text-[13px] hover:bg-[#f5f5f5] disabled:pointer-events-none disabled:opacity-50"
              >
                <span
                  className={cn(
                    "flex size-4 shrink-0 items-center justify-center rounded-[4px] border",
                    on || added
                      ? "border-[#171717] bg-[#171717] text-white"
                      : "border-[#d4d4d4]",
                  )}
                >
                  {(on || added) && (
                    <Check className="size-3" strokeWidth={3} />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{r.name}</span>
                  <span className="block text-[11.5px] text-[#737373]">
                    {r.category}
                    {added ? " · Already added" : ""}
                  </span>
                </span>
              </button>
            );
          })}
          {list.length === 0 && (
            <EmptyState title="No rules match" line="Try another word." />
          )}
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-[#e5e5e5] px-[22px] py-3">
          <button
            onClick={() => close(false)}
            className="h-[32px] rounded-[7px] border border-[#e5e5e5] px-3 text-[12.5px] font-medium hover:bg-[#fafafa]"
          >
            Cancel
          </button>
          <button
            disabled={!picked.length}
            onClick={() => {
              onAdd(RULES.filter((r) => picked.includes(r.id)));
              close(false);
            }}
            className="h-[32px] rounded-[7px] bg-[#171717] px-3 text-[12.5px] font-medium text-white hover:bg-[#262626] disabled:pointer-events-none disabled:bg-[#e5e5e5] disabled:text-[#a3a3a3]"
          >
            Add {picked.length || ""}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function RequestRemodel({
  open,
  onOpenChange,
  onSend,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onSend: () => void;
}) {
  const [note, setNote] = useState("");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[460px] max-w-[calc(100vw-32px)] gap-3 p-[22px]">
        <DialogTitle className="text-[15px] font-semibold">
          Request remodeling
        </DialogTitle>
        <DialogDescription className="text-[12.5px] text-[#737373]">
          Say what's wrong with the model. Your note shows to the modeler, and
          to whoever picks up Final QA when the room comes back.
        </DialogDescription>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="e.g. The door on the north wall is missing"
          className="h-[100px] resize-none rounded-[8px] border border-[#e5e5e5] p-3 text-[13px] outline-none placeholder:text-[#a3a3a3] focus:border-[#a3a3a3]"
        />
        <div className="flex justify-end gap-2">
          <button
            onClick={() => onOpenChange(false)}
            className="h-[32px] rounded-[7px] border border-[#e5e5e5] px-3 text-[12.5px] font-medium hover:bg-[#fafafa]"
          >
            Cancel
          </button>
          <button
            disabled={!note.trim()}
            onClick={() => {
              onOpenChange(false);
              onSend();
            }}
            className="h-[32px] rounded-[7px] bg-[#171717] px-3 text-[12.5px] font-medium text-white hover:bg-[#262626] disabled:pointer-events-none disabled:bg-[#e5e5e5] disabled:text-[#a3a3a3]"
          >
            Send for remodel
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Prototype control in the What's changed panel: a reviewer signs off a Ready for Review task (F5). */
function ReviewerSignOff({ taskId }: { taskId: string }) {
  const { tasks, updateTask, showToast } = useStore();
  const task = tasks.find((t) => t.id === taskId);
  if (!task) return null;
  const waiting = task.status === "Ready for Review" && !task.reviewerSignedOff;
  return (
    <div className="flex flex-col gap-2 border-b border-[#e5e5e5] px-4 py-3">
      <div className="text-[12px] font-medium text-[#737373]">Reviewer</div>
      <button
        disabled={!waiting}
        onClick={() => {
          updateTask(taskId, { reviewerSignedOff: true });
          showToast(`${personById(REVIEWER_ID)!.short} signed off`);
        }}
        className="h-[30px] rounded-[7px] border border-[#e5e5e5] bg-white px-2 text-[12px] font-medium hover:bg-[#f5f5f5] disabled:pointer-events-none disabled:text-[#a3a3a3]"
      >
        {task.status !== "Ready for Review"
          ? "Set Ready for Review first"
          : task.reviewerSignedOff
            ? "Signed off"
            : `Sign off as ${personById(REVIEWER_ID)!.short}`}
      </button>
    </div>
  );
}
