"use client";

import {
  ArrowRightIcon,
  CalendarIcon,
  EllipsisIcon,
  InfoIcon,
  LinkIcon,
  ListChecksIcon,
  MapPinIcon,
  TextIcon,
  UsersIcon,
  type LucideIcon,
  ExternalLinkIcon,
  FolderOpenIcon,
  LockIcon,
  MessageSquareWarningIcon,
  PencilIcon,
  Trash2Icon,
  Undo2Icon,
  XCircleIcon,
} from "lucide-react";
import { useOptimistic, useRef, useState } from "react";
import { scrollBehavior } from "@/components/app/use-flip";
import { LiveChip, OverdueFlag, SourceChip, StatusBadge } from "@/components/app/labels";
import { WaitingOn } from "@/components/app/waiting-on";
import { formatEventDate, staffName } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { CommandPayload } from "@/lib/commands";
import {
  COVERAGE_LABELS,
  hasRegular,
  LIVE_SLOTS,
  MUNICIPALITY_LABELS,
  SLOT_LABELS,
  canFillSlot,
  slotsFor,
  type Slot,
} from "@/lib/constants";
import { isStuck } from "@/lib/metrics";
import { formatManila, manilaStartOfDay } from "@/lib/time";
import type { ActivityRow, CaptionRevision, EventRow, Staff } from "@/lib/types";
import { cn } from "@/lib/utils";
import { waitingOn } from "@/lib/waiting";
import { availability, tickLockReason, type CommandType } from "@/lib/workflow";
import { CaptionPanel } from "./caption-panel";
import { PipelineProgress } from "./pipeline-progress";
import { CommandDialog, INPUT_COMMANDS, type InputCommand } from "./command-dialog";
import { DeleteEventDialog } from "./delete-event-dialog";
import { EditDetailsDialog } from "./edit-details-dialog";
import { useCommandRunner } from "./use-command-runner";

type Props = {
  event: EventRow;
  staff: Staff[];
  me: Staff | null;
  today: string;
  requesterHidden: boolean;
  headingLevel: "h1" | "h2";
  /** Caption versions, newest first (empty when signed out). */
  captionRevisions: CaptionRevision[];
  /** The proofreader's open "request changes" note, if any. */
  captionFeedback: ActivityRow | null;
  /** Shown after Details: beside the main column when there's room (the activity log). */
  aside?: React.ReactNode;
};

/** Forward actions, in pipeline order, with the button label to show. */
const FORWARD: { type: CommandType; label: string }[] = [
  { type: "schedule", label: "Schedule event" },
  { type: "mark_covered", label: "Mark as covered" },
  { type: "start_production", label: "Start production" },
  { type: "approve", label: "Approve caption" },
  { type: "schedule_post", label: "Schedule post" },
  { type: "mark_posted", label: "Mark as posted" },
  { type: "restore", label: "Restore event" },
];

const isInput = (t: CommandType): t is InputCommand => (INPUT_COMMANDS as readonly CommandType[]).includes(t);

const fmtDateTime = (iso: string) => formatManila(iso, "EEE, MMM d, yyyy · h:mm a");

