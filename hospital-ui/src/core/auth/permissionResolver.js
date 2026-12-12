/**
 * Authoritative backend-aligned permission resolver.
 *
 * Security invariants:
 * - Frontend code NEVER infers permissions from role names (`role.code`).
 * - Nested `role.permissions[]` are completely ignored to prevent permission
 *   inflation or revocation bypass.
 * - Non-superuser permissions come strictly from top-level `user.permissions[]`.
 * - Wildcard permission `"*"` is granted ONLY when `user.is_superuser === true`.
 * - Missing (`DEP-01`), malformed, or empty permission sets fail closed.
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

function parseTopLevelPermissions(entries) {
  const effective = new Set();
  for (const entry of entries) {
    let rawCode = null;
    if (typeof entry === "string") {
      rawCode = entry;
    } else if (isPlainObject(entry) && typeof entry.code === "string") {
      rawCode = entry.code;
    } else {
      return null;
    }
    const normalized = rawCode.trim();
    // Wildcard "*" is forbidden in non-superuser arrays.
    if (normalized === "*") {
      return null;
    }
    if (normalized) {
      effective.add(normalized);
    }
  }
  return effective;
}

function evaluateAuthorization(user) {
  if (!isPlainObject(user)) {
    return { authoritative: false, permissions: new Set() };
  }

  if (user.is_superuser === true) {
    return { authoritative: true, permissions: new Set(["*"]) };
  }

  // Strictly require top-level `user.permissions[]`; ignore nested `role.permissions[]`.
  if (!Array.isArray(user.permissions)) {
    return { authoritative: false, permissions: new Set() };
  }

  const parsed = parseTopLevelPermissions(user.permissions);
  if (parsed === null) {
    return { authoritative: false, permissions: new Set() };
  }

  return { authoritative: true, permissions: parsed };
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
 * verified `user.is_superuser === true` OR well-formed top-level `user.permissions[]`.
 * Nested `role.permissions[]` is never accepted as authoritative.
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
  if (permissions.size === 0) return false;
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
