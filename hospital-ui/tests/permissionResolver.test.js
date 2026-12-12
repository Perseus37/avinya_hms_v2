import test from "node:test";
import assert from "node:assert/strict";
import {
  extractEffectivePermissions,
  hasAnyPermission,
  hasAuthoritativePermissions,
  isReadOnlyAuditor,
  resolveSeededRoleKey,
} from "../src/core/auth/permissionResolver.js";

test("never grants permissions from role names when top-level user.permissions[] is absent (DEP-01)", () => {
  const seededRoles = [
    "ROLE_ADMIN",
    "ROLE_DOCTOR",
    "ROLE_NURSE",
    "ROLE_PHARMACIST",
    "ROLE_BILLING",
    "ROLE_AUDITOR_READONLY",
    "ROLE_LAB_TECH",
    "CUSTOM_ADMIN",
  ];

  for (const code of seededRoles) {
    const user = { is_superuser: false, roles: [{ code }] };
    assert.equal(hasAuthoritativePermissions(user), false, `${code} must report non-authoritative`);
    assert.equal(extractEffectivePermissions(user).size, 0, `${code} must grant 0 permissions`);
    assert.equal(hasAnyPermission(user, ["patients:read"]), false);
    assert.equal(hasAnyPermission(user, ["admin:write"]), false);
  }
});

test("completely ignores nested role.permissions[] even when top-level user.permissions[] is omitted", () => {
  const userWithOnlyNestedPerms = {
    is_superuser: false,
    roles: [
      { code: "ROLE_DOCTOR", permissions: [{ code: "clinical:read" }, "opd:write"] },
      { code: "CUSTOM_LAB", permissions: [{ code: "diagnostics:write" }] },
    ],
  };

  assert.equal(hasAuthoritativePermissions(userWithOnlyNestedPerms), false);
  assert.equal(extractEffectivePermissions(userWithOnlyNestedPerms).size, 0);
  assert.equal(hasAnyPermission(userWithOnlyNestedPerms, ["clinical:read"]), false);
  assert.equal(hasAnyPermission(userWithOnlyNestedPerms, ["opd:write"]), false);
  assert.equal(hasAnyPermission(userWithOnlyNestedPerms, ["diagnostics:write"]), false);
});

test("prevents permission inflation from nested role.permissions[] when top-level user.permissions[] is authoritative", () => {
  const restrictedDoctor = {
    is_superuser: false,
    permissions: ["patients:read"],
    roles: [
      {
        code: "ROLE_DOCTOR",
        permissions: ["patients:read", "opd:write", "adt:discharge", "billing:write"],
      },
    ],
  };

  assert.equal(hasAuthoritativePermissions(restrictedDoctor), true);
  assert.deepEqual([...extractEffectivePermissions(restrictedDoctor)], ["patients:read"]);
  assert.equal(hasAnyPermission(restrictedDoctor, ["patients:read"]), true);
  assert.equal(hasAnyPermission(restrictedDoctor, ["opd:write"]), false);
  assert.equal(hasAnyPermission(restrictedDoctor, ["adt:discharge"]), false);
  assert.equal(hasAnyPermission(restrictedDoctor, ["billing:write"]), false);
});

test("prevents revocation bypass when top-level user.permissions[] is empty while roles carry nested permissions", () => {
  const revokedUser = {
    is_superuser: false,
    permissions: [],
    roles: [
      {
        code: "ROLE_ADMIN",
        permissions: [{ code: "iam:write" }, { code: "admin:write" }],
      },
    ],
  };

  assert.equal(hasAuthoritativePermissions(revokedUser), true);
  assert.equal(extractEffectivePermissions(revokedUser).size, 0);
  assert.equal(hasAnyPermission(revokedUser, ["iam:write"]), false);
  assert.equal(hasAnyPermission(revokedUser, ["admin:write"]), false);
  assert.equal(hasAnyPermission(revokedUser, ["patients:read"]), false);

  const whitespaceOnlyPerms = {
    is_superuser: false,
    permissions: ["", "   "],
    roles: [{ code: "ROLE_DOCTOR", permissions: ["opd:write"] }],
  };
  assert.equal(extractEffectivePermissions(whitespaceOnlyPerms).size, 0);
  assert.equal(hasAnyPermission(whitespaceOnlyPerms, ["opd:write"]), false);
});

test("uses authoritative top-level string user.permissions[] cleanly", () => {
  const doctorWithTopLevel = {
    is_superuser: false,
    roles: [{ code: "ROLE_ADMIN" }],
    permissions: ["patients:read", " opd:write "],
  };
  assert.equal(hasAuthoritativePermissions(doctorWithTopLevel), true);
  assert.equal(hasAnyPermission(doctorWithTopLevel, ["opd:write"]), true);
  assert.equal(hasAnyPermission(doctorWithTopLevel, ["iam:write"]), false);
  assert.equal(hasAnyPermission(doctorWithTopLevel, ["break_glass:request"]), false);
});

