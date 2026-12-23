import {
  Archive,
  ArrowUpDown,
  ExternalLink,
  Eye,
  EyeOff,
  Pencil,
  Rocket,
  RotateCcw,
  Star,
  StarOff,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  archiveResource,
  deleteResource,
  describeResourceError,
  isNotDeployed,
  listAllResources,
  listResourceCategories,
  listResources,
  publishResource,
  reorderResources,
  restoreResource,
  unpublishResource,
  updateResource,
} from "@/api/resourcesApi";
import { DirectorySection } from "@/components/directory/DirectorySection";
import type { DirectoryColumn } from "@/components/directory/DirectoryTable";
import { SegmentedTabs } from "@/components/directory/SegmentedTabs";
import { StatePill } from "@/components/directory/StatePill";
import { SortableList } from "@/components/resources/SortableList";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { FilterSelect } from "@/components/ui/FilterSelect";
import { Modal } from "@/components/ui/Modal";
import { RowMenu, type RowMenuItem } from "@/components/ui/RowMenu";
import { SearchInput } from "@/components/ui/SearchInput";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { usePaginatedAdminList } from "@/hooks/usePaginatedAdminList";
import { useResourceAccess } from "@/hooks/useResourceAccess";
import { useToast } from "@/hooks/useToast";
import type { AdminResource, ResourceCategory, ResourceDisplayStatus, ResourceKind } from "@/types/resources";
import type { AdminListParams } from "@/types/pagination";
import { formatDate, formatDateTime } from "@/utils/format";
import { KIND_ICONS } from "@/components/resources/KindPicker";
import {
  KIND_ORDER,
  STATUS_LABELS,
  STATUS_TONES,
  audienceLabel,
  displayStatus,
  kindLabel,
} from "@/utils/resources/resourceMeta";
import { publicResourceUrl } from "@/utils/resources/storefront";

type StatusTab = "all" | ResourceDisplayStatus;

const STATUS_TABS: Array<{ value: StatusTab; label: string }> = [
  { value: "all", label: "All" },
  { value: "published", label: "Published" },
  { value: "scheduled", label: "Scheduled" },
  { value: "draft", label: "Drafts" },
  { value: "archived", label: "Archived" },
];

const PAGE_SIZE = 25;

