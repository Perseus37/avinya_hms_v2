/**
 * Backend-aligned role & permission resolver.
 *
 * Strictly maps only the seeded role codes verified in `backend/core/seed.py`:
 *   ROLE_ADMIN, ROLE_DOCTOR, ROLE_NURSE, ROLE_PHARMACIST, ROLE_BILLING, ROLE_AUDITOR_READONLY
 * Unseeded/custom role strings fail closed unless `/api/auth/me` explicitly supplies
 * verified `resource:action` permission codes.
 */

export const SEEDED_BACKEND_ROLES = Object.freeze([
  "ROLE_ADMIN",
  "ROLE_DOCTOR",
  "ROLE_NURSE",
  "ROLE_PHARMACIST",
  "ROLE_BILLING",
  "ROLE_AUDITOR_READONLY",
]);

/**
 * Fallback permission matrix mirrored from `backend/core/seed.py` ONLY when
 * `UserMeResponse` omits role-attached permission lists. Backend enforcement remains authoritative.
 */
export const SEEDED_ROLE_FALLBACK_PERMISSIONS = Object.freeze({
  ROLE_DOCTOR: [
    "patients:read",
    "patients:write",
    "mdm:read",
    "opd:read",
    "opd:write",
    "adt:read",
    "adt:write",
    "adt:discharge",
    "wards:read",
    "diagnostics:read",
    "diagnostics:write",
    "pharmacy:read",
    "pharmacy:write",
    "break_glass:request",
  ],
  ROLE_NURSE: [
    "patients:read",
    "wards:read",
    "wards:write",
    "adt:read",
    "adt:write",
    "break_glass:request",
  ],
  ROLE_PHARMACIST: [
    "patients:read",
    "pharmacy:read",
    "pharmacy:write",
    "pharmacy:void",
    "procurement:read",
    "procurement:write",
  ],
  ROLE_BILLING: [
    "patients:read",
    "billing:read",
    "billing:write",
    "procurement:approve",
  ],
  ROLE_AUDITOR_READONLY: [
    "patients:read",
    "mdm:read",
    "opd:read",
    "adt:read",
    "wards:read",
    "diagnostics:read",
    "pharmacy:read",
    "billing:read",
    "iam:read",
    "procurement:read",
    "ambulance:read",
    "dietary:read",
    "cssd:read",
    "mortuary:read",
    "privacy:read",
    "hr:read",
    "analytics:read",
    "auditor:read",
    "clinical:read",
    "emr:read",
    "executive_bi:read",
    "insurance:read",
    "integrations:read",
    "ipd:read",
    "nursing:read",
    "service_ops:read",
  ],
});

export function resolveSeededRoleKey(user) {
  if (!user) return "RESTRICTED";
  if (user.is_superuser) return "ROLE_ADMIN";

  const roleCodes = new Set(
    (user.roles || []).map((r) => (r?.code || "").trim().toUpperCase())
  );

  for (const seeded of SEEDED_BACKEND_ROLES) {
    if (roleCodes.has(seeded)) return seeded;
  }
  return "RESTRICTED";
}

export function extractEffectivePermissions(user) {
  if (!user) return new Set();
  if (user.is_superuser) return new Set(["*"]);

  const explicit = new Set();
  if (Array.isArray(user.permissions)) {
    for (const p of user.permissions) {
      if (typeof p === "string" && p.trim()) explicit.add(p.trim());
    }
  }
  for (const role of user.roles || []) {
    if (Array.isArray(role?.permissions)) {
      for (const perm of role.permissions) {
        if (perm?.code) explicit.add(String(perm.code).trim());
      }
    }
  }

  if (explicit.size > 0) {
    return explicit;
  }

  // Fallback strictly from verified `backend/core/seed.py` assignments.
  const roleCodes = (user.roles || []).map((r) => (r?.code || "").trim().toUpperCase());
  if (roleCodes.includes("ROLE_ADMIN")) {
    return new Set(["*"]);
  }

  const derived = new Set();
  for (const code of roleCodes) {
    const perms = SEEDED_ROLE_FALLBACK_PERMISSIONS[code];
    if (perms) {
      for (const p of perms) derived.add(p);
    }
  }
  return derived;
}

export function hasAnyPermission(user, requiredCodes) {
  const effective = extractEffectivePermissions(user);
  if (effective.has("*")) return true;
  return (requiredCodes || []).some((code) => effective.has(code));
}

export function isReadOnlyAuditor(user) {
  if (!user || user.is_superuser) return false;
  const codes = (user.roles || []).map((r) => (r?.code || "").trim().toUpperCase());
  return codes.length === 1 && codes[0] === "ROLE_AUDITOR_READONLY";
}
