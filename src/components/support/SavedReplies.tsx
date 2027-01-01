import { BookmarkPlus, MessageSquareText, Pencil, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import {
  addSavedReply,
  changeSavedReply,
  deleteSavedReply,
  getSavedReplies,
  type SavedReply,
} from "@/api/supportEmailApi";
import { Button } from "@/components/ui/Button";
import { useAdminAuth } from "@/hooks/useAdminAuth";

const iconButton =
  "flex size-8 shrink-0 items-center justify-center rounded-control text-textMuted hover:bg-navHover hover:text-ink focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/20 max-sm:size-11";

type Editing = { id: string | null; title: string; body: string };

/** Replies the whole team can use again. Picking one puts it in the box, where it can still be changed. */
export function SavedReplies({
  customerName,
  draft,
  onPick,
}: {
  customerName: string;
  /** What is written now, offered when saving a new one. */
  draft: string;
  onPick: (text: string) => void;
}) {
  const { token } = useAdminAuth();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [replies, setReplies] = useState<SavedReply[] | null>(null);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Editing | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !token) return;
    getSavedReplies(token)
      .then(setReplies)
      .catch((error: unknown) => setProblem(error instanceof Error ? error.message : "Unable to load saved replies."));
  }, [isOpen, token]);

  useEffect(() => {
    if (!isOpen) return;
    const close = () => {
      setIsOpen(false);
      setEditing(null);
      setSearch("");
      setProblem(null);
    };
    const onPointer = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [isOpen]);

  async function change(action: (token: string) => Promise<unknown>) {
    if (!token || isBusy) return;
    setIsBusy(true);
    setProblem(null);
    try {
      await action(token);
      setReplies(await getSavedReplies(token));
      setEditing(null);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "That didn't work. Try again.");
    } finally {
      setIsBusy(false);
    }
  }

  const term = search.trim().toLowerCase();
  const listed = (replies ?? []).filter((reply) => `${reply.title} ${reply.body}`.toLowerCase().includes(term));
  const isKnown = Boolean(customerName) && !customerName.includes("@") && customerName !== "Unknown sender";
  const fill = (body: string) =>
    isKnown ? body.replace(/\{name\}/g, customerName.split(" ")[0]) : body.replace(/ ?\{name\}/g, "");

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        className={iconButton}
        aria-label="Saved replies"
        title="Saved replies"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
      >
        <MessageSquareText className="size-4" aria-hidden />
      </button>
      {isOpen ? (
        <div
          role="dialog"
          aria-label="Saved replies"
          className="absolute bottom-full right-0 z-30 mb-2 w-[22rem] rounded-card max-sm:fixed max-sm:inset-x-3 max-sm:bottom-24 max-sm:mb-0 max-sm:w-auto border border-line bg-surface shadow-overlay"
        >
          {problem ? (
            <p role="alert" className="border-b border-lineSoft px-3 py-2 text-[13px] text-danger-text">
              {problem}
            </p>
          ) : null}
          {editing ? (
            <div className="space-y-2 p-3">
              <input
                autoFocus
                className="app-input"
                aria-label="Title"
                placeholder="Title, such as Late rider"
                maxLength={80}
                value={editing.title}
                onChange={(event) => setEditing({ ...editing, title: event.target.value })}
              />
              <textarea
                className="app-textarea"
                aria-label="Reply"
                rows={6}
                maxLength={5000}
                value={editing.body}
                onChange={(event) => setEditing({ ...editing, body: event.target.value })}
              />
              <p className="text-xs text-textMuted">{"{name}"} becomes the customer's first name. The whole team sees this.</p>
              <div className="flex justify-end gap-2">
                {editing.id ? (
                  <Button
                    variant="ghost"
                    className="!h-8 mr-auto !px-2 max-sm:!h-11"
                    leftIcon={<Trash2 className="size-4" aria-hidden />}
                    disabled={isBusy}
                    onClick={() => void change((t) => deleteSavedReply(t, editing.id ?? ""))}
                  >
                    Delete
                  </Button>
                ) : null}
                <Button variant="ghost" className="!h-8 max-sm:!h-11" onClick={() => setEditing(null)}>
                  Cancel
                </Button>
                <Button
                  className="!h-8 max-sm:!h-11"
                  isLoading={isBusy}
                  disabled={!editing.title.trim() || !editing.body.trim()}
                  onClick={() =>
                    void change((t) =>
                      editing.id ? changeSavedReply(t, editing.id, editing) : addSavedReply(t, editing),
                    )
                  }
                >
                  Save
                </Button>
              </div>
            </div>
          ) : (
            <>
              <div className="border-b border-lineSoft p-2">
                <input
                  autoFocus
                  className="app-input !h-8 max-sm:!h-11"
                  aria-label="Find a saved reply"
                  placeholder="Find a saved reply"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key !== "Enter" || !listed[0]) return;
                    event.preventDefault();
                    onPick(fill(listed[0].body));
                    setIsOpen(false);
                    setSearch("");
                  }}
                />
              </div>
              <ul className="max-h-64 overflow-y-auto overscroll-contain p-1">
                {listed.map((reply) => (
                  <li key={reply.id} className="group flex items-center rounded-control hover:bg-surfaceMuted">
                    <button
                      type="button"
                      onClick={() => {
                        onPick(fill(reply.body));
                        setIsOpen(false);
                        setSearch("");
                      }}
                      className="min-w-0 flex-1 rounded-control px-2 py-1.5 text-left focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-accent/20"
                    >
                      <span className="block truncate text-[13px] font-medium text-ink">{reply.title}</span>
                      <span className="block truncate text-xs text-textMuted">{fill(reply.body).replace(/\s+/g, " ")}</span>
                    </button>
                    <button type="button" className={iconButton} aria-label={`Change ${reply.title}`} title="Change" onClick={() => setEditing(reply)}>
                      <Pencil className="size-3.5" aria-hidden />
                    </button>
                  </li>
                ))}
                {listed.length ? null : (
                  <li className="px-2 py-3 text-[13px] text-textMuted">
                    {replies ? (term ? "Nothing matches." : "None saved yet.") : problem ? "" : "Loading…"}
                  </li>
                )}
              </ul>
              <div className="border-t border-lineSoft p-1">
                <Button
                  variant="ghost"
                  className="!h-8 w-full !justify-start !px-2 max-sm:!h-11"
                  leftIcon={<BookmarkPlus className="size-4" aria-hidden />}
                  onClick={() => setEditing({ id: null, title: "", body: draft.trim() })}
                >
                  {draft.trim() ? "Save what I've written" : "Add a saved reply"}
                </Button>
              </div>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}

/** Adds to what is written rather than replacing it. */
export const withSavedReply = (written: string, saved: string) =>
  written.trim() ? `${written.trimEnd()}\n\n${saved}` : saved;