export function EventView({
  event: initial,
  staff,
  me,
  today,
  requesterHidden,
  headingLevel,
  captionRevisions,
  captionFeedback,
  aside,
}: Props) {
  const { run: runCommand, attempt, pending, actor } = useCommandRunner(staff, me);
  const [event, setOptimistic] = useOptimistic(initial, (s: EventRow, next: Partial<EventRow>) => ({ ...s, ...next }));
  const [dialog, setDialog] = useState<InputCommand | null>(null);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  // A dialog opened from More actions outlives the menu item that opened it, so on close focus
  // goes back to the menu button instead of falling to the page body.
  const moreButton = useRef<HTMLButtonElement>(null);
  const fromMenu = useRef(false);
  const openDialog = (type: InputCommand, viaMenu = false) => {
    fromMenu.current = viaMenu;
    setDialog(type);
  };
  const focusMoreButton = (e: Event) => {
    if (!fromMenu.current) return;
    e.preventDefault();
    moreButton.current?.focus();
  };
  const avail = availability(event, actor);
  const run = (payload: CommandPayload) => runCommand(event, payload, setOptimistic);
  // For forms: no optimistic update, so the form's own contents don't change behind it while it saves.
  const save = (payload: CommandPayload) => attempt(event, payload);
  const name = (id: string | null) => staffName(staff, id);
  const nameOrSomeone = (id: string | null | undefined) => name(id ?? null) ?? "someone";
  const stuck = isStuck(event, today);
  const goTo = (id: string) => {
    const heading = document.getElementById(id);
    heading?.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
    heading?.focus({ preventScroll: true });
  };
  // What clears a blocked action, if this person can do it. Otherwise the reason says who can.
  const blockFix = (type: CommandType): { label: string; onClick: () => void } | null => {
    if (type === "schedule" && avail.edit_details.state === "available") return { label: "Edit details", onClick: () => setEditing(true) };
    if (type !== "mark_covered") return null;
    // Coverage can't be ticked until a live stream has its crew, so the team comes first.
    if (avail.set_coverage_confirmed.state === "blocked") return { label: "Go to Team", onClick: () => goTo("team-h") };
    if (avail.set_coverage_confirmed.state === "available") return { label: "Go to Checklist", onClick: () => goTo("progress-h") };
    return null;
  };
  const Heading = headingLevel;
  // Section headings sit one level under the title: h2 on the full page, h3 in the drawer.
  const sub = headingLevel === "h1" ? "h2" : "h3";
  const SubSub = headingLevel === "h1" ? "h3" : "h4";

  const trigger = (type: CommandType) => (isInput(type) ? openDialog(type) : run({ type } as CommandPayload));

  const forward = FORWARD.filter((a) => avail[a.type].state !== "hidden");
  // A live-only event has no article: no photos/caption to produce, and its post is the live video.
  const regular = hasRegular(event.coverage);
  const actionLabel = (a: (typeof FORWARD)[number]) => (a.type === "mark_posted" && !regular ? "Add the live video" : a.label);

  const team = slotsFor(event.coverage);
  const regularSlots = team.filter((s) => !(LIVE_SLOTS as readonly Slot[]).includes(s));
  const liveSlots = team.filter((s) => (LIVE_SLOTS as readonly Slot[]).includes(s));
  const canAssign = avail.assign.state === "available" && !pending;
  const teamRow = (slot: Slot) => (
    <TeamRow
      key={slot}
      slot={slot}
      currentId={event[`${slot}_id`]}
      currentName={name(event[`${slot}_id`])}
      mine={me !== null && event[`${slot}_id`] === me.id}
      staff={staff}
      canAssign={canAssign}
      onAssign={(staffId) => run({ type: "assign", slot, staffId })}
    />
  );
  const hasPost = Boolean(event.scheduled_post_at || event.posted_at || event.post_link);
  // Rarely used, so folded into one menu by the title rather than a row of buttons.
  const canDelete = actor?.roles.includes("head") ?? false;
  const moreActions = actor !== null && (avail.step_back.state === "available" || avail.cancel.state === "available" || canDelete);

  // Laid out in the order people look for things: what's next, then the
  // checklist, team, caption, links, details, and rarely used actions last.
  return (
    // Two columns where there's room (the full page on a computer); one in the drawer and on phones.
    <div className="@container">
      <div className="grid gap-4 @4xl:grid-cols-[minmax(0,1fr)_22rem] @4xl:items-start">
        <div className="grid min-w-0 gap-4">
          {/* Header */}
          <div className="mb-1 grid gap-2">
            <div className="flex min-h-8 flex-wrap items-center gap-x-2.5 gap-y-1.5">
              <span data-testid="event-status" data-status={event.status}>
                <StatusBadge status={event.status} />
              </span>
              <SourceChip source={event.source} />
              <LiveChip coverage={event.coverage} />
              {stuck && <OverdueFlag dueDate={event.due_date} />}
              {moreActions && (
                // Not modal: the menu closes as a dialog it opens takes over, and modal menus leave the page unclickable after that hand-off.
                <DropdownMenu modal={false}>
                  <DropdownMenuTrigger asChild>
                    <Button ref={moreButton} variant="ghost" size="icon" className="-my-1.5 ml-auto size-11 text-muted-foreground" aria-label="More actions">
                      <EllipsisIcon aria-hidden />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-52">
                    {avail.step_back.state === "available" && (
                      <DropdownMenuItem className="min-h-11" onSelect={() => openDialog("step_back", true)}>
                        <Undo2Icon aria-hidden /> Move back a step
                      </DropdownMenuItem>
                    )}
                    {avail.cancel.state === "available" && (
                      <DropdownMenuItem variant="destructive" className="min-h-11" onSelect={() => openDialog("cancel", true)}>
                        <XCircleIcon aria-hidden /> Cancel event
                      </DropdownMenuItem>
                    )}
                    {canDelete && (
                      <>
                        {(avail.step_back.state === "available" || avail.cancel.state === "available") && <DropdownMenuSeparator />}
                        <DropdownMenuItem variant="destructive" className="min-h-11" disabled={pending} onSelect={() => {
                            fromMenu.current = true;
                            setDeleting(true);
                          }}>
                          <Trash2Icon aria-hidden /> Delete event
                        </DropdownMenuItem>
                      </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
            <Heading className="text-2xl leading-tight font-bold tracking-tight text-balance">{event.title}</Heading>
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <CalendarIcon aria-hidden className="size-4" />
                {formatEventDate(event)}
              </span>
              {(event.municipality || event.venue) && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPinIcon aria-hidden className="size-4" />
                  {[event.municipality && MUNICIPALITY_LABELS[event.municipality], event.venue].filter(Boolean).join(" · ")}
                </span>
              )}
            </p>
          </div>

          {/* Next step: who it's waiting on, and the button to move it on */}
          <section aria-label="Next step" className="grid gap-4 rounded-xl border bg-card p-4 shadow-card">
            <PipelineProgress status={event.status} coverage={event.coverage} cancelledFrom={event.cancelled_from_status} />
            <WaitingOn
              items={waitingOn(event, today, { changesRequested: captionFeedback !== null })}
              staffById={new Map(staff.map((s) => [s.id, s]))}
              me={me}
            />
            {actor && forward.length > 0 && (
              <div className="grid gap-2">
                {forward.map((a) => {
                  const st = avail[a.type];
                  if (st.state !== "blocked") {
                    return (
                      <Button key={a.type} size="lg" className="h-11 justify-center text-[15px] shadow-sm" disabled={pending} onClick={() => trigger(a.type)}>
                        {actionLabel(a)} <ArrowRightIcon aria-hidden />
                      </Button>
                    );
                  }
                  // Not yet possible: one line saying what it waits for, with the way to fix it if this person can.
                  const fix = blockFix(a.type);
                  return (
                    <div key={a.type} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-dashed bg-muted/40 px-3 py-2 text-sm">
                      <p className="flex min-w-0 flex-1 items-start gap-2">
                        <LockIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                        <span>
                          <span className="font-medium">{actionLabel(a)}:</span> <span className="text-muted-foreground">{st.reason}</span>
                        </span>
                      </p>
                      {fix && (
                        <Button variant="link" className="h-11 px-0 text-primary" onClick={fix.onClick}>
                          {fix.label}
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            {actor && avail.request_caption_changes.state === "available" && (
              <Button variant="outline" className="h-11" disabled={pending} onClick={() => openDialog("request_caption_changes")}>
                <MessageSquareWarningIcon aria-hidden /> Request caption changes
              </Button>
            )}
          </section>

          {/* Checklist */}
          {event.status !== "cancelled" && (
            <Section level={sub} title="Checklist" id="progress-h" icon={ListChecksIcon}>
              <div className="-mx-1 grid gap-1">
                <Tick
                  id="coverage"
                  label="Coverage confirmed"
                  hint={tickLockReason(event, "set_coverage_confirmed", actor)}
                  checked={event.coverage_confirmed}
                  enabled={avail.set_coverage_confirmed.state === "available" && !pending}
                  onChange={(v) => run({ type: "set_coverage_confirmed", value: v })}
                />
                {regular && (
                  <>
                    <Tick
                      id="photos"
                      label="Photos/Video done"
                      hint={tickLockReason(event, "set_photos_done", actor)}
                      checked={event.photos_done}
                      enabled={avail.set_photos_done.state === "available" && !pending}
                      onChange={(v) => run({ type: "set_photos_done", value: v })}
                    />
                    <Tick
                      id="caption"
                      label="Caption done"
                      hint={tickLockReason(event, "set_caption_done", actor)}
                      checked={event.caption_done}
                      enabled={avail.set_caption_done.state === "available" && !pending}
                      onChange={(v) => run({ type: "set_caption_done", value: v })}
                    />
                  </>
                )}
              </div>
              {event.status === "in_production" && (
                <p className="text-xs text-muted-foreground">
                  Goes to <strong>For proofreading</strong> once both are ticked.
                </p>
              )}
            </Section>
          )}

          {/* Team */}
          <Section level={sub} title="Team" id="team-h" icon={UsersIcon}>
            {regularSlots.length > 0 && <dl className="grid gap-3 sm:grid-cols-2">{regularSlots.map(teamRow)}</dl>}
            {liveSlots.length > 0 && (
              <div className={cn("grid gap-2", regularSlots.length > 0 && "mt-2 border-t pt-3")}>
                {regularSlots.length > 0 && <SubSub className="text-xs font-medium text-muted-foreground">Live stream</SubSub>}
                <dl className="grid gap-3 sm:grid-cols-2">{liveSlots.map(teamRow)}</dl>
              </div>
            )}
            {event.approved_by_id && (
              <p className="text-sm text-muted-foreground">
                Approved by <span className="font-medium text-foreground">{name(event.approved_by_id)}</span>
              </p>
            )}
          </Section>

          {/* Caption */}
          {regular && (
            <Section level={sub} title="Caption" id="caption-h" icon={TextIcon}>
              <CaptionPanel
                event={event}
                avail={avail}
                revisions={captionRevisions}
                // Hide the note once the writer has marked the caption done again.
                feedback={event.caption_done ? null : captionFeedback}
                nameOf={nameOrSomeone}
                pending={pending}
                onRun={save}
              />
            </Section>
          )}

          {/* Links: the Drive folder and the Facebook post */}
          <Section level={sub} title="Links" id="links-h" icon={LinkIcon}>
            <DriveLink
              label={regular ? "Photos and video" : "Recording"}
              url={event.drive_folder_url}
              canEdit={avail.edit_drive_link.state === "available"}
              onSave={(value) => save({ type: "edit_drive_link", value })}
            />
            {hasPost && (
              <div className="grid gap-2 rounded-lg bg-muted/60 p-3 text-sm">
                <dl className="grid gap-1.5">
                  {event.scheduled_post_at && <Row label="Post scheduled for" value={fmtDateTime(event.scheduled_post_at)} />}
                  {event.posted_at && <Row label={regular ? "Posted" : "Went live"} value={fmtDateTime(event.posted_at)} />}
                </dl>
                <div className="flex flex-wrap gap-2">
                  {event.post_link && (
                    <Button asChild variant="outline" size="sm">
                      <a href={event.post_link} target="_blank" rel="noopener noreferrer">
                        <ExternalLinkIcon aria-hidden /> {regular ? "Open the Facebook post" : "Open the live video"}
                      </a>
                    </Button>
                  )}
                  {avail.reschedule_post.state === "available" && (
                    <Button variant="ghost" size="sm" onClick={() => openDialog("reschedule_post")}>
                      Change posting time
                    </Button>
                  )}
                </div>
              </div>
            )}
          </Section>

        </div>
        <div className="grid min-w-0 gap-4">
          {/* Details: what the header doesn't already show */}
          <Section
            level={sub}
            title="Details"
            id="details-h"
            icon={InfoIcon}
            action={
              actor && avail.edit_details.state === "available" ? (
                <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>
                  <PencilIcon aria-hidden /> Edit details
                </Button>
              ) : null
            }
          >
            <dl className="grid gap-2.5 text-sm">
              {/* The source is in the chips at the top. Notes are left out when empty; a missing requester or contact says so, for staff to chase. */}
              <Row label="Coverage" value={COVERAGE_LABELS[event.coverage]} />
              <Row label="Posting target" value={formatManila(manilaStartOfDay(event.due_date), "EEE, MMM d")} />
              {requesterHidden ? (
                <Row label="Requested by" value="Sign in to see" muted />
              ) : (
                <>
                  <Row label="Requested by" value={event.requested_by ?? "Not set"} />
                  <Row label="Contact" value={event.contact ?? "Not set"} />
                </>
              )}
              {event.notes && <Row label="Notes" value={event.notes} block />}
            </dl>
          </Section>

          {aside}
        </div>
      </div>

      <CommandDialog event={event} type={dialog} onClose={() => setDialog(null)} onSubmit={save} onCloseAutoFocus={focusMoreButton} />
      {editing && <EditDetailsDialog event={event} onClose={() => setEditing(false)} onSubmit={save} />}
      {/* The drawer renders the heading as h2, the full page as h1. */}
      <DeleteEventDialog
        event={event}
        open={deleting}
        inDrawer={headingLevel === "h2"}
        onClose={() => setDeleting(false)}
        onCancelInstead={avail.cancel.state === "available" ? () => setDialog("cancel") : undefined}
        onCloseAutoFocus={focusMoreButton}
      />
    </div>
  );
}

function Section({
  level: H,
  title,
  id,
  icon: Icon,
  action,
  children,
}: {
  level: "h2" | "h3";
  title: string;
  id: string;
  icon?: LucideIcon;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="grid gap-3 rounded-xl border bg-card p-4 shadow-card" aria-labelledby={id}>
      <div className="-my-1 flex min-h-8 items-center justify-between gap-2">
        <H id={id} tabIndex={-1} className="flex scroll-mt-20 items-center gap-2 text-sm font-semibold outline-none">
          {Icon && <Icon aria-hidden className="size-4 text-muted-foreground" />}
          {title}
        </H>
        {action}
      </div>
      {children}
    </section>
  );
}

function Row({ label, value, muted, block }: { label: string; value: string; muted?: boolean; block?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-3", block && "flex-col gap-1")}>
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className={cn("text-right", block && "whitespace-pre-wrap text-left", muted && "text-muted-foreground italic")}>{value}</dd>
    </div>
  );
}

function Tick({
  id,
  label,
  hint,
  checked,
  enabled,
  onChange,
}: {
  id: string;
  label: string;
  /** Why it's locked, or null when this person can tick it. Shown on any locked box, ticked or not, so it says why it can't change. */
  hint: string | null;
  checked: boolean;
  enabled: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label
      htmlFor={`tick-${id}`}
      className={cn("flex min-h-11 items-center gap-3 rounded-md px-1", enabled ? "cursor-pointer hover:bg-accent" : "opacity-80")}
    >
      <input
        type="checkbox"
        id={`tick-${id}`}
        checked={checked}
        disabled={!enabled}
        onChange={(e) => onChange(e.target.checked)}
        className="size-5 shrink-0 accent-primary disabled:opacity-60"
      />
      <span className="grid">
        <span className="text-sm font-medium">{label}</span>
        {!enabled && hint && <span className="text-xs text-muted-foreground">{hint}</span>}
      </span>
    </label>
  );
}

/** Slots highlighted when empty: the writer, photo/video and the live crew. */
const NEEDED_SLOTS: readonly Slot[] = ["writer", "photographer", "cameraman", "obs_tech"];

function TeamRow({
  slot,
  currentId,
  currentName,
  mine,
  staff,
  canAssign,
  onAssign,
}: {
  slot: Slot;
  currentId: string | null;
  currentName: string | null;
  /** The signed-in person fills this slot. */
  mine: boolean;
  staff: Staff[];
  canAssign: boolean;
  onAssign: (staffId: string | null) => void;
}) {
  const id = `assign-${slot}`;
  const eligible = staff.filter((s) => (s.active && canFillSlot(s.roles, slot)) || s.id === currentId);
  return (
    <div className="grid gap-1 text-sm">
      <dt>
        <label htmlFor={canAssign ? id : undefined} className="text-xs text-muted-foreground">
          {SLOT_LABELS[slot]}
        </label>
        {mine && <span className="ml-1.5 rounded-full bg-primary/10 px-1.5 text-[11px] font-medium text-primary">You</span>}
      </dt>
      <dd className="min-w-0">
        {canAssign ? (
          <select
            id={id}
            value={currentId ?? ""}
            onChange={(e) => onAssign(e.target.value || null)}
            className={cn(
              "h-11 w-full rounded-md border border-input bg-background px-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
              !currentId && NEEDED_SLOTS.includes(slot) && "border-amber-400 text-amber-800",
            )}
          >
            <option value="">Unassigned</option>
            {eligible.map((s) => (
              <option key={s.id} value={s.id}>
                {s.display_name}
                {s.active ? "" : " (inactive)"}
              </option>
            ))}
          </select>
        ) : currentName ? (
          <span className="font-medium">{currentName}</span>
        ) : (
          <span className={cn(NEEDED_SLOTS.includes(slot) ? "text-amber-700" : "text-muted-foreground")}>Unassigned</span>
        )}
      </dd>
    </div>
  );
}

function DriveLink({
  label,
  url,
  canEdit,
  onSave,
}: {
  label: string;
  url: string | null;
  canEdit: boolean;
  onSave: (v: string | null) => Promise<string | null>;
}) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (editing) {
    return (
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          setError(null);
          const problem = await onSave(String(new FormData(e.currentTarget).get("drive") ?? ""));
          setSaving(false);
          if (problem) setError(problem);
          else setEditing(false);
        }}
      >
        <fieldset disabled={saving} className="grid min-w-0 gap-2">
          <Label htmlFor="drive">Google Drive folder link</Label>
          <Input id="drive" name="drive" type="url" inputMode="url" defaultValue={url ?? ""} placeholder="https://drive.google.com/…" className="h-11" />
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <Button type="submit" size="sm">{saving ? "Saving…" : "Save link"}</Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setError(null);
                setEditing(false);
              }}
            >
              Cancel
            </Button>
          </div>
        </fieldset>
      </form>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      {url ? (
        <Button asChild variant="outline" size="sm">
          <a href={url} target="_blank" rel="noopener noreferrer">
            <FolderOpenIcon aria-hidden /> {label} (Drive)
          </a>
        </Button>
      ) : (
        <span className="text-muted-foreground">{label}: no Drive folder yet</span>
      )}
      {canEdit && (
        <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>
          {url ? "Change link" : "Add Drive link"}
        </Button>
      )}
    </div>
  );
}
