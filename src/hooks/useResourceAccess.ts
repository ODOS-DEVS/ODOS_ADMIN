import { useAdminPermissions } from "@/hooks/useAdminPermissions";

/**
 * What the signed-in admin may do in the Resources hub.
 *
 * `canView` follows the resources module (resources.view); `canManage` the
 * resources.manage action. Guided videos keep their own guides permissions,
 * so the tab stays usable for roles that had it before Resources existed.
 */
export function useResourceAccess() {
  const permissions = useAdminPermissions();
  const manageDenied = permissions.deniedReason("resourcesManage");
  const guidesDenied = permissions.deniedReason("guidesManage");
  return {
    canView: permissions.canAccess("resources"),
    canManage: manageDenied === null,
    manageDenied,
    canViewGuides: permissions.canAccess("guides"),
    canManageGuides: guidesDenied === null,
    isLoadingPermissions: permissions.isLoadingPermissions,
  };
}
