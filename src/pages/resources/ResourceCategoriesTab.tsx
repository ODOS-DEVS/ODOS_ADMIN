import { Pencil, Plus, Power, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { ApiError } from "@/api/client";
import {
  createResourceCategory,
  deleteResourceCategory,
  describeResourceError,
  isNotDeployed,
  listResourceCategories,
  reorderResourceCategories,
  updateResourceCategory,
  type CategoryDraft,
} from "@/api/resourcesApi";
import { StatePill } from "@/components/directory/StatePill";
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
import type { ResourceCategory } from "@/types/resources";
import { AUDIENCE_OPTIONS, audienceLabel } from "@/utils/resources/resourceMeta";
import { slugProblem, slugify } from "@/utils/resources/slug";

const EMPTY: CategoryDraft = { title: "", slug: "", description: "", icon: "", audience: "", isActive: true };

export function ResourceCategoriesTab() {
  const { token } = useAdminAuth();
  const { showToast } = useToast();
  const { canManage } = useResourceAccess();

  const [categories, setCategories] = useState<ResourceCategory[] | null>(null);
  const [savedOrder, setSavedOrder] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [notDeployed, setNotDeployed] = useState(false);
  const [isSavingOrder, setIsSavingOrder] = useState(false);

  const [editing, setEditing] = useState<ResourceCategory | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [draft, setDraft] = useState<CategoryDraft>(EMPTY);
  const [slugEdited, setSlugEdited] = useState(false);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<ResourceCategory | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    setError(null);
    try {
      const items = await listResourceCategories(token);
      setCategories(items);
      setSavedOrder(items.map((item) => item.id).join(","));
    } catch (loadError) {
      if (isNotDeployed(loadError)) setNotDeployed(true);
      else setError(describeResourceError(loadError, "Couldn't load categories."));
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const orderDirty = categories !== null && categories.map((item) => item.id).join(",") !== savedOrder;

  const openEditor = (category: ResourceCategory | null) => {
    setEditing(category);
    setDraft(
      category
        ? {
            title: category.title,
            slug: category.slug,
            description: category.description ?? "",
            icon: category.icon ?? "",
            audience: category.audience ?? "",
            isActive: category.isActive,
          }
        : EMPTY,
    );
    setSlugEdited(Boolean(category));
    setDraftError(null);
    setEditorOpen(true);
  };

  const save = async () => {
    if (!token) return;
    if (!draft.title.trim()) {
      setDraftError("Give the category a name.");
      return;
    }
    const slugIssue = slugProblem(draft.slug);
    if (slugIssue) {
      setDraftError(slugIssue);
      return;
    }
    setIsSaving(true);
    try {
      if (editing) {
        const updated = await updateResourceCategory(token, editing.id, draft);
        setCategories((current) => current?.map((item) => (item.id === updated.id ? { ...updated, count: updated.count ?? item.count } : item)) ?? null);
      } else {
        const created = await createResourceCategory(token, draft);
        setCategories((current) => [...(current ?? []), created]);
        setSavedOrder((order) => (order ? `${order},${created.id}` : created.id));
      }
      showToast({ title: editing ? "Category updated" : "Category added", tone: "success" });
      setEditorOpen(false);
    } catch (saveError) {
      setDraftError(describeResourceError(saveError, "Couldn't save the category."));
    } finally {
      setIsSaving(false);
    }
  };

  const toggleActive = async (category: ResourceCategory) => {
    if (!token) return;
    try {
      const updated = await updateResourceCategory(token, category.id, { isActive: !category.isActive });
      setCategories((current) => current?.map((item) => (item.id === updated.id ? { ...updated, count: updated.count ?? item.count } : item)) ?? null);
      showToast({
        title: updated.isActive ? "Category active" : "Category deactivated",
        description: updated.isActive ? undefined : "It no longer appears on the site. Its resources keep it.",
        tone: "success",
      });
    } catch (toggleError) {
      showToast({ title: "That didn't work", description: describeResourceError(toggleError, "Please try again."), tone: "error" });
    }
  };

  const confirmDelete = async () => {
    if (!token || !pendingDelete) return;
    setIsDeleting(true);
    try {
      await deleteResourceCategory(token, pendingDelete.id);
      setCategories((current) => current?.filter((item) => item.id !== pendingDelete.id) ?? null);
      setSavedOrder((order) => order.split(",").filter((id) => id !== pendingDelete.id).join(","));
      showToast({ title: "Category deleted", tone: "success" });
      setPendingDelete(null);
    } catch (deleteError) {
      const inUse = deleteError instanceof ApiError && deleteError.status === 409;
      showToast({
        title: inUse ? "It's still in use" : "Couldn't delete",
        description: inUse
          ? "Resources are filed under this category. Deactivate it instead, or move them first."
          : describeResourceError(deleteError, "Please try again."),
        tone: "error",
      });
      setPendingDelete(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const saveOrder = async () => {
    if (!token || !categories) return;
    setIsSavingOrder(true);
    try {
      await reorderResourceCategories(token, categories.map((item) => item.id));
      setSavedOrder(categories.map((item) => item.id).join(","));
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
        <EmptyState title="Resources isn't switched on for this server yet" description="Categories appear here once the Resources API is deployed." />
      </SectionCard>
    );
  }

  return (
    <SectionCard
      title="Categories"
      description="How the hub is organised. The order here is the order on the site. Deactivate a category to hide it without losing anything."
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
              Add category
            </Button>
          </>
        ) : undefined
      }
    >
      {error ? (
        <ErrorState description={error} onRetry={() => void load()} />
      ) : !categories ? (
        <TableSkeleton rows={5} label="Loading categories…" />
      ) : categories.length === 0 ? (
        <EmptyState
          title="No categories yet"
          description="Add a few broad ones — for example Discover Odos, Shop smarter, Grow your store — so people can browse."
        />
      ) : (
        <SortableList
          items={categories}
          getId={(category) => category.id}
          itemLabel={(category) => category.title}
          disabled={!canManage}
          onChange={setCategories}
          renderItem={(category) => (
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-medium text-ink">{category.title}</p>
                <p className="truncate text-[12.5px] text-textMuted">
                  /{category.slug}
                  {category.audience ? ` · mostly for ${audienceLabel(category.audience).toLowerCase()}` : ""}
                  {category.description ? ` · ${category.description}` : ""}
                </p>
              </div>
              <span className="shrink-0 text-[13px] tabular-nums text-textMuted" title="Resources in this category">
                {category.count ?? "—"} {category.count === 1 ? "resource" : "resources"}
              </span>
              <StatePill
                label={category.isActive ? "Active" : "Inactive"}
                tone={category.isActive ? "success" : "neutral"}
                className="hidden shrink-0 sm:inline-flex"
              />
              {canManage ? (
                <RowMenu
                  label={`Actions for ${category.title}`}
                  items={[
                    { key: "edit", label: "Edit", icon: <Pencil />, onSelect: () => openEditor(category) },
                    {
                      key: "active",
                      label: category.isActive ? "Deactivate" : "Activate",
                      icon: <Power />,
                      onSelect: () => void toggleActive(category),
                    },
                    { key: "delete", label: "Delete", icon: <Trash2 />, tone: "danger", onSelect: () => setPendingDelete(category) },
                  ]}
                />
              ) : null}
            </div>
          )}
        />
      )}

      <Modal
        open={editorOpen}
        title={editing ? "Edit category" : "Add a category"}
        onClose={() => (isSaving ? undefined : setEditorOpen(false))}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setEditorOpen(false)} disabled={isSaving}>
              Cancel
            </Button>
            <Button onClick={() => void save()} isLoading={isSaving}>
              {editing ? "Save changes" : "Add category"}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {draftError ? <p className="text-[13px] text-danger-text">{draftError}</p> : null}
          <FormField label="Name" required>
            <input
              className="app-input"
              value={draft.title}
              placeholder="e.g. Grow your store"
              onChange={(event) => {
                const title = event.target.value;
                setDraft((current) => ({ ...current, title, slug: slugEdited ? current.slug : slugify(title) }));
              }}
            />
          </FormField>
          <FormField label="Web address" required helper="Used in the category's link on the site. Lowercase words and hyphens.">
            <input
              className="app-input font-mono text-[13px]"
              value={draft.slug}
              onChange={(event) => {
                setSlugEdited(true);
                setDraft((current) => ({ ...current, slug: event.target.value.toLowerCase() }));
              }}
            />
          </FormField>
          <FormField label="Description" optional helper="One line shown on the category's page.">
            <textarea
              className="app-textarea"
              rows={2}
              value={draft.description}
              onChange={(event) => setDraft((current) => ({ ...current, description: event.target.value }))}
            />
          </FormField>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Mostly for" optional helper="A hint for recommendations; it doesn't hide anything.">
              <select
                className="app-select"
                value={draft.audience}
                onChange={(event) => setDraft((current) => ({ ...current, audience: event.target.value as CategoryDraft["audience"] }))}
              >
                <option value="">No particular audience</option>
                {AUDIENCE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Icon" optional helper="A Lucide icon name, e.g. compass, store, sparkles.">
              <input
                className="app-input font-mono text-[13px]"
                value={draft.icon}
                placeholder="compass"
                onChange={(event) => setDraft((current) => ({ ...current, icon: event.target.value.trim() }))}
              />
            </FormField>
          </div>
          <div className="flex items-start justify-between gap-4 rounded-card border border-line px-4 py-3">
            <div>
              <p className="text-sm font-medium text-ink">Active</p>
              <p className="mt-0.5 text-[12.5px] text-textMuted">Inactive categories are hidden on the site.</p>
            </div>
            <Toggle checked={draft.isActive} onChange={(isActive) => setDraft((current) => ({ ...current, isActive }))} label="Active" />
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete this category?"
        description={
          pendingDelete
            ? pendingDelete.count
              ? `"${pendingDelete.title}" has ${pendingDelete.count} resource${pendingDelete.count === 1 ? "" : "s"} in it, so it can't be deleted. Deactivate it to hide it instead.`
              : `"${pendingDelete.title}" will be removed. Categories still in use can't be deleted — deactivate those instead.`
            : ""
        }
        confirmLabel={pendingDelete?.count ? "Deactivate instead" : "Delete"}
        confirmVariant={pendingDelete?.count ? "primary" : "danger"}
        isLoading={isDeleting}
        onClose={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete?.count) {
            const target = pendingDelete;
            setPendingDelete(null);
            if (target.isActive) void toggleActive(target);
          } else {
            void confirmDelete();
          }
        }}
      />
    </SectionCard>
  );
}

export default ResourceCategoriesTab;
