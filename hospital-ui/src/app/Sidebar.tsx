import React from "react";
import { ChevronLeft, ChevronRight, ShieldCheck } from "lucide-react";
import {
  AppRouteSpec,
  NAV_GROUP_ORDER,
  ROUTE_ICONS,
} from "./RouteRegistry";

interface SidebarNavContentProps {
  permittedRoutes: AppRouteSpec[];
  activePath: string;
  onSelectRoute: (path: string) => void;
  collapsed?: boolean;
}

export const SidebarNavContent: React.FC<SidebarNavContentProps> = ({
  permittedRoutes,
  activePath,
  onSelectRoute,
  collapsed = false,
}) => {
  return (
    <nav aria-label="Hospital navigation" className="flex-1 space-y-4 overflow-y-auto px-2.5 py-3">
      {NAV_GROUP_ORDER.map((groupName) => {
        const items = permittedRoutes.filter((route) => route.group === groupName);
        if (items.length === 0) return null;

        return (
          <section key={groupName} aria-label={groupName}>
            {!collapsed && (
              <div className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--av-text-muted)]">
                {groupName}
              </div>
            )}
            <div className="space-y-0.5">
              {items.map((route) => {
                const Icon = ROUTE_ICONS[route.id];
                const isActive = activePath === route.path;
                return (
                  <button
                    key={route.id}
                    type="button"
                    onClick={() => onSelectRoute(route.path)}
                    aria-current={isActive ? "page" : undefined}
                    aria-label={route.label}
                    title={collapsed ? route.label : undefined}
                    className={`av-focus-ring flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-[13px] transition-colors ${
                      isActive
                        ? "bg-[var(--av-primary-soft)] font-semibold text-[var(--av-primary-text)]"
                        : "text-[var(--av-text-secondary)] hover:bg-[var(--av-surface-subtle)] hover:text-[var(--av-text)]"
                    } ${collapsed ? "justify-center px-0" : ""}`}
                  >
                    <Icon size={16} strokeWidth={isActive ? 2.2 : 1.8} aria-hidden="true" />
                    {!collapsed && <span className="flex-1 truncate text-left">{route.label}</span>}
                    {!collapsed && route.badge && (
                      <span className="rounded-full bg-[var(--av-surface-subtle)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--av-text-muted)]">
                        {route.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </nav>
  );
};

interface SidebarProps {
  permittedRoutes: AppRouteSpec[];
  activePath: string;
  displayRoleLabel: string;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onSelectRoute: (path: string) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  permittedRoutes,
  activePath,
  displayRoleLabel,
  collapsed,
  onToggleCollapse,
  onSelectRoute,
}) => {
  return (
    <aside
      aria-label="Primary workspace navigation"
      className={`av-surface hidden shrink-0 flex-col border-r transition-[width] duration-150 lg:flex ${
        collapsed ? "w-16" : "w-60"
      }`}
    >
      <div className="flex items-center justify-between border-b border-[var(--av-border)] px-3 py-3">
        {!collapsed && (
          <div className="min-w-0 pr-2">
            <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--av-text-muted)]">
              Active Scope
            </div>
            <div className="mt-0.5 truncate text-xs font-semibold text-[var(--av-text)]">
              {displayRoleLabel}
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-expanded={!collapsed}
          aria-label={collapsed ? "Expand sidebar navigation" : "Collapse sidebar navigation"}
          className="av-focus-ring rounded-lg p-1.5 text-[var(--av-text-muted)] hover:bg-[var(--av-surface-subtle)] hover:text-[var(--av-text)]"
        >
          {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
        </button>
      </div>

      <SidebarNavContent
        permittedRoutes={permittedRoutes}
        activePath={activePath}
        onSelectRoute={onSelectRoute}
        collapsed={collapsed}
      />

      {!collapsed && (
        <div className="border-t border-[var(--av-border)] p-3">
          <div className="av-surface-subtle rounded-lg border px-3 py-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--av-text)]">
              <ShieldCheck size={14} className="text-[var(--av-success)]" aria-hidden="true" />
              Permission-Gated Shell
            </div>
            <p className="mt-1 text-[10px] leading-relaxed text-[var(--av-text-muted)]">
              Routes reflect top-level backend permissions from /api/auth/me.
            </p>
          </div>
        </div>
      )}
    </aside>
  );
};
