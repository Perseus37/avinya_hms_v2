import {
  extractEffectivePermissions,
  hasAnyPermission,
  hasAuthoritativePermissions,
} from "../core/auth/permissionResolver.js";

/**
 * Authoritative Stage 1 route and workspace registry.
 *
 * Authorization invariants:
 * - Access is evaluated strictly from backend `user.permissions[]` or `is_superuser === true`.
 * - Missing, malformed, or empty permission sets fail closed with zero granted routes.
 * - Unknown permissions never match a route and never grant implicit access.
 */
export const APP_ROUTE_SPECS = Object.freeze([
  {
    id: "dashboard",
    path: "#/dashboard",
    label: "Home Cockpit",
    group: "Home",
    stage: "Stage 1",
    allowAnyGrantedUser: true,
    requiredAnyPermissions: [],
    description: "Authorized workspace overview, active session permissions, and module entry points.",
    dependencies: [],
  },
  {
    id: "intake",
    path: "#/intake",
    label: "Registration & Intake",
    group: "Patient Flow",
    stage: "Stage 2",
    requiredAnyPermissions: ["patients:read", "patients:write", "opd:read", "opd:write"],
    description: "Unified patient identification, registration, duplicate check, visit classification, and appointment booking.",
    dependencies: ["DEP-03", "DEP-04", "DEP-06", "DEP-07"],
  },
  {
    id: "patients",
    path: "#/patients",
    label: "Patient 360 & MPI",
    group: "Patient Flow",
    stage: "Stage 2",
    requiredAnyPermissions: ["patients:read", "emr:read", "clinical:read"],
    description: "Longitudinal patient history, encounters, allergies, and verified demographics.",
    dependencies: ["DEP-03", "DEP-07"],
  },
  {
    id: "opd",
    path: "#/opd",
    label: "OPD & Queues",
    group: "Patient Flow",
    stage: "Stage 3",
    requiredAnyPermissions: ["opd:read", "opd:write"],
    description: "Outpatient check-in, doctor queues, token progression, and revisit linkage.",
    dependencies: ["DEP-04", "DEP-05", "DEP-09"],
  },
  {
    id: "triage",
    path: "#/triage",
    label: "Emergency & Triage",
    group: "Patient Flow",
    stage: "Stage 3",
    badge: "ED",
    requiredAnyPermissions: ["break_glass:request", "adt:read", "clinical:read", "nursing:read"],
    description: "Rapid emergency intake, acuity triage, MLC, and urgent stabilization pathways.",
    dependencies: ["DEP-05", "DEP-08"],
  },
  {
    id: "doctor",
    path: "#/doctor",
    label: "Clinical Consultation",
    group: "Clinical Care",
    stage: "Stage 3",
    requiredAnyPermissions: ["clinical:read", "clinical:write", "emr:read", "opd:read"],
    description: "Doctor cockpit, SOAP notes, CPOE prescribing, orders, and signed clinical documentation.",
    dependencies: ["DEP-06", "DEP-08"],
  },
  {
    id: "nursing",
    path: "#/nursing",
    label: "Nursing & eMAR",
    group: "Clinical Care",
    stage: "Stage 3",
    requiredAnyPermissions: ["nursing:read", "nursing:write", "wards:read"],
    description: "Ward station, NEWS2 vitals, bedside eMAR administration, and clinical shift handover.",
    dependencies: ["DEP-02", "DEP-08"],
  },
  {
    id: "diagnostics",
    path: "#/diagnostics",
    label: "Diagnostics & LIS",
    group: "Diagnostics & Pharmacy",
    stage: "Stage 4",
    requiredAnyPermissions: ["diagnostics:read", "diagnostics:write", "diagnostics:verify"],
    description: "Diagnostic orders, payment-gate status, sample collection, verification, and result release.",
    dependencies: ["DEP-02", "DEP-05", "DEP-06"],
  },
  {
    id: "pharmacy",
    path: "#/pharmacy",
    label: "Pharmacy & Dispensary",
    group: "Diagnostics & Pharmacy",
    stage: "Stage 4",
    requiredAnyPermissions: ["pharmacy:read", "pharmacy:write", "pharmacy:dispense"],
    description: "Prescription queue, FEFO batch allocation, controlled substances, and returns.",
    dependencies: ["DEP-05", "DEP-06"],
  },
  {
    id: "ipd",
    path: "#/ipd",
    label: "IPD & Bed Management",
    group: "Inpatient & Surgical",
    stage: "Stage 4",
    requiredAnyPermissions: ["ipd:read", "ipd:write", "adt:read", "adt:write", "wards:read"],
    description: "Direct IPD and OPD-converted admissions, bed matrix, transfers, and discharge coordination.",
    dependencies: ["DEP-02", "DEP-05", "DEP-09"],
  },
  {
    id: "surgery",
    path: "#/surgery",
    label: "Operating Theatre",
    group: "Inpatient & Surgical",
    stage: "Stage 6",
    requiredAnyPermissions: ["surgery:write", "adt:read", "wards:read"],
    description: "Surgical scheduling, pre-op checklists, and operative documentation.",
    dependencies: ["DEP-09"],
  },
  {
    id: "blood-bank",
    path: "#/blood-bank",
    label: "Blood Bank",
    group: "Inpatient & Surgical",
    stage: "Stage 6",
    requiredAnyPermissions: ["diagnostics:read", "clinical:read", "wards:read"],
    description: "Blood component inventory, cross-matching, and transfusion safety tracking.",
    dependencies: ["DEP-09", "DEP-10"],
  },
  {
    id: "billing",
    path: "#/billing",
    label: "Billing & Insurance",
    group: "Finance & Supply",
    stage: "Stage 5",
    requiredAnyPermissions: ["billing:read", "billing:write", "billing:pay", "finance:read", "insurance:read"],
    description: "Server-authoritative charges, concessions, split payments, receipts, and TPA claims.",
    dependencies: ["DEP-04", "DEP-05", "DEP-06"],
  },
  {
    id: "quality",
    path: "#/quality",
    label: "Quality & Privacy",
    group: "Governance & Support",
    stage: "Stage 6",
    requiredAnyPermissions: ["privacy:read", "auditor:read", "service_ops:read"],
    description: "DPDP privacy governance, audit review, and hospital quality compliance indicators.",
    dependencies: ["DEP-10"],
  },
  {
    id: "biomedical",
    path: "#/biomedical",
    label: "Biomedical & Support",
    group: "Governance & Support",
    stage: "Stage 6",
    requiredAnyPermissions: ["integrations:read", "service_ops:read", "ambulance:read", "dietary:read", "cssd:read", "mortuary:read"],
    description: "Medical equipment interfaces, ambulance dispatch, dietary, CSSD, and mortuary operations.",
    dependencies: ["DEP-10"],
  },
  {
    id: "admin",
    path: "#/admin",
    label: "Administration",
    group: "Governance & Support",
    stage: "Stage 6",
    requiredAnyPermissions: ["iam:read", "config:write", "admin:write", "system:admin"],
    description: "Hospital branches, departments, staff access matrix, tariffs, and workflow policies.",
    dependencies: ["DEP-02", "DEP-09"],
  },
  {
    id: "settings",
    path: "#/settings",
    label: "Preferences & Session",
    group: "Account",
    stage: "Stage 1",
    allowAnyGrantedUser: true,
    requiredAnyPermissions: [],
    description: "Theme selection, default workspace preference, and verified permission audit.",
    dependencies: [],
  },
]);

