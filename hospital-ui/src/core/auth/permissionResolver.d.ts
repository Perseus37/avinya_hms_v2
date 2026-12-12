export interface PermissionUserInput {
  is_superuser?: boolean;
  permissions?: Array<string | { code?: string }>;
  roles?: Array<{
    code?: string;
    /** Nested role permissions are ignored for authorization; included only for raw API shape compatibility. */
    permissions?: Array<string | { code?: string }>;
  }>;
}

export declare const SEEDED_BACKEND_ROLES: readonly string[];

export declare function resolveSeededRoleKey(
  user: PermissionUserInput | null | undefined
): string;

export declare function hasAuthoritativePermissions(
  user: PermissionUserInput | null | undefined
): boolean;

export declare function extractEffectivePermissions(
  user: PermissionUserInput | null | undefined
): Set<string>;

export declare function hasAnyPermission(
  user: PermissionUserInput | null | undefined,
  requiredCodes: string[]
): boolean;

export declare function isReadOnlyAuditor(
  user: PermissionUserInput | null | undefined
): boolean;
