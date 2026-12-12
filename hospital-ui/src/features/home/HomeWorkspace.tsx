import React from "react";
import { ArrowRight, KeyRound, ShieldCheck } from "lucide-react";
import { useAuth } from "../../core/context/AuthContext";
import { usePermissions } from "../../core/context/PermissionsContext";
import { useTenantBranding } from "../../core/context/TenantBrandingContext";
import { ROUTE_ICONS, getPermittedRoutes } from "../../app/RouteRegistry";
import { getTenantRoutingHint } from "../../services/httpClient";
import { AlertBanner, DsBadge, DsCard, EmptyState } from "../../design-system/primitives";

interface HomeWorkspaceProps {
  onNavigate: (path: string) => void;
}

export const HomeWorkspace: React.FC<HomeWorkspaceProps> = ({ onNavigate }) => {
  const { user } = useAuth();
  const { isSuperuser, effectivePermissions, displayRoleLabel, isReadOnlyAuditor } = usePermissions();
  const { branding } = useTenantBranding();

  const moduleRoutes = getPermittedRoutes(user).filter((route) => route.id !== "dashboard");
  const tenantDisplay = branding?.display_name || branding?.hospital_name || "Authenticated Hospital Tenant";
  const routingHint = getTenantRoutingHint();

  return (
    <div className="space-y-6">
      <AlertBanner
        tone="info"
        title="Stage 1 Modular Shell Active"
        message="Navigation and route guards enforce backend-authoritative permissions from /api/auth/me. Operational metrics and patient queues are intentionally omitted until their domain stages (Stages 2–5) connect live backend data."
      />

      <div className="grid gap-4 md:grid-cols-3">
        <DsCard title="Authenticated Staff Identity" subtitle="Verified via GET /api/auth/me">
          <dl className="space-y-2 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--av-text-muted)]">Staff Name</dt>
              <dd className="font-semibold text-[var(--av-text)]">{user?.full_name}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--av-text-muted)]">Login ID</dt>
              <dd className="av-mono text-[var(--av-text)]">{user?.login_id}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--av-text-muted)]">Display Role</dt>
              <dd className="text-right text-[var(--av-text)]">{displayRoleLabel}</dd>
            </div>
            {isReadOnlyAuditor && (
              <div className="pt-1">
                <DsBadge tone="info">Read-Only Auditor View</DsBadge>
              </div>
            )}
          </dl>
        </DsCard>

        <DsCard title="Tenant & Branch Authority" subtitle="Server-enforced JWT session scope">
          <dl className="space-y-2 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--av-text-muted)]">Hospital Context</dt>
              <dd className="text-right font-semibold text-[var(--av-text)]">{tenantDisplay}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--av-text-muted)]">Tenant Slug</dt>
              <dd className="av-mono text-[var(--av-text)]">{branding?.tenant_slug || routingHint}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--av-text-muted)]">Routing Hint</dt>
              <dd className="av-mono text-[var(--av-text-muted)]">{routingHint}</dd>
            </div>
          </dl>
        </DsCard>

        <DsCard title="Authorization Scope" subtitle="Top-level backend permission truth">
          <div className="flex items-center gap-2">
            <ShieldCheck size={16} className="text-[var(--av-success)]" aria-hidden="true" />
            <span className="text-sm font-semibold text-[var(--av-text)]">
              {isSuperuser
                ? "Superuser Authority (*)"
                : `${effectivePermissions.size} Granular Permissions`}
            </span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[var(--av-text-muted)]">
            {isSuperuser
              ? "Authorized via strict backend is_superuser flag."
              : "Derived strictly from top-level user.permissions[] returned by /api/auth/me."}
          </p>
          <button
            type="button"
            onClick={() => onNavigate("#/settings")}
            className="av-focus-ring mt-3 inline-flex items-center gap-1 rounded text-xs font-semibold text-[var(--av-primary-text)] hover:underline"
          >
            <KeyRound size={13} aria-hidden="true" />
            Inspect permissions &amp; preferences
          </button>
        </DsCard>
      </div>

      <DsCard
        title="Authorized Workspaces"
        subtitle={`${moduleRoutes.length} workspace route${moduleRoutes.length === 1 ? "" : "s"} accessible for your current permissions`}
      >
        {moduleRoutes.length === 0 ? (
          <EmptyState
            title="No module workspaces assigned"
            description="Your account has access to the Home Cockpit and Preferences, but no clinical or operational module permissions match the current route registry."
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {moduleRoutes.map((route) => {
              const Icon = ROUTE_ICONS[route.id];
              return (
                <button
                  key={route.id}
                  type="button"
                  onClick={() => onNavigate(route.path)}
                  className="av-focus-ring av-surface-subtle group flex flex-col justify-between rounded-xl border p-4 text-left transition-colors hover:border-[var(--av-primary)]"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--av-primary-soft)] text-[var(--av-primary-text)]">
                        <Icon size={16} aria-hidden="true" />
                      </span>
                      <DsBadge tone={route.stage === "Stage 1" ? "success" : "neutral"}>{route.stage}</DsBadge>
                    </div>
                    <h3 className="mt-3 text-sm font-semibold text-[var(--av-text)]">{route.label}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--av-text-muted)]">
                      {route.description}
                    </p>
                  </div>
                  <div className="mt-3 flex items-center justify-between text-[11px] font-medium text-[var(--av-primary-text)]">
                    <span>{route.group}</span>
                    <ArrowRight size={13} className="transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </DsCard>
    </div>
  );
};
