import clsx from "clsx";
import {
  ArrowDown,
  ArrowUp,
  Clock,
  Eye,
  EyeOff,
  History,
  Loader2,
  RefreshCw,
  RotateCcw,
  Send,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import {
  getHomepageWorkspace,
  publishHomepageLayout,
  restoreHomepageLayout,
  saveHomepageDraft,
  type HomepageSection,
  type HomepageWorkspace,
  type SectionDefinition,
} from "@/api/homepageLayoutApi";
import { AdminHeaderActions, HeaderActionButton } from "@/components/admin/AdminShell";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { SectionCard } from "@/components/ui/SectionCard";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useToast } from "@/hooks/useToast";
import { formatDate } from "@/utils/format";

/**
 * Arranging the storefront home page.
 *
 * Everything *in* the home page already has a screen of its own — campaigns,
 * banners, flash events, categories, markets. This is the page itself: which
 * sections appear, in what order, under what heading, showing how many items.
 *
 * Two things shape how it behaves.
 *
 * **Editing is safe.** Every control writes to a draft; shoppers see nothing
 * until Publish. The screen says plainly when the draft and the live page have
 * drifted apart, so "have I shipped this?" is never a guess.
 *
 * **Reordering is buttons, not dragging.** A drag target is the one control
 * that stops working on a touchscreen, for anybody using a keyboard, and for
 * anybody whose hands are unsteady — and this list is twelve items that move
 * one place at a time. Up and down are better here than a gesture.
 */

/** Sections the storefront will not render even when switched on and empty-safe. */
const ALWAYS_SHOWN_NOTE =
  "A section that is switched on still hides itself when it has nothing to show — the deals row disappears on a week with no markdowns, for instance.";

type Mode = "idle" | "loading" | "saving" | "publishing";

