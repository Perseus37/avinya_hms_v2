import { UserProfile } from "../types";

export type AppRouteId =
  | "dashboard"
  | "intake"
  | "patients"
  | "opd"
  | "triage"
  | "doctor"
  | "nursing"
  | "diagnostics"
  | "pharmacy"
  | "ipd"
  | "surgery"
  | "blood-bank"
  | "billing"
  | "quality"
  | "biomedical"
  | "admin"
  | "settings";

export interface AppRouteSpec {
  id: AppRouteId;
  path: string;
  label: string;
  group: string;
  stage: string;
  badge?: string;
  allowAnyGrantedUser?: boolean;
  requiredAnyPermissions: string[];
  description: string;
  dependencies: string[];
}

export declare const APP_ROUTE_SPECS: readonly AppRouteSpec[];
export declare function normalizeRoutePath(rawHashOrPath?: string | null): string;
export declare function findRouteByPath(rawHashOrPath?: string | null): AppRouteSpec | null;
export declare function userHasGrantedAccess(user: UserProfile | null | undefined): boolean;
export declare function isRoutePermitted(
  user: UserProfile | null | undefined,
  routeSpec: AppRouteSpec | null | undefined
): boolean;
export declare function getPermittedRoutes(user: UserProfile | null | undefined): AppRouteSpec[];
export declare function getDefaultAuthorizedRoute(
  user: UserProfile | null | undefined
): AppRouteSpec | null;
