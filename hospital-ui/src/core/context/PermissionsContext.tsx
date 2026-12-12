import React, { createContext, useCallback, useContext, useMemo } from "react";
import { useAuth } from "./AuthContext";
import {
  extractEffectivePermissions,
  hasAnyPermission as resolverHasAnyPermission,
  hasAuthoritativePermissions,
  isReadOnlyAuditor as resolverIsReadOnlyAuditor,
  resolveSeededRoleKey,
} from "../auth/permissionResolver.js";

/**
 * Backend-authoritative authorization context.
 *
 * Security boundaries:
 * - Consumes ONLY top-level backend `user.permissions[]` (or strict `is_superuser === true`).
 * - Ignores role names and nested `role.permissions[]` for access control.
 * - Fails closed when permissions are missing, null, malformed, or empty.
 */
interface PermissionsContextType {
  isAuthoritative: boolean;
  isSuperuser: boolean;
  isReadOnlyAuditor: boolean;
  effectivePermissions: ReadonlySet<string>;
  displayRoleLabel: string;
  hasPermission: (permission: string) => boolean;
  hasAnyPermission: (permissions: string[]) => boolean;
  hasAllPermissions: (permissions: string[]) => boolean;
}

const PermissionsContext = createContext<PermissionsContextType | undefined>(undefined);

export const PermissionsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();

  const isAuthoritative = useMemo(() => hasAuthoritativePermissions(user), [user]);
  const isSuperuser = user?.is_superuser === true;
  const effectivePermissions = useMemo(() => extractEffectivePermissions(user), [user]);
  const isReadOnlyAuditor = useMemo(() => resolverIsReadOnlyAuditor(user), [user]);

  const displayRoleLabel = useMemo(() => {
    if (!user) return "Signed Out";
    if (user.is_superuser === true) return "Superuser Administrator";
    const primaryRoleName = user.roles?.find((r) => typeof r?.name === "string" && r.name.trim())?.name?.trim();
    if (primaryRoleName) return primaryRoleName;
    const seededKey = resolveSeededRoleKey(user);
    return seededKey === "RESTRICTED" ? "Custom / Unassigned Role" : seededKey;
  }, [user]);

  const hasPermission = useCallback(
    (permission: string) => resolverHasAnyPermission(user, [permission]),
    [user]
  );

  const hasAnyPermission = useCallback(
    (permissions: string[]) => resolverHasAnyPermission(user, permissions),
    [user]
  );

  const hasAllPermissions = useCallback(
    (permissions: string[]) => {
      if (!Array.isArray(permissions) || permissions.length === 0) return false;
      return permissions.every((code) => resolverHasAnyPermission(user, [code]));
    },
    [user]
  );

  const value = useMemo<PermissionsContextType>(
    () => ({
      isAuthoritative,
      isSuperuser,
      isReadOnlyAuditor,
      effectivePermissions,
      displayRoleLabel,
      hasPermission,
      hasAnyPermission,
      hasAllPermissions,
    }),
    [
      isAuthoritative,
      isSuperuser,
      isReadOnlyAuditor,
      effectivePermissions,
      displayRoleLabel,
      hasPermission,
      hasAnyPermission,
      hasAllPermissions,
    ]
  );

  return <PermissionsContext.Provider value={value}>{children}</PermissionsContext.Provider>;
};

export const usePermissions = (): PermissionsContextType => {
  const context = useContext(PermissionsContext);
  if (!context) {
    throw new Error("usePermissions must be used within a PermissionsProvider");
  }
  return context;
};
