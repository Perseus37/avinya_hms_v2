import test from "node:test";
import assert from "node:assert/strict";
import {
  APP_ROUTE_SPECS,
  findRouteByPath,
  getDefaultAuthorizedRoute,
  getPermittedRoutes,
  isRoutePermitted,
  normalizeRoutePath,
  userHasGrantedAccess,
} from "../src/app/routeAccess.js";

test("unauthenticated, malformed, and missing permissions fail closed with zero routes", () => {
  assert.equal(userHasGrantedAccess(null), false);
  assert.deepEqual(getPermittedRoutes(null), []);
  assert.equal(getDefaultAuthorizedRoute(null), null);

  const missingPerms = { is_superuser: false, roles: [{ code: "ROLE_ADMIN" }] };
  assert.equal(userHasGrantedAccess(missingPerms), false);
  assert.deepEqual(getPermittedRoutes(missingPerms), []);

  const nestedOnly = {
    is_superuser: false,
    roles: [{ code: "ROLE_DOCTOR", permissions: ["patients:read", "opd:write"] }],
  };
  assert.equal(userHasGrantedAccess(nestedOnly), false);
  assert.deepEqual(getPermittedRoutes(nestedOnly), []);

  const malformed = { is_superuser: false, permissions: [{ code: "patients:read" }] };
  assert.equal(userHasGrantedAccess(malformed), false);
  assert.deepEqual(getPermittedRoutes(malformed), []);
});

test("empty top-level permissions[] denies all routes even with privileged role labels", () => {
  const emptyPermsAdmin = {
    is_superuser: false,
    permissions: [],
    roles: [{ code: "ROLE_ADMIN", name: "Administrator" }],
  };
  assert.equal(userHasGrantedAccess(emptyPermsAdmin), false);
  assert.deepEqual(getPermittedRoutes(emptyPermsAdmin), []);
  assert.equal(isRoutePermitted(emptyPermsAdmin, findRouteByPath("#/dashboard")), false);
});

test("custom role with granular permissions accesses only matching routes", () => {
  const customLabUser = {
    is_superuser: false,
    roles: [{ code: "CUSTOM_LAB_TECH", name: "Custom Lab Technologist" }],
    permissions: ["diagnostics:read", "unknown_future_module:execute"],
  };

  assert.equal(userHasGrantedAccess(customLabUser), true);
  const permittedIds = getPermittedRoutes(customLabUser).map((r) => r.id);
  assert.deepEqual(permittedIds, ["dashboard", "diagnostics", "blood-bank", "settings"]);
  assert.equal(isRoutePermitted(customLabUser, findRouteByPath("#/billing")), false);
  assert.equal(isRoutePermitted(customLabUser, findRouteByPath("#/admin")), false);
});

test("superuser grants full route registry regardless of role list", () => {
  const superuser = { is_superuser: true, roles: [], permissions: [] };
  assert.equal(userHasGrantedAccess(superuser), true);
  assert.equal(getPermittedRoutes(superuser).length, APP_ROUTE_SPECS.length);
  assert.equal(getDefaultAuthorizedRoute(superuser)?.id, "dashboard");
});

test("normalizeRoutePath prevents open external redirects and identifies unknown 404 routes", () => {
  assert.equal(normalizeRoutePath(""), "#/dashboard");
  assert.equal(normalizeRoutePath("#/"), "#/dashboard");
  assert.equal(normalizeRoutePath("https://evil.example/phish"), "#/dashboard");
  assert.equal(normalizeRoutePath("javascript:alert(1)"), "#/dashboard");
  assert.equal(normalizeRoutePath("//evil.example"), "#/dashboard");
  assert.equal(normalizeRoutePath("#/Diagnostics?tab=1"), "#/diagnostics");
  assert.equal(findRouteByPath("#/unknown-module"), null);
});