test("rejects object-shaped entries inside top-level user.permissions[] and fails closed", () => {
  const objectEntriesUser = {
    is_superuser: false,
    roles: [{ code: "ROLE_DOCTOR" }],
    permissions: [{ code: "patients:read" }],
  };
  assert.equal(hasAuthoritativePermissions(objectEntriesUser), false);
  assert.equal(extractEffectivePermissions(objectEntriesUser).size, 0);
  assert.equal(hasAnyPermission(objectEntriesUser, ["patients:read"]), false);

  const mixedStringAndObjectUser = {
    is_superuser: false,
    permissions: ["patients:read", { code: "opd:write" }],
  };
  assert.equal(hasAuthoritativePermissions(mixedStringAndObjectUser), false);
  assert.equal(extractEffectivePermissions(mixedStringAndObjectUser).size, 0);
  assert.equal(hasAnyPermission(mixedStringAndObjectUser, ["patients:read"]), false);
  assert.equal(hasAnyPermission(mixedStringAndObjectUser, ["opd:write"]), false);
});

test("grants wildcard strictly to verified boolean is_superuser === true", () => {
  const superUser = { is_superuser: true, roles: [] };
  assert.equal(hasAuthoritativePermissions(superUser), true);
  assert.deepEqual([...extractEffectivePermissions(superUser)], ["*"]);
  assert.equal(hasAnyPermission(superUser, ["break_glass:request"]), true);
  assert.equal(hasAnyPermission(superUser, ["iam:write"]), true);

  // Truthy non-boolean values must never receive superuser wildcard
  const spoofed = { is_superuser: "true", roles: [{ code: "ROLE_ADMIN", permissions: ["iam:write"] }] };
  assert.equal(hasAuthoritativePermissions(spoofed), false);
  assert.equal(extractEffectivePermissions(spoofed).size, 0);
  assert.equal(hasAnyPermission(spoofed, ["patients:read"]), false);

  // Non-superusers cannot escalate via "*" inside top-level permissions[]
  const wildcardInArray = { is_superuser: false, permissions: ["patients:read", "*"] };
  assert.equal(hasAuthoritativePermissions(wildcardInArray), false);
  assert.equal(extractEffectivePermissions(wildcardInArray).size, 0);
  assert.equal(hasAnyPermission(wildcardInArray, ["patients:read"]), false);
});

test("fails closed on null or malformed user and top-level permission payloads", () => {
  assert.equal(hasAuthoritativePermissions(null), false);
  assert.equal(hasAuthoritativePermissions(undefined), false);
  assert.equal(hasAuthoritativePermissions(["ROLE_ADMIN"]), false);
  assert.equal(hasAuthoritativePermissions({ is_superuser: false, permissions: "patients:read" }), false);
  assert.equal(hasAuthoritativePermissions({ is_superuser: false, permissions: null }), false);
  assert.equal(hasAuthoritativePermissions({ is_superuser: false, permissions: [123] }), false);
  assert.equal(hasAuthoritativePermissions({ is_superuser: false, permissions: ["patients:read", null] }), false);
  assert.equal(hasAuthoritativePermissions({ is_superuser: false, permissions: [["patients:read"]] }), false);
  assert.equal(hasAnyPermission({ is_superuser: false, permissions: ["patients:read"] }, []), false);
  assert.equal(hasAnyPermission({ is_superuser: false, permissions: ["patients:read"] }, ["*"]), false);
});

test("resolveSeededRoleKey and isReadOnlyAuditor act strictly as display helpers", () => {
  const nonSuperAdmin = { is_superuser: false, roles: [{ code: "ROLE_ADMIN" }] };
  assert.equal(resolveSeededRoleKey(nonSuperAdmin), "ROLE_ADMIN");
  assert.equal(hasAnyPermission(nonSuperAdmin, ["admin:write"]), false);
  assert.equal(resolveSeededRoleKey({ is_superuser: false, roles: [{ code: "ROLE_LAB_TECH" }] }), "RESTRICTED");

  assert.equal(isReadOnlyAuditor({ is_superuser: false, roles: [{ code: "ROLE_AUDITOR_READONLY" }] }), true);
  assert.equal(isReadOnlyAuditor({ is_superuser: true, roles: [{ code: "ROLE_AUDITOR_READONLY" }] }), false);
  assert.equal(
    isReadOnlyAuditor({ is_superuser: false, roles: [{ code: "ROLE_AUDITOR_READONLY" }, { code: "ROLE_DOCTOR" }] }),
    false
  );
});
