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
  // Mirrors backend/core/seed.py#L242-L244: ROLE_ADMIN includes all seeded permissions
  // EXCEPT `break_glass:request`; only `is_superuser === true` holds wildcard bypass.
  ROLE_ADMIN: [
    "patients:read",
    "patients:write",
    "patients:delete",
    "mdm:read",
    "mdm:write",
    "mdm:delete",
    "opd:read",
    "opd:write",
    "opd:cancel",
    "adt:read",
    "adt:write",
    "adt:discharge",
    "wards:read",
    "wards:write",
    "wards:delete",
    "diagnostics:read",
    "diagnostics:write",
    "diagnostics:verify",
    "pharmacy:read",
    "pharmacy:write",
    "pharmacy:void",
    "billing:read",
    "billing:write",
    "billing:reverse",
    "config:write",
    "iam:read",
    "iam:write",
    "iam:delete",
    "procurement:read",
    "procurement:write",
    "procurement:approve",
    "ambulance:read",
    "ambulance:write",
    "dietary:read",
    "dietary:write",
    "cssd:read",
    "cssd:write",
    "mortuary:read",
    "mortuary:write",
    "privacy:read",
    "privacy:write",
    "privacy:approve",
    "hr:read",
    "hr:write",
    "hr:approve",
    "hr:payroll",
    "payroll:read",
    "admin:write",
    "analytics:read",
    "auditor:read",
    "billing:pay",
    "billing:void",
    "clinical:read",
    "clinical:write",
    "emr:read",
    "emr:write",
    "executive_bi:read",
    "finance:approve",
    "finance:pay",
    "finance:write",
    "insurance:read",
    "insurance:write",
    "integrations:read",
    "integrations:write",
    "ipd:read",
    "ipd:write",
    "nursing:read",
    "nursing:write",
    "pharmacy:dispense",
    "service_ops:read",
    "service_ops:write",
    "surgery:write",
    "system:admin",
    "system:execute",
  ],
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

  const effective = new Set();

  if (Array.isArray(user.permissions)) {
    for (const p of user.permissions) {
      if (typeof p === "string" && p.trim()) effective.add(p.trim());
    }
  }

  for (const role of user.roles || []) {
    if (Array.isArray(role?.permissions) && role.permissions.length > 0) {
      for (const perm of role.permissions) {
        if (perm?.code) effective.add(String(perm.code).trim());
      }
      continue;
    }

    // Per-role fallback strictly from verified `backend/core/seed.py` assignments
    // when `/api/auth/me` omits permission arrays on a role.
    const roleCode = (role?.code || "").trim().toUpperCase();
    const fallbackPerms = SEEDED_ROLE_FALLBACK_PERMISSIONS[roleCode];
    if (fallbackPerms) {
      for (const permCode of fallbackPerms) effective.add(permCode);
    }
  }

  return effective;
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
