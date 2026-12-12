import {
  Activity,
  BedDouble,
  Clock3,
  CreditCard,
  DoorOpen,
  Droplet,
  LayoutDashboard,
  LucideIcon,
  Microscope,
  Pill,
  Scissors,
  Settings,
  ShieldAlert,
  Siren,
  Stethoscope,
  User,
  UserPlus,
  Wrench,
} from "lucide-react";
import {
  APP_ROUTE_SPECS,
  AppRouteId,
  AppRouteSpec,
  findRouteByPath,
  getDefaultAuthorizedRoute,
  getPermittedRoutes,
  isRoutePermitted,
  normalizeRoutePath,
  userHasGrantedAccess,
} from "./routeAccess.js";

export type { AppRouteId, AppRouteSpec };
export {
  APP_ROUTE_SPECS,
  findRouteByPath,
  getDefaultAuthorizedRoute,
  getPermittedRoutes,
  isRoutePermitted,
  normalizeRoutePath,
  userHasGrantedAccess,
};

export const ROUTE_ICONS: Record<AppRouteId, LucideIcon> = {
  dashboard: LayoutDashboard,
  intake: UserPlus,
  patients: User,
  opd: Clock3,
  triage: Siren,
  doctor: Stethoscope,
  nursing: BedDouble,
  diagnostics: Microscope,
  pharmacy: Pill,
  ipd: DoorOpen,
  surgery: Scissors,
  "blood-bank": Droplet,
  billing: CreditCard,
  quality: ShieldAlert,
  biomedical: Wrench,
  admin: Activity,
  settings: Settings,
};

export const NAV_GROUP_ORDER = [
  "Home",
  "Patient Flow",
  "Clinical Care",
  "Diagnostics & Pharmacy",
  "Inpatient & Surgical",
  "Finance & Supply",
  "Governance & Support",
  "Account",
] as const;
