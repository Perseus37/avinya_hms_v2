/**
 * Authoritative backend-aligned permission resolver.
 *
 * Security rule:
 * - Frontend code NEVER grants or infers permissions from role names (`role.code`),
 *   even if those role names match default system seeds.
 * - Effective privileges come strictly from backend-supplied `permissions[]`
 *   (or `user.is_superuser === true` for wildcard bypass).
 * - Missing (`DEP-01`) or malformed permission payloads fail closed cleanly.
 */

export const SEEDED_BACKEND_ROLES = Object.freeze([
  "ROLE_ADMIN",
  "ROLE_DOCTOR",
  "ROLE_NURSE",
  "ROLE_PHARMACIST",
  "ROLE_BILLING",
  "ROLE_AUDITOR_READONLY",
]);

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function addValidPermissionCodes(target, entries) {
  for (const entry of entries) {
    let rawCode = null;
    if (typeof entry === "string") {
      rawCode = entry;
    } else if (isPlainObject(entry) && typeof entry.code === "string") {
      rawCode = entry.code;
    } else {
      return false;
    }
    const normalized = rawCode.trim();
    // Never accept wildcard "*" from permission arrays; wildcard is superuser-only.
    if (!normalized || normalized === "*") {
      if (normalized === "*") return false;
      continue;
    }
    target.add(normalized);
  }
  return true;
}

function evaluateAuthorization(user) {
  if (!isPlainObject(user)) {
    return { authoritative: false, permissions: new Set() };
  }

  if (user.is_superuser === true) {
    return { authoritative: true, permissions: new Set(["*"]) };
  }

  const effective = new Set();
  let hasTopLevelPerms = false;
  let hasRolePerms = false;

  if (user.permissions !== undefined) {
    if (!Array.isArray(user.permissions) || !addValidPermissionCodes(effective, user.permissions)) {
      return { authoritative: false, permissions: new Set() };
    }
    hasTopLevelPerms = true;
  }

  if (user.roles !== undefined) {
    if (!Array.isArray(user.roles)) {
      return { authoritative: false, permissions: new Set() };
    }
    for (const role of user.roles) {
      if (!isPlainObject(role)) {
        return { authoritative: false, permissions: new Set() };
      }
      if (role.permissions !== undefined) {
        if (!Array.isArray(role.permissions) || !addValidPermissionCodes(effective, role.permissions)) {
          return { authoritative: false, permissions: new Set() };
        }
        hasRolePerms = true;
      }
    }
  }

  const authoritative = hasTopLevelPerms || hasRolePerms;
  if (!authoritative) {
    return { authoritative: false, permissions: new Set() };
  }

  return { authoritative: true, permissions: effective };
}

/**
 * Display-only helper resolving known seeded backend role labels (`ROLE_*`).
 * Does NOT grant any authorization capabilities.
 */
export function resolveSeededRoleKey(user) {
  if (!isPlainObject(user)) return "RESTRICTED";
  if (user.is_superuser === true) return "ROLE_ADMIN";
  if (!Array.isArray(user.roles)) return "RESTRICTED";

  const roleCodes = new Set(
    user.roles.map((r) => (isPlainObject(r) && typeof r.code === "string" ? r.code.trim().toUpperCase() : ""))
  );

  for (const seeded of SEEDED_BACKEND_ROLES) {
    if (roleCodes.has(seeded)) return seeded;
  }
  return "RESTRICTED";
}

/**
 * Returns true only when backend response includes explicit authorization truth:
 * verified `is_superuser === true` OR well-formed `permissions[]` on user/roles.
 * Returns false when `/api/auth/me` omits permissions (`DEP-01`) or sends malformed data.
 */
export function hasAuthoritativePermissions(user) {
  return evaluateAuthorization(user).authoritative;
}

export function extractEffectivePermissions(user) {
  return evaluateAuthorization(user).permissions;
}

export function hasAnyPermission(user, requiredCodes) {
  if (!Array.isArray(requiredCodes) || requiredCodes.length === 0) {
    return false;
  }
  const { authoritative, permissions } = evaluateAuthorization(user);
  if (!authoritative) return false;
  if (permissions.has("*")) return true;
  return requiredCodes.some(
    (code) => typeof code === "string" && code.trim() !== "" && code.trim() !== "*" && permissions.has(code.trim())
  );
}

export function isReadOnlyAuditor(user) {
  if (!isPlainObject(user) || user.is_superuser === true || !Array.isArray(user.roles)) {
    return false;
  }
  const codes = user.roles.map((r) =>
    isPlainObject(r) && typeof r.code === "string" ? r.code.trim().toUpperCase() : ""
  );
  return codes.length === 1 && codes[0] === "ROLE_AUDITOR_READONLY";
}
