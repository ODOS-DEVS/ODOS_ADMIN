import { Pencil, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import {
  createResourceSection,
  deleteResourceSection,
  describeResourceError,
  isNotDeployed,
  listResourceCategories,
  listResourceSections,
  reorderResourceSections,
  updateResourceSection,
  type SectionDraft,
} from "@/api/resourcesApi";
import { ResourcePicker } from "@/components/resources/ResourcePicker";
import { SortableList } from "@/components/resources/SortableList";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { FormField } from "@/components/ui/FormField";
import { Modal } from "@/components/ui/Modal";
import { RowMenu } from "@/components/ui/RowMenu";
import { SectionCard } from "@/components/ui/SectionCard";
import { TableSkeleton } from "@/components/ui/TableSkeleton";
import { Toggle } from "@/components/ui/Toggle";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useResourceAccess } from "@/hooks/useResourceAccess";
import { useToast } from "@/hooks/useToast";
import type { ResourceCategory, ResourceKind, ResourceSection, ResourceSectionKind } from "@/types/resources";
import {
  AUDIENCE_OPTIONS,
  KIND_CONFIG,
  KIND_ORDER,
  SECTION_KIND_OPTIONS,
  audienceLabel,
  sectionKindLabel,
} from "@/utils/resources/resourceMeta";

const PICKED_KINDS: ResourceSectionKind[] = ["featured", "collection"];

function emptySection(): SectionDraft {
  return { title: "", subtitle: "", kind: "latest", config: { limit: 8 }, isEnabled: true };
}

/** What a section will show, in a few words. */
function describeSection(section: ResourceSection, categories: ResourceCategory[]) {
  const { config } = section;
  const parts: string[] = [sectionKindLabel(section.kind)];
  if (PICKED_KINDS.includes(section.kind)) {
    const count = config.resourceIds?.length ?? 0;
    parts.push(count ? `${count} hand-picked` : section.kind === "featured" ? "featured resources" : "nothing picked yet");
  }
  if (section.kind === "category") {
    parts.push(categories.find((category) => category.id === config.categoryId)?.title ?? "no category chosen");
  }
  if (section.kind === "kind") parts.push(config.kind ? KIND_CONFIG[config.kind]?.publicLabel ?? config.kind : "no type chosen");
  if (config.audience) parts.push(`for ${audienceLabel(config.audience).toLowerCase()}`);
  if (config.limit) parts.push(`up to ${config.limit}`);
  return parts.join(" · ");
}

function sectionProblem(draft: SectionDraft): string | null {
  if (!draft.title.trim()) return "Give the row a title — it is the heading on the hub.";
  if (draft.kind === "collection" && !(draft.config.resourceIds?.length)) return "Pick at least one resource for a collection.";
  if (draft.kind === "category" && !draft.config.categoryId) return "Choose the category this row shows.";
  if (draft.kind === "kind" && !draft.config.kind) return "Choose the type this row shows.";
  const limit = draft.config.limit;
  if (limit !== null && limit !== undefined && (limit < 1 || limit > 24)) return "Show between 1 and 24 resources.";
  return null;
}

