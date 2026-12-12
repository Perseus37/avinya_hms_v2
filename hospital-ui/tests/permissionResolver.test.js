import test from "node:test";
import assert from "node:assert/strict";
import {
  extractEffectivePermissions,
  hasAnyPermission,
  isReadOnlyAuditor,
  resolveSeededRoleKey,
} from "../src/core/auth/permissionResolver.js";

test("resolves verified seeded backend roles accurately and fails closed otherwise", () => {
  assert.equal(resolveSeededRoleKey({ is_superuser: false, roles: [{ code: "ROLE_ADMIN" }] }), "ROLE_ADMIN");
  assert.equal(resolveSeededRoleKey({ is_superuser: false, roles: [{ code: "ROLE_DOCTOR" }] }), "ROLE_DOCTOR");
  assert.equal(resolveSeededRoleKey({ is_superuser: false, roles: [{ code: "ROLE_NURSE" }] }), "ROLE_NURSE");
  assert.equal(resolveSeededRoleKey({ is_superuser: false, roles: [{ code: "ROLE_PHARMACIST" }] }), "ROLE_PHARMACIST");
  assert.equal(resolveSeededRoleKey({ is_superuser: false, roles: [{ code: "ROLE_BILLING" }] }), "ROLE_BILLING");
  assert.equal(
    resolveSeededRoleKey({ is_superuser: false, roles: [{ code: "ROLE_AUDITOR_READONLY" }] }),
    "ROLE_AUDITOR_READONLY"
  );

  // Unseeded roles must NOT be elevated or guessed
  assert.equal(resolveSeededRoleKey({ is_superuser: false, roles: [{ code: "ROLE_LAB_TECH" }] }), "RESTRICTED");
  assert.equal(resolveSeededRoleKey({ is_superuser: false, roles: [{ code: "CUSTOM_ADMIN" }] }), "RESTRICTED");
  assert.equal(resolveSeededRoleKey(null), "RESTRICTED");
});

test("prefers explicit backend permission codes over role fallback when provided", () => {
  const customLabUser = {
    is_superuser: false,
    roles: [{ code: "ROLE_LAB_TECH" }],
    permissions: ["diagnostics:read", "diagnostics:write"],
  };
  assert.equal(hasAnyPermission(customLabUser, ["diagnostics:write"]), true);
  assert.equal(hasAnyPermission(customLabUser, ["diagnostics:verify"]), false);
  assert.equal(hasAnyPermission(customLabUser, ["billing:write"]), false);
});

test("enforces read-only auditor and mirrors backend seed fallback accurately", () => {
  const auditor = { is_superuser: false, roles: [{ code: "ROLE_AUDITOR_READONLY" }] };
  assert.equal(isReadOnlyAuditor(auditor), true);
  assert.equal(hasAnyPermission(auditor, ["billing:read"]), true);
  assert.equal(hasAnyPermission(auditor, ["billing:write"]), false);
  assert.equal(extractEffectivePermissions(auditor).has("payroll:read"), false);
});

test("excludes break_glass:request from non-superuser ROLE_ADMIN matching seed.py", () => {
  const nonSuperAdmin = { is_superuser: false, roles: [{ code: "ROLE_ADMIN" }] };
  assert.equal(hasAnyPermission(nonSuperAdmin, ["admin:write"]), true);
  assert.equal(hasAnyPermission(nonSuperAdmin, ["patients:write"]), true);
  assert.equal(hasAnyPermission(nonSuperAdmin, ["break_glass:request"]), false);

  const superAdmin = { is_superuser: true, roles: [{ code: "ROLE_ADMIN" }] };
  assert.equal(hasAnyPermission(superAdmin, ["break_glass:request"]), true);
});

test("merges per-role explicit permissions with seeded fallback for other assigned roles", () => {
  const hybridUser = {
    is_superuser: false,
    roles: [
      { code: "ROLE_DOCTOR" },
      { code: "CUSTOM_LAB_ASSIST", permissions: [{ code: "diagnostics:verify" }] },
    ],
  };
  assert.equal(hasAnyPermission(hybridUser, ["opd:write"]), true);
  assert.equal(hasAnyPermission(hybridUser, ["diagnostics:verify"]), true);
  assert.equal(hasAnyPermission(hybridUser, ["billing:write"]), false);
});