function useDebounced<T>(value: T, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

function KindIcon({ kind }: { kind: ResourceKind }) {
  const Icon = KIND_ICONS[kind] ?? KIND_ICONS.guide;
  return <Icon className="size-4" strokeWidth={1.75} aria-hidden />;
}

/** Who a resource is for, in a few words. */
function describeAudiences(resource: AdminResource) {
  if (resource.audiences.length === 0 || resource.audiences.includes("everyone")) return "Everyone";
  return resource.audiences.map(audienceLabel).join(", ");
}

export function ResourceLibraryTab() {
  const { token } = useAdminAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { canManage } = useResourceAccess();

  const [statusTab, setStatusTab] = useState<StatusTab>("all");
  const [kind, setKind] = useState<ResourceKind | "">("");
  const [category, setCategory] = useState("");
  const [search, setSearch] = useState("");
  const query = useDebounced(search);
  const [categories, setCategories] = useState<ResourceCategory[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [notDeployed, setNotDeployed] = useState(false);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<AdminResource | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [arrangeOpen, setArrangeOpen] = useState(false);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    listResourceCategories(token)
      .then((items) => {
        if (!cancelled) setCategories(items);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [token]);

  // "Scheduled" is published-with-a-future-date, so the server is asked for
  // published and the split happens on screen.
  const serverStatus = statusTab === "all" ? "" : statusTab === "scheduled" ? "published" : statusTab;

  const loadPage = useCallback(
    async (authToken: string, params: AdminListParams) => {
      try {
        const result = await listResources(authToken, {
          status: serverStatus,
          kind,
          category,
          q: query,
          limit: params.limit,
          offset: params.offset,
        });
        if (!params.offset) setTotal(result.total);
        setNotDeployed(false);
        return result;
      } catch (error) {
        if (isNotDeployed(error)) {
          setNotDeployed(true);
          return { items: [], has_more: false };
        }
        throw new Error(describeResourceError(error, "Unable to load resources."));
      }
    },
    [serverStatus, kind, category, query],
  );

  const list = usePaginatedAdminList<AdminResource>({
    loadPage,
    getId: (resource) => resource.id,
    pageSize: PAGE_SIZE,
    resetKey: `${serverStatus}|${kind}|${category}|${query}`,
  });

  const rows = useMemo(() => {
    if (statusTab !== "published" && statusTab !== "scheduled") return list.items;
    return list.items.filter((resource) => displayStatus(resource.status, resource.publishedAt) === statusTab);
  }, [list.items, statusTab]);

  const runAction = useCallback(
    async (resource: AdminResource, action: () => Promise<AdminResource>, success: string) => {
      setBusyId(resource.id);
      try {
        const updated = await action();
        list.replaceItem(updated);
        showToast({ title: success, tone: "success" });
      } catch (error) {
        showToast({ title: "That didn't work", description: describeResourceError(error, "Please try again."), tone: "error" });
      } finally {
        setBusyId(null);
      }
    },
    [list, showToast],
  );

  const handleDelete = async () => {
    if (!token || !pendingDelete) return;
    setIsDeleting(true);
    try {
      await deleteResource(token, pendingDelete.id);
      list.removeItem(pendingDelete.id);
      setTotal((current) => (current === null ? current : Math.max(0, current - 1)));
      showToast({ title: "Draft deleted", tone: "success" });
      setPendingDelete(null);
    } catch (error) {
      showToast({ title: "Couldn't delete", description: describeResourceError(error, "Please try again."), tone: "error" });
    } finally {
      setIsDeleting(false);
    }
  };

  const menuFor = (resource: AdminResource): RowMenuItem[] => {
    const status = displayStatus(resource.status, resource.publishedAt);
    const items: RowMenuItem[] = [
      { key: "edit", label: canManage ? "Edit" : "Open", icon: <Pencil />, onSelect: () => navigate(`/resources/${resource.id}/edit`) },
      { key: "preview", label: "Preview", icon: <Eye />, onSelect: () => navigate(`/resources/${resource.id}/preview`) },
    ];
    if (status === "published") {
      items.push({
        key: "site",
        label: "Open on site",
        icon: <ExternalLink />,
        onSelect: () => window.open(publicResourceUrl(resource.slug), "_blank", "noopener"),
      });
    }
    if (!canManage || !token) return items;

    if (status === "draft") {
      items.push({
        key: "publish",
        label: "Publish now",
        icon: <Rocket />,
        onSelect: () => void runAction(resource, () => publishResource(token, resource.id), "Published — it's live on the site"),
      });
    }
    if (status === "published" || status === "scheduled") {
      items.push({
        key: "unpublish",
        label: status === "scheduled" ? "Cancel schedule" : "Unpublish",
        icon: <EyeOff />,
        onSelect: () => void runAction(resource, () => unpublishResource(token, resource.id), "Moved back to drafts"),
      });
    }
    if (status !== "archived") {
      items.push({
        key: "feature",
        label: resource.isFeatured ? "Remove from featured" : "Feature it",
        icon: resource.isFeatured ? <StarOff /> : <Star />,
        onSelect: () =>
          void runAction(
            resource,
            () => updateResource(token, resource.id, { is_featured: !resource.isFeatured }),
            resource.isFeatured ? "No longer featured" : "Featured",
          ),
      });
      items.push({
        key: "archive",
        label: "Archive",
        icon: <Archive />,
        onSelect: () => void runAction(resource, () => archiveResource(token, resource.id), "Archived — hidden from the site"),
      });
    } else {
      items.push({
        key: "restore",
        label: "Restore to drafts",
        icon: <RotateCcw />,
        onSelect: () => void runAction(resource, () => restoreResource(token, resource.id), "Restored as a draft"),
      });
    }
    items.push({
      key: "delete",
      label: resource.status === "draft" ? "Delete draft" : "Delete…",
      icon: <Trash2 />,
      tone: "danger",
      onSelect: () => setPendingDelete(resource),
    });
    return items;
  };

  const columns: Array<DirectoryColumn<AdminResource>> = [
    {
      key: "resource",
      header: "Resource",
      className: "min-w-[18rem]",
      render: (resource) => (
        <div className="flex min-w-0 items-center gap-3">
          <div className="h-11 w-16 shrink-0 overflow-hidden rounded-control border border-line bg-surfaceMuted">
            {resource.coverImageUrl || resource.video?.thumbnailUrl ? (
              <img src={resource.coverImageUrl ?? resource.video?.thumbnailUrl ?? ""} alt="" className="size-full object-cover" />
            ) : (
              <div className="flex size-full items-center justify-center text-textSubtle">
                <KindIcon kind={resource.kind} />
              </div>
            )}
          </div>
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 truncate font-medium text-textStrong">
              {resource.isFeatured ? (
                <Star className="size-3.5 shrink-0 fill-warning text-warning" aria-label="Featured" />
              ) : null}
              <span className="truncate">{resource.title || "Untitled"}</span>
            </p>
            <p className="truncate text-xs text-textMuted">/{resource.slug}</p>
          </div>
        </div>
      ),
    },
    {
      key: "kind",
      header: "Type",
      className: "whitespace-nowrap",
      render: (resource) => <span className="text-sm text-textStrong">{kindLabel(resource.kind)}</span>,
    },
    {
      key: "audience",
      header: "For",
      className: "min-w-[9rem]",
      render: (resource) => (
        <div className="min-w-0">
          <p className="truncate text-sm text-textStrong">{describeAudiences(resource)}</p>
          {resource.isMembersOnly ? <p className="text-xs text-textMuted">Members only</p> : null}
        </div>
      ),
    },
    {
      key: "category",
      header: "Category",
      className: "min-w-[8rem]",
      render: (resource) => (
        <span className="text-sm text-textStrong">{resource.category?.title ?? <span className="text-textMuted">—</span>}</span>
      ),
    },
    {
      key: "status",
      header: "Status",
      className: "min-w-[8rem]",
      render: (resource) => {
        const status = displayStatus(resource.status, resource.publishedAt);
        return (
          <div>
            <StatePill label={STATUS_LABELS[status]} tone={STATUS_TONES[status]} />
            {status === "scheduled" && resource.publishedAt ? (
              <p className="text-xs text-textMuted">{formatDateTime(resource.publishedAt)}</p>
            ) : null}
          </div>
        );
      },
    },
    {
      key: "views",
      header: "Views",
      className: "whitespace-nowrap text-right tabular-nums",
      render: (resource) => <span className="text-sm text-textStrong">{resource.stats.views.toLocaleString()}</span>,
    },
    {
      key: "updated",
      header: "Updated",
      className: "whitespace-nowrap",
      render: (resource) => (
        <span className="text-sm text-textMuted">{resource.updatedAt ? formatDate(resource.updatedAt) : "—"}</span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      className: "w-[3.5rem] text-right",
      render: (resource) => (
        <div className="flex justify-end">
          {busyId === resource.id ? (
            <span className="size-4 animate-spin rounded-full border-2 border-lineStrong border-t-ink2" role="status" aria-label="Working" />
          ) : (
            <RowMenu items={menuFor(resource)} label={`Actions for ${resource.title}`} />
          )}
        </div>
      ),
    },
  ];

  if (notDeployed) {
    return (
      <section className="rounded-card border border-line bg-surface">
        <EmptyState
          title="Resources isn't switched on for this server yet"
          description="The Resources API isn't available on the backend this admin is connected to. Once it's deployed, the library, homepage and analytics fill in here. Guided videos keep working in their tab."
        />
      </section>
    );
  }

  const filtered = Boolean(query || kind || category || statusTab !== "all");

  return (
    <>
      <DirectorySection
        cardTitle="Library"
        count={statusTab === "published" || statusTab === "scheduled" ? rows.length : (total ?? rows.length)}
        listSummary="Open a row to edit it. Arrange order sets the manual order the site uses for ties and hand-sorted lists."
        cardAction={
          canManage ? (
            <Button variant="secondary" leftIcon={<ArrowUpDown className="size-4" />} onClick={() => setArrangeOpen(true)}>
              Arrange order
            </Button>
          ) : undefined
        }
        tabs={
          <SegmentedTabs
            tabs={STATUS_TABS}
            value={statusTab}
            onChange={setStatusTab}
            ariaLabel="Filter by status"
          />
        }
        search={
          <SearchInput value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search title, tags, feature…" />
        }
        filters={
          <>
            <FilterSelect
              aria-label="Type"
              value={kind}
              onChange={(event) => setKind(event.target.value as ResourceKind | "")}
              options={[{ label: "All types", value: "" }, ...KIND_ORDER.map((value) => ({ label: kindLabel(value), value }))]}
            />
            <FilterSelect
              aria-label="Category"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              options={[
                { label: "All categories", value: "" },
                ...categories.map((entry) => ({ label: entry.title, value: entry.slug || entry.id })),
              ]}
            />
          </>
        }
        columns={columns}
        data={rows}
        keyExtractor={(resource) => resource.id}
        onRowClick={(resource) => navigate(`/resources/${resource.id}/edit`)}
        isLoading={list.isLoading}
        error={list.error}
        onRetry={() => void list.refresh()}
        emptyTitle={filtered ? "Nothing matches" : "No resources yet"}
        emptyDescription={
          filtered
            ? "Try another search, or clear the type, category and status filters."
            : canManage
              ? "Create the first one with New resource, or publish a guided video from the Guided videos tab."
              : "Nothing has been added yet."
        }
        pagination={{
          page: list.page,
          pageSize: PAGE_SIZE,
          onPageChange: list.goToPage,
          hasMore: list.hasMore,
          isLoadingPage: list.isLoadingPage,
          loadedLabel: `${list.items.length} loaded`,
        }}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title={pendingDelete?.status === "draft" ? "Delete this draft?" : "Only drafts can be deleted"}
        description={
          pendingDelete?.status === "draft"
            ? `"${pendingDelete.title}" will be removed for good. This can't be undone.`
            : pendingDelete
              ? `"${pendingDelete.title}" has been published before, so links to it may exist. ${
                  pendingDelete.status === "archived"
                    ? "It is already archived and hidden from the site."
                    : "Archive it instead — it disappears from the site but keeps its history and can be restored."
                }`
              : ""
        }
        confirmLabel={pendingDelete?.status === "draft" ? "Delete draft" : pendingDelete?.status === "archived" ? "OK" : "Archive instead"}
        confirmVariant={pendingDelete?.status === "draft" ? "danger" : "primary"}
        isLoading={isDeleting}
        onClose={() => setPendingDelete(null)}
        onConfirm={() => {
          if (!pendingDelete || !token) return;
          if (pendingDelete.status === "draft") {
            void handleDelete();
          } else if (pendingDelete.status === "archived") {
            setPendingDelete(null);
          } else {
            const target = pendingDelete;
            setPendingDelete(null);
            void runAction(target, () => archiveResource(token, target.id), "Archived — hidden from the site");
          }
        }}
      />

      {arrangeOpen ? (
        <ArrangeOrderModal
          onClose={() => setArrangeOpen(false)}
          onSaved={() => {
            setArrangeOpen(false);
            void list.refresh();
          }}
        />
      ) : null}
    </>
  );
}

/**
 * The library's manual order (sort_order), arranged over everything that is
 * not archived — so the whole order is visible at once, not one page of it.
 */
function ArrangeOrderModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { token } = useAdminAuth();
  const { showToast } = useToast();
  const [items, setItems] = useState<AdminResource[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    listAllResources(token)
      .then((all) => {
        if (cancelled) return;
        setItems(all.filter((resource) => resource.status !== "archived").sort((a, b) => a.sortOrder - b.sortOrder));
      })
      .catch((loadError) => {
        if (!cancelled) setError(describeResourceError(loadError, "Couldn't load the library."));
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const save = async () => {
    if (!token || !items) return;
    setIsSaving(true);
    try {
      await reorderResources(token, items.map((resource) => resource.id));
      showToast({ title: "Order saved", tone: "success" });
      onSaved();
    } catch (saveError) {
      showToast({ title: "Couldn't save the order", description: describeResourceError(saveError, "Please try again."), tone: "error" });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      open
      size="lg"
      title="Arrange the library"
      description="Drag, or use the arrows. Where the site lists resources by your order — and as the tie-break elsewhere — higher comes first."
      onClose={() => (isSaving ? undefined : onClose())}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button onClick={() => void save()} isLoading={isSaving} disabled={!dirty || !items}>
            Save order
          </Button>
        </div>
      }
    >
      {error ? (
        <p className="text-sm text-danger-text">{error}</p>
      ) : !items ? (
        <p className="text-sm text-textMuted">Loading…</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-textMuted">Nothing to arrange yet.</p>
      ) : (
        <SortableList
          items={items}
          getId={(resource) => resource.id}
          itemLabel={(resource) => resource.title}
          onChange={(next) => {
            setItems(next);
            setDirty(true);
          }}
          renderItem={(resource) => {
            const status = displayStatus(resource.status, resource.publishedAt);
            return (
              <div className="flex items-center gap-3">
                <p className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-ink">{resource.title}</p>
                <span className="hidden shrink-0 text-[12.5px] text-textMuted sm:inline">{kindLabel(resource.kind)}</span>
                <StatePill label={STATUS_LABELS[status]} tone={STATUS_TONES[status]} className="shrink-0" />
              </div>
            );
          }}
        />
      )}
    </Modal>
  );
}