export function ResourceSectionsTab() {
  const { token } = useAdminAuth();
  const { showToast } = useToast();
  const { canManage } = useResourceAccess();

  const [sections, setSections] = useState<ResourceSection[] | null>(null);
  const [categories, setCategories] = useState<ResourceCategory[]>([]);
  const [savedOrder, setSavedOrder] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notDeployed, setNotDeployed] = useState(false);
  const [isSavingOrder, setIsSavingOrder] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [editing, setEditing] = useState<ResourceSection | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [draft, setDraft] = useState<SectionDraft>(emptySection);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<ResourceSection | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    setError(null);
    try {
      const [items, cats] = await Promise.all([
        listResourceSections(token),
        listResourceCategories(token).catch(() => [] as ResourceCategory[]),
      ]);
      setSections(items);
      setCategories(cats);
      setSavedOrder(items.map((item) => item.id).join(","));
    } catch (loadError) {
      if (isNotDeployed(loadError)) setNotDeployed(true);
      else setError(describeResourceError(loadError, "Couldn't load the homepage sections."));
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const orderDirty = sections !== null && sections.map((item) => item.id).join(",") !== savedOrder;
  const enabledCount = useMemo(() => sections?.filter((section) => section.isEnabled).length ?? 0, [sections]);

  const openEditor = (section: ResourceSection | null) => {
    setEditing(section);
    setDraft(
      section
        ? {
            title: section.title,
            subtitle: section.subtitle ?? "",
            kind: section.kind,
            config: { ...section.config },
            isEnabled: section.isEnabled,
          }
        : emptySection(),
    );
    setDraftError(null);
    setEditorOpen(true);
  };

  const replace = (updated: ResourceSection) =>
    setSections((current) => current?.map((item) => (item.id === updated.id ? updated : item)) ?? null);

  const save = async () => {
    if (!token) return;
    const problem = sectionProblem(draft);
    if (problem) {
      setDraftError(problem);
      return;
    }
    setIsSaving(true);
    try {
      if (editing) {
        replace(await updateResourceSection(token, editing.id, draft));
      } else {
        const created = await createResourceSection(token, draft);
        setSections((current) => [...(current ?? []), created]);
        setSavedOrder((order) => (order ? `${order},${created.id}` : created.id));
      }
      showToast({ title: editing ? "Section updated" : "Section added", description: "The hub's homepage reflects it now.", tone: "success" });
      setEditorOpen(false);
    } catch (saveError) {
      setDraftError(describeResourceError(saveError, "Couldn't save the section."));
    } finally {
      setIsSaving(false);
    }
  };

  const toggleEnabled = async (section: ResourceSection, isEnabled: boolean) => {
    if (!token) return;
    setTogglingId(section.id);
    replace({ ...section, isEnabled });
    try {
      replace(await updateResourceSection(token, section.id, { isEnabled }, section.kind));
    } catch (toggleError) {
      replace(section);
      showToast({ title: "That didn't work", description: describeResourceError(toggleError, "Please try again."), tone: "error" });
    } finally {
      setTogglingId(null);
    }
  };

  const confirmDelete = async () => {
    if (!token || !pendingDelete) return;
    setIsDeleting(true);
    try {
      await deleteResourceSection(token, pendingDelete.id);
      setSections((current) => current?.filter((item) => item.id !== pendingDelete.id) ?? null);
      setSavedOrder((order) => order.split(",").filter((id) => id !== pendingDelete.id).join(","));
      showToast({ title: "Section removed", tone: "success" });
      setPendingDelete(null);
    } catch (deleteError) {
      showToast({ title: "Couldn't remove it", description: describeResourceError(deleteError, "Please try again."), tone: "error" });
    } finally {
      setIsDeleting(false);
    }
  };

  const saveOrder = async () => {
    if (!token || !sections) return;
    setIsSavingOrder(true);
    try {
      await reorderResourceSections(token, sections.map((item) => item.id));
      setSavedOrder(sections.map((item) => item.id).join(","));
      showToast({ title: "Order saved", tone: "success" });
    } catch (orderError) {
      showToast({ title: "Couldn't save the order", description: describeResourceError(orderError, "Please try again."), tone: "error" });
    } finally {
      setIsSavingOrder(false);
    }
  };

  if (notDeployed) {
    return (
      <SectionCard>
        <EmptyState title="Resources isn't switched on for this server yet" description="Homepage sections appear here once the Resources API is deployed." />
      </SectionCard>
    );
  }

  const setConfig = (patch: Partial<SectionDraft["config"]>) =>
    setDraft((current) => ({ ...current, config: { ...current.config, ...patch } }));

  return (
    <SectionCard
      title="Homepage sections"
      description={`The rows on the public Resources page, top to bottom. ${enabledCount} showing. Rows with nothing to show are skipped automatically.`}
      action={
        canManage ? (
          <>
            {orderDirty ? (
              <>
                <Button variant="ghost" onClick={() => void load()} disabled={isSavingOrder}>
                  Discard order
                </Button>
                <Button variant="secondary" onClick={() => void saveOrder()} isLoading={isSavingOrder}>
                  Save order
                </Button>
              </>
            ) : null}
            <Button leftIcon={<Plus className="size-4" />} onClick={() => openEditor(null)}>
              Add section
            </Button>
          </>
        ) : undefined
      }
    >
      {error ? (
        <ErrorState description={error} onRetry={() => void load()} />
      ) : !sections ? (
        <TableSkeleton rows={5} label="Loading sections…" />
      ) : sections.length === 0 ? (
        <EmptyState
          title="No sections yet"
          description="Add rows like Featured, Latest, or a hand-picked collection for new vendors. The hub shows them in this order."
        />
      ) : (
        <SortableList
          items={sections}
          getId={(section) => section.id}
          itemLabel={(section) => section.title}
          onChange={setSections}
          disabled={!canManage}
          renderItem={(section) => (
            <div className="flex items-center gap-3">
              <div className={`min-w-0 flex-1 ${section.isEnabled ? "" : "opacity-60"}`}>
                <p className="truncate text-[14px] font-medium text-ink">{section.title}</p>
                <p className="truncate text-[12.5px] text-textMuted">
                  {section.subtitle ? `${section.subtitle} — ` : ""}
                  {describeSection(section, categories)}
                </p>
              </div>
              <span className="hidden text-[12.5px] text-textMuted sm:inline">{section.isEnabled ? "Showing" : "Hidden"}</span>
              <Toggle
                checked={section.isEnabled}
                onChange={(value) => void toggleEnabled(section, value)}
                disabled={!canManage || togglingId === section.id}
                label={`Show ${section.title}`}
              />
              {canManage ? (
                <RowMenu
                  label={`Actions for ${section.title}`}
                  items={[
                    { key: "edit", label: "Edit", icon: <Pencil />, onSelect: () => openEditor(section) },
                    { key: "delete", label: "Remove", icon: <Trash2 />, tone: "danger", onSelect: () => setPendingDelete(section) },
                  ]}
                />
              ) : null}
            </div>
          )}
        />
      )}

      <Modal
        open={editorOpen}
        size="lg"
        title={editing ? "Edit section" : "Add a section"}
        description="A row on the Resources homepage."
        onClose={() => (isSaving ? undefined : setEditorOpen(false))}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setEditorOpen(false)} disabled={isSaving}>
              Cancel
            </Button>
            <Button onClick={() => void save()} isLoading={isSaving}>
              {editing ? "Save changes" : "Add section"}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {draftError ? <p className="text-[13px] text-danger-text">{draftError}</p> : null}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Title" required>
              <input
                className="app-input"
                value={draft.title}
                placeholder="e.g. Start here for new vendors"
                onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))}
              />
            </FormField>
            <FormField label="Subtitle" optional>
              <input
                className="app-input"
                value={draft.subtitle}
                placeholder="One short line under the title"
                onChange={(event) => setDraft((current) => ({ ...current, subtitle: event.target.value }))}
              />
            </FormField>
          </div>
          <FormField label="What it shows" helper={SECTION_KIND_OPTIONS.find((option) => option.value === draft.kind)?.hint}>
            <select
              className="app-select"
              value={draft.kind}
              onChange={(event) => setDraft((current) => ({ ...current, kind: event.target.value as ResourceSectionKind }))}
            >
              {SECTION_KIND_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </FormField>

          {PICKED_KINDS.includes(draft.kind) ? (
            <FormField
              label="Resources, in order"
              helper={
                draft.kind === "featured"
                  ? "Optional. Leave empty to show resources marked Featured; pick some to fix the order."
                  : "Only published resources show on the site."
              }
            >
              <ResourcePicker
                value={draft.config.resourceIds ?? []}
                onChange={(resourceIds) => setConfig({ resourceIds })}
                max={24}
              />
            </FormField>
          ) : null}

          {draft.kind === "category" ? (
            <FormField label="Category" required>
              <select className="app-select" value={draft.config.categoryId ?? ""} onChange={(event) => setConfig({ categoryId: event.target.value || null })}>
                <option value="">Choose a category…</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.title}
                    {category.isActive ? "" : " (inactive)"}
                  </option>
                ))}
              </select>
            </FormField>
          ) : null}

          {draft.kind === "kind" ? (
            <FormField label="Type" required>
              <select
                className="app-select"
                value={draft.config.kind ?? ""}
                onChange={(event) => setConfig({ kind: (event.target.value || null) as ResourceKind | null })}
              >
                <option value="">Choose a type…</option>
                {KIND_ORDER.map((kind) => (
                  <option key={kind} value={kind}>
                    {KIND_CONFIG[kind].publicLabel}
                  </option>
                ))}
              </select>
            </FormField>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {draft.kind !== "for_you" ? (
              <FormField label="Only for" optional helper="Narrow the row to resources for one audience.">
                <select
                  className="app-select"
                  value={draft.config.audience ?? ""}
                  onChange={(event) => setConfig({ audience: (event.target.value || null) as SectionDraft["config"]["audience"] })}
                >
                  <option value="">Any audience</option>
                  {AUDIENCE_OPTIONS.filter((option) => option.value !== "everyone").map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </FormField>
            ) : null}
            <FormField label="How many" optional helper="1–24. Leave empty for the site's default.">
              <input
                type="number"
                min={1}
                max={24}
                className="app-input"
                value={draft.config.limit ?? ""}
                onChange={(event) => setConfig({ limit: event.target.value ? Number(event.target.value) : null })}
              />
            </FormField>
          </div>

          <div className="flex items-start justify-between gap-4 rounded-card border border-line px-4 py-3">
            <div>
              <p className="text-sm font-medium text-ink">Show on the hub</p>
              <p className="mt-0.5 text-[12.5px] text-textMuted">Hidden rows keep their settings.</p>
            </div>
            <Toggle checked={draft.isEnabled} onChange={(isEnabled) => setDraft((current) => ({ ...current, isEnabled }))} label="Show on the hub" />
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Remove this section?"
        description={pendingDelete ? `"${pendingDelete.title}" will be removed from the hub. The resources in it are not affected. To keep its settings, hide it instead.` : ""}
        confirmLabel="Remove section"
        confirmVariant="danger"
        isLoading={isDeleting}
        onClose={() => setPendingDelete(null)}
        onConfirm={() => void confirmDelete()}
      />
    </SectionCard>
  );
}

export default ResourceSectionsTab;