function dateInputValue(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  // `datetime-local` wants a local-clock string with no zone.
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function FullHomepageLayoutPage() {
  const { token } = useAdminAuth();
  const { showToast } = useToast();

  const [workspace, setWorkspace] = useState<HomepageWorkspace | null>(null);
  const [sections, setSections] = useState<HomepageSection[]>([]);
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [note, setNote] = useState("");
  const [mode, setMode] = useState<Mode>("loading");
  const [error, setError] = useState<string | null>(null);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [confirmPublish, setConfirmPublish] = useState(false);

  const adopt = useCallback((next: HomepageWorkspace) => {
    setWorkspace(next);
    setSections(next.draft.sections);
    setStartsAt(dateInputValue(next.draft.startsAt));
    setEndsAt(dateInputValue(next.draft.endsAt));
    setNote(next.draft.note ?? "");
  }, []);

  const load = useCallback(async () => {
    if (!token) return;
    setMode("loading");
    setError(null);
    try {
      adopt(await getHomepageWorkspace(token));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "We couldn't load the home page layout.");
    } finally {
      setMode("idle");
    }
  }, [token, adopt]);

  useEffect(() => {
    void load();
  }, [load]);

  const definitions = useMemo(() => {
    const byKey = new Map<string, SectionDefinition>();
    for (const entry of workspace?.catalogue ?? []) byKey.set(entry.key, entry);
    return byKey;
  }, [workspace]);

  const labelFor = (key: string) => definitions.get(key)?.label ?? key;

  /** Local edits only; nothing leaves the screen until Save. */
  const patch = (key: string, changes: Partial<HomepageSection>) =>
    setSections((current) =>
      current.map((section) => (section.key === key ? { ...section, ...changes } : section)),
    );

  const move = (index: number, delta: number) =>
    setSections((current) => {
      const next = [...current];
      const target = index + delta;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });

  const enabledCount = sections.filter((section) => section.enabled).length;

  const save = async () => {
    if (!token) return;
    if (enabledCount === 0) {
      // The backend refuses this too; saying so here spares a round trip and
      // explains it in the place the mistake was made.
      showToast({ tone: "error", title: "Leave at least one section switched on." });
      return;
    }
    setMode("saving");
    try {
      adopt(
        await saveHomepageDraft(token, {
          sections,
          startsAt: startsAt ? new Date(startsAt).toISOString() : null,
          endsAt: endsAt ? new Date(endsAt).toISOString() : null,
          note: note.trim() || null,
        }),
      );
      showToast({ tone: "success", title: "Draft saved", description: "Shoppers still see the published page." });
    } catch (cause) {
      showToast({
        tone: "error",
        title: "We couldn't save the draft",
        description: cause instanceof Error ? cause.message : undefined,
      });
    } finally {
      setMode("idle");
    }
  };

  const publish = async () => {
    if (!token) return;
    setConfirmPublish(false);
    setMode("publishing");
    try {
      adopt(await publishHomepageLayout(token));
      showToast({ tone: "success", title: "Published", description: "The home page is live in this order." });
    } catch (cause) {
      showToast({
        tone: "error",
        title: "We couldn't publish the layout",
        description: cause instanceof Error ? cause.message : undefined,
      });
    } finally {
      setMode("idle");
    }
  };

  const restoreOne = async (layoutId: string) => {
    if (!token) return;
    setMode("saving");
    try {
      adopt(await restoreHomepageLayout(token, layoutId));
      showToast({ tone: "success", title: "Loaded into the draft", description: "Review it, then publish." });
    } catch (cause) {
      showToast({
        tone: "error",
        title: "We couldn't restore that layout",
        description: cause instanceof Error ? cause.message : undefined,
      });
    } finally {
      setMode("idle");
    }
  };

  const busy = mode !== "idle";

  if (error) {
    return (
      <div className="space-y-4">
        <SectionCard title="Home page layout">
          <p className="text-body text-textMuted">{error}</p>
          <Button className="mt-3" onClick={() => void load()}>
            <RefreshCw className="size-3.5" /> Try again
          </Button>
        </SectionCard>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-h2 font-semibold text-textStrong">Home page</h1>
          <p className="mt-1 max-w-2xl text-body text-textMuted">
            The order sections appear in on the storefront, what they are called, and how many items
            each shows. {ALWAYS_SHOWN_NOTE}
          </p>
        </div>
        <AdminHeaderActions>
          <HeaderActionButton variant="secondary" onClick={() => void load()} disabled={busy}>
            <RefreshCw className={clsx("size-3.5", mode === "loading" && "animate-spin")} /> Refresh
          </HeaderActionButton>
          <HeaderActionButton variant="secondary" onClick={() => void save()} disabled={busy}>
            {mode === "saving" ? <Loader2 className="size-3.5 animate-spin" /> : null} Save draft
          </HeaderActionButton>
          <HeaderActionButton variant="primary" onClick={() => setConfirmPublish(true)} disabled={busy}>
            {mode === "publishing" ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Send className="size-3.5" />
            )}{" "}
            Publish
          </HeaderActionButton>
        </AdminHeaderActions>
      </div>

      {workspace?.hasUnpublishedChanges ? (
        <div className="rounded-lg border border-warning-border bg-warning-soft px-3 py-2 text-body text-warning-text">
          This draft is different from the page shoppers can see. Publish to make it live.
        </div>
      ) : null}

      {!workspace?.live ? (
        <div className="rounded-lg border border-line bg-surfaceMuted px-3 py-2 text-body text-textMuted">
          Nothing has been published yet, so the storefront is showing its own built-in order. Publish
          once to take control of it.
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <SectionCard
          title="Sections"
          description={`${enabledCount} of ${sections.length} showing. Top of the list is top of the page.`}
        >
          <ol className="divide-y divide-line">
            {sections.map((section, index) => {
              const definition = definitions.get(section.key);
              const open = openKey === section.key;
              return (
                <li key={section.key} className="py-2.5">
                  <div className="flex items-center gap-2">
                    <div className="flex flex-col">
                      <button
                        type="button"
                        onClick={() => move(index, -1)}
                        disabled={index === 0 || busy}
                        aria-label={`Move ${labelFor(section.key)} up`}
                        className="rounded p-0.5 text-textMuted hover:bg-surfaceMuted hover:text-textStrong disabled:opacity-30"
                      >
                        <ArrowUp className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => move(index, 1)}
                        disabled={index === sections.length - 1 || busy}
                        aria-label={`Move ${labelFor(section.key)} down`}
                        className="rounded p-0.5 text-textMuted hover:bg-surfaceMuted hover:text-textStrong disabled:opacity-30"
                      >
                        <ArrowDown className="size-3.5" />
                      </button>
                    </div>

                    <span className="w-5 shrink-0 text-right text-label tabular-nums text-textMuted">
                      {index + 1}
                    </span>

                    <button
                      type="button"
                      onClick={() => setOpenKey(open ? null : section.key)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <span
                        className={clsx(
                          "block truncate text-body font-medium",
                          section.enabled ? "text-textStrong" : "text-textMuted line-through",
                        )}
                      >
                        {section.title || labelFor(section.key)}
                      </span>
                      {section.title ? (
                        <span className="block truncate text-label text-textMuted">
                          {labelFor(section.key)}
                        </span>
                      ) : null}
                    </button>

                    {section.limit ? (
                      <span className="shrink-0 rounded-full bg-surfaceMuted px-2 py-0.5 text-label tabular-nums text-textMuted">
                        {section.limit}
                      </span>
                    ) : null}

                    <button
                      type="button"
                      onClick={() => patch(section.key, { enabled: !section.enabled })}
                      disabled={busy}
                      aria-pressed={section.enabled}
                      aria-label={
                        section.enabled
                          ? `Hide ${labelFor(section.key)}`
                          : `Show ${labelFor(section.key)}`
                      }
                      className="rounded p-1 text-textMuted hover:bg-surfaceMuted hover:text-textStrong"
                    >
                      {section.enabled ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
                    </button>
                  </div>

                  {open ? (
                    <div className="mt-2.5 ml-12 grid gap-2.5 sm:grid-cols-2">
                      <label className="text-label text-textMuted">
                        Heading
                        <input
                          value={section.title ?? ""}
                          maxLength={80}
                          placeholder={`Default: ${labelFor(section.key)}`}
                          onChange={(event) =>
                            patch(section.key, { title: event.target.value || null })
                          }
                          className="mt-1 h-8 w-full rounded-md border border-line bg-surface px-2 text-body text-textStrong"
                        />
                      </label>
                      <label className="text-label text-textMuted">
                        Description
                        <input
                          value={section.subtitle ?? ""}
                          maxLength={200}
                          placeholder="Leave blank to use the storefront's own"
                          onChange={(event) =>
                            patch(section.key, { subtitle: event.target.value || null })
                          }
                          className="mt-1 h-8 w-full rounded-md border border-line bg-surface px-2 text-body text-textStrong"
                        />
                      </label>
                      {definition?.supportsLimit ? (
                        <label className="text-label text-textMuted">
                          Items to show
                          <input
                            type="number"
                            min={1}
                            max={24}
                            value={section.limit ?? ""}
                            placeholder="Storefront default"
                            onChange={(event) =>
                              patch(section.key, {
                                limit: event.target.value ? Number(event.target.value) : null,
                              })
                            }
                            className="mt-1 h-8 w-full rounded-md border border-line bg-surface px-2 text-body text-textStrong"
                          />
                        </label>
                      ) : null}
                      {definition?.featuredKind ? (
                        <label className="text-label text-textMuted">
                          Show first
                          <input
                            value={section.featured.join(", ")}
                            placeholder={
                              definition.featuredKind === "category_slug"
                                ? "category slugs, comma separated"
                                : definition.featuredKind === "store_id"
                                  ? "store ids, comma separated"
                                  : "product ids, comma separated"
                            }
                            onChange={(event) =>
                              patch(section.key, {
                                featured: event.target.value
                                  .split(",")
                                  .map((item) => item.trim())
                                  .filter(Boolean)
                                  .slice(0, 12),
                              })
                            }
                            className="mt-1 h-8 w-full rounded-md border border-line bg-surface px-2 text-body text-textStrong"
                          />
                        </label>
                      ) : null}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ol>
        </SectionCard>

        <div className="space-y-5">
          <SectionCard
            title="Preview"
            description="The order a shopper will scroll through, once this is published."
          >
            <ol className="space-y-1">
              {sections
                .filter((section) => section.enabled)
                .map((section, index) => (
                  <li
                    key={section.key}
                    className="flex items-baseline gap-2 rounded-md bg-surfaceMuted px-2.5 py-1.5"
                  >
                    <span className="text-label tabular-nums text-textMuted">{index + 1}</span>
                    <span className="min-w-0 truncate text-body text-textStrong">
                      {section.title || labelFor(section.key)}
                    </span>
                  </li>
                ))}
            </ol>
            {enabledCount === 0 ? (
              <p className="mt-2 text-label text-danger-text">
                Every section is hidden. Switch at least one on before publishing.
              </p>
            ) : null}
          </SectionCard>

          <SectionCard
            title="Schedule"
            description="Leave both blank for the standing arrangement — the one in force whenever nothing is scheduled."
          >
            <div className="space-y-2.5">
              <label className="block text-label text-textMuted">
                Starts
                <input
                  type="datetime-local"
                  value={startsAt}
                  onChange={(event) => setStartsAt(event.target.value)}
                  className="mt-1 h-8 w-full rounded-md border border-line bg-surface px-2 text-body text-textStrong"
                />
              </label>
              <label className="block text-label text-textMuted">
                Ends
                <input
                  type="datetime-local"
                  value={endsAt}
                  onChange={(event) => setEndsAt(event.target.value)}
                  className="mt-1 h-8 w-full rounded-md border border-line bg-surface px-2 text-body text-textStrong"
                />
              </label>
              <label className="block text-label text-textMuted">
                Note
                <input
                  value={note}
                  maxLength={200}
                  placeholder="What this change is for"
                  onChange={(event) => setNote(event.target.value)}
                  className="mt-1 h-8 w-full rounded-md border border-line bg-surface px-2 text-body text-textStrong"
                />
              </label>
              {startsAt ? (
                <p className="flex items-start gap-1.5 text-label text-textMuted">
                  <Clock className="mt-0.5 size-3.5 shrink-0" />
                  Publishing this schedules it. The arrangement in force now stays until it starts
                  {endsAt ? ", and comes back when it ends." : "."}
                </p>
              ) : null}
            </div>
          </SectionCard>

          {workspace?.scheduled.length ? (
            <SectionCard title="Scheduled" description="Already published, waiting for their start.">
              <ul className="space-y-1.5">
                {workspace.scheduled.map((layout) => (
                  <li key={layout.id} className="text-body text-textStrong">
                    {layout.note || "Scheduled arrangement"}
                    <span className="block text-label text-textMuted">
                      {layout.startsAt ? formatDate(layout.startsAt) : "—"}
                      {layout.endsAt ? ` until ${formatDate(layout.endsAt)}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </SectionCard>
          ) : null}

          {workspace?.history.length ? (
            <SectionCard
              title="History"
              description="Load an earlier arrangement back into the draft. It is not published until you say so."
            >
              <ul className="space-y-1.5">
                {workspace.history.map((layout) => (
                  <li key={layout.id} className="flex items-center justify-between gap-2">
                    <span className="min-w-0">
                      <span className="block truncate text-body text-textStrong">
                        {layout.note || "Arrangement"}
                      </span>
                      <span className="block text-label text-textMuted">
                        <History className="mr-1 inline size-3" />
                        {layout.publishedAt ? formatDate(layout.publishedAt) : "—"}
                        {layout.status === "published" ? " · live" : ""}
                      </span>
                    </span>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => void restoreOne(layout.id)}
                    >
                      <RotateCcw className="size-3.5" /> Load
                    </Button>
                  </li>
                ))}
              </ul>
            </SectionCard>
          ) : null}
        </div>
      </div>

      <ConfirmDialog
        open={confirmPublish}
        title="Publish this arrangement?"
        description={
          startsAt
            ? "It will take over at the start time you set, and the current arrangement stays until then."
            : "Shoppers will see this order on the home page immediately. The arrangement it replaces is kept in History."
        }
        confirmLabel="Publish"
        onClose={() => setConfirmPublish(false)}
        onConfirm={() => void publish()}
      />
    </div>
  );
}

export default FullHomepageLayoutPage;
