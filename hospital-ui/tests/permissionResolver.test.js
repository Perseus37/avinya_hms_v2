import test from "node:test";
import assert from "node:assert/strict";
import {
  extractEffectivePermissions,
  hasAnyPermission,
  hasAuthoritativePermissions,
  isReadOnlyAuditor,
  resolveSeededRoleKey,
} from "../src/core/auth/permissionResolver.js";

test("never grants permissions from role names when backend permissions[] are absent (DEP-01)", () => {
  const seededRolesWithoutPermissions = [
    "ROLE_ADMIN",
    "ROLE_DOCTOR",
    "ROLE_NURSE",
    "ROLE_PHARMACIST",
    "ROLE_BILLING",
    "ROLE_AUDITOR_READONLY",
    "ROLE_LAB_TECH",
    "CUSTOM_ADMIN",
  ];

  for (const code of seededRolesWithoutPermissions) {
    const user = { is_superuser: false, roles: [{ code }] };
    assert.equal(hasAuthoritativePermissions(user), false, `${code} must report non-authoritative`);
    assert.equal(extractEffectivePermissions(user).size, 0, `${code} must grant 0 permissions`);
    assert.equal(hasAnyPermission(user, ["patients:read"]), false);
    assert.equal(hasAnyPermission(user, ["admin:write"]), false);
  }
});

test("resolveSeededRoleKey provides display label only without granting access", () => {
  const nonSuperAdmin = { is_superuser: false, roles: [{ code: "ROLE_ADMIN" }] };
  assert.equal(resolveSeededRoleKey(nonSuperAdmin), "ROLE_ADMIN");
  assert.equal(hasAnyPermission(nonSuperAdmin, ["admin:write"]), false);
  assert.equal(resolveSeededRoleKey({ is_superuser: false, roles: [{ code: "ROLE_LAB_TECH" }] }), "RESTRICTED");
});

test("uses authoritative backend top-level and nested role permissions[] cleanly", () => {
  const doctorWithTopLevel = {
    is_superuser: false,
    roles: [{ code: "ROLE_ADMIN" }],
    permissions: ["patients:read", "opd:write"],
  };
  assert.equal(hasAuthoritativePermissions(doctorWithTopLevel), true);
  assert.equal(hasAnyPermission(doctorWithTopLevel, ["opd:write"]), true);
  assert.equal(hasAnyPermission(doctorWithTopLevel, ["iam:write"]), false);
  assert.equal(hasAnyPermission(doctorWithTopLevel, ["break_glass:request"]), false);

  const nestedRoleUser = {
    is_superuser: false,
    roles: [
      { code: "ROLE_DOCTOR", permissions: [{ code: "clinical:read" }] },
      { code: "CUSTOM_LAB", permissions: [{ code: "diagnostics:write" }] },
    ],
  };
  assert.equal(hasAuthoritativePermissions(nestedRoleUser), true);
  assert.equal(hasAnyPermission(nestedRoleUser, ["clinical:read"]), true);
  assert.equal(hasAnyPermission(nestedRoleUser, ["diagnostics:write"]), true);
  assert.equal(hasAnyPermission(nestedRoleUser, ["billing:write"]), false);
});

test("treats explicit empty permissions[] as authoritative zero-permission denial", () => {
  const strippedAdmin = {
    is_superuser: false,
    roles: [{ code: "ROLE_ADMIN", permissions: [] }],
  };
  assert.equal(hasAuthoritativePermissions(strippedAdmin), true);
  assert.equal(extractEffectivePermissions(strippedAdmin).size, 0);
  assert.equal(hasAnyPermission(strippedAdmin, ["patients:read"]), false);

  const strippedTopLevel = {
    is_superuser: false,
    roles: [{ code: "ROLE_DOCTOR" }],
    permissions: [],
  };
  assert.equal(hasAuthoritativePermissions(strippedTopLevel), true);
  assert.equal(extractEffectivePermissions(strippedTopLevel).size, 0);
});

test("grants wildcard strictly to verified boolean is_superuser === true", () => {
  const superUser = { is_superuser: true, roles: [] };
  assert.equal(hasAuthoritativePermissions(superUser), true);
  assert.deepEqual([...extractEffectivePermissions(superUser)], ["*"]);
  assert.equal(hasAnyPermission(superUser, ["break_glass:request"]), true);
  assert.equal(hasAnyPermission(superUser, ["iam:write"]), true);

  // Truthy non-boolean values must never receive superuser wildcard
  const spoofed = { is_superuser: "true", roles: [{ code: "ROLE_ADMIN" }] };
  assert.equal(hasAuthoritativePermissions(spoofed), false);
  assert.equal(extractEffectivePermissions(spoofed).size, 0);
  assert.equal(hasAnyPermission(spoofed, ["patients:read"]), false);

  // Non-superusers cannot escalate via "*" inside permissions[]
  const wildcardInArray = { is_superuser: false, permissions: ["patients:read", "*"] };
  assert.equal(hasAuthoritativePermissions(wildcardInArray), false);
  assert.equal(extractEffectivePermissions(wildcardInArray).size, 0);
  assert.equal(hasAnyPermission(wildcardInArray, ["patients:read"]), false);
});

test("fails closed on null, malformed user, roles, or permission entries", () => {
  assert.equal(hasAuthoritativePermissions(null), false);
  assert.equal(hasAuthoritativePermissions(undefined), false);
  assert.equal(hasAuthoritativePermissions(["ROLE_ADMIN"]), false);
  assert.equal(hasAuthoritativePermissions({ is_superuser: false, permissions: "patients:read" }), false);
  assert.equal(hasAuthoritativePermissions({ is_superuser: false, permissions: [123] }), false);
  assert.equal(hasAuthoritativePermissions({ is_superuser: false, roles: "ROLE_ADMIN" }), false);
  assert.equal(
    hasAuthoritativePermissions({
      is_superuser: false,
      roles: [{ code: "ROLE_DOCTOR", permissions: "opd:write" }],
    }),
    false
  );
  assert.equal(hasAnyPermission({ is_superuser: false, permissions: ["patients:read"] }, []), false);
  assert.equal(hasAnyPermission({ is_superuser: false, permissions: ["patients:read"] }, ["*"]), false);
});

test("isReadOnlyAuditor identifies auditor role label independently of writes", () => {
  assert.equal(isReadOnlyAuditor({ is_superuser: false, roles: [{ code: "ROLE_AUDITOR_READONLY" }] }), true);
  assert.equal(isReadOnlyAuditor({ is_superuser: true, roles: [{ code: "ROLE_AUDITOR_READONLY" }] }), false);
  assert.equal(
    isReadOnlyAuditor({ is_superuser: false, roles: [{ code: "ROLE_AUDITOR_READONLY" }, { code: "ROLE_DOCTOR" }] }),
    false
  );
});