export function normalizeRoutePath(rawHashOrPath) {
  if (typeof rawHashOrPath !== "string") return "#/dashboard";
  const trimmed = rawHashOrPath.trim();
  if (!trimmed || trimmed === "#" || trimmed === "#/" || trimmed === "/") {
    return "#/dashboard";
  }
  if (/^(https?:|javascript:|data:|\/\/)/i.test(trimmed)) {
    return "#/dashboard";
  }
  const withoutHash = trimmed.startsWith("#") ? trimmed.slice(1) : trimmed;
  const cleanSegment = withoutHash.split("?")[0].replace(/^\/+/, "").toLowerCase();
  if (!cleanSegment) return "#/dashboard";
  return `#/${cleanSegment}`;
}

export function findRouteByPath(rawHashOrPath) {
  const normalized = normalizeRoutePath(rawHashOrPath);
  return APP_ROUTE_SPECS.find((route) => route.path === normalized) || null;
}

export function userHasGrantedAccess(user) {
  if (!user || !hasAuthoritativePermissions(user)) return false;
  if (user.is_superuser === true) return true;
  return extractEffectivePermissions(user).size > 0;
}

export function isRoutePermitted(user, routeSpec) {
  if (!routeSpec || !userHasGrantedAccess(user)) return false;
  if (user.is_superuser === true) return true;
  if (routeSpec.allowAnyGrantedUser) return true;
  if (!Array.isArray(routeSpec.requiredAnyPermissions) || routeSpec.requiredAnyPermissions.length === 0) {
    return false;
  }
  return hasAnyPermission(user, routeSpec.requiredAnyPermissions);
}

export function getPermittedRoutes(user) {
  if (!userHasGrantedAccess(user)) return [];
  return APP_ROUTE_SPECS.filter((route) => isRoutePermitted(user, route));
}

export function getDefaultAuthorizedRoute(user) {
  const permitted = getPermittedRoutes(user);
  return permitted.length > 0 ? permitted[0] : null;
}
