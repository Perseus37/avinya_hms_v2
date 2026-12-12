export interface PermissionUserInput {
  is_superuser?: boolean;
  permissions?: string[];
  roles?: Array<{
    code?: string;
    permissions?: Array<{ code?: string }>;
  }>;
}

export declare const SEEDED_BACKEND_ROLES: readonly string[];

export declare function resolveSeededRoleKey(
  user: PermissionUserInput | null | undefined
): string;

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
