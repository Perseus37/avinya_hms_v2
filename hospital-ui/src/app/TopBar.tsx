import React from "react";
import {
  Activity,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  Sun,
  User,
  Wifi,
  WifiOff,
} from "lucide-react";
import { useAuth } from "../core/context/AuthContext";
import { usePermissions } from "../core/context/PermissionsContext";
import { useTenantBranding } from "../core/context/TenantBrandingContext";
import { useTheme } from "../design-system/ThemeContext";
import { getTenantRoutingHint } from "../services/httpClient";
import { DsBadge } from "../design-system/primitives";

interface TopBarProps {
  isOnline: boolean;
  onOpenMobileNav: () => void;
  onOpenCommandPalette: () => void;
  onNavigate: (path: string) => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  isOnline,
  onOpenMobileNav,
  onOpenCommandPalette,
  onNavigate,
}) => {
  const { user, logout } = useAuth();
  const { displayRoleLabel, isSuperuser } = usePermissions();
  const { branding } = useTenantBranding();
  const { theme, toggleTheme } = useTheme();

  const hospitalTitle = branding?.display_name || branding?.hospital_name || "Avinya HMS";
  const tenantSlug = branding?.tenant_slug || getTenantRoutingHint();

  return (
    <header className="av-surface flex h-14 shrink-0 items-center gap-3 border-b px-4">
      <button
        type="button"
        onClick={onOpenMobileNav}
        aria-label="Open navigation menu"
        className="av-focus-ring rounded-lg p-1.5 text-[var(--av-text-secondary)] hover:bg-[var(--av-surface-subtle)] lg:hidden"
      >
        <Menu size={18} aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={() => onNavigate("#/dashboard")}
        className="av-focus-ring flex min-w-0 items-center gap-2.5 rounded-lg px-1 py-1 text-left"
      >
        {branding?.logo_url ? (
          <img src={branding.logo_url} alt="" className="h-8 w-8 rounded-lg object-contain" />
        ) : (
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--av-primary)] text-white">
            <Activity size={17} aria-hidden="true" />
          </div>
        )}
        <div className="min-w-0">
          <div className="max-w-[180px] truncate text-sm font-bold tracking-tight text-[var(--av-text)]">
            {hospitalTitle}
          </div>
          <div className="av-mono truncate text-[10px] text-[var(--av-text-muted)]">
            Tenant: {tenantSlug}
          </div>
        </div>
      </button>

      <button
        type="button"
        onClick={onOpenCommandPalette}
        aria-label="Open workspace quick switcher"
        className="av-focus-ring av-surface-subtle ml-2 hidden h-9 flex-1 max-w-md items-center gap-2 rounded-lg border px-3 text-xs text-[var(--av-text-muted)] hover:border-[var(--av-border-strong)] sm:flex"
      >
        <Search size={14} aria-hidden="true" />
        <span className="truncate">Jump to authorized workspace...</span>
        <kbd className="av-mono ml-auto rounded border border-[var(--av-border)] bg-[var(--av-surface)] px-1.5 py-0.5 text-[10px]">
          Ctrl K
        </kbd>
      </button>

      <div className="ml-auto flex items-center gap-2">
        <DsBadge tone={isOnline ? "success" : "critical"} className="hidden md:inline-flex">
          {isOnline ? <Wifi size={12} aria-hidden="true" /> : <WifiOff size={12} aria-hidden="true" />}
          <span>{isOnline ? "Online" : "Offline"}</span>
        </DsBadge>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
          title={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
          className="av-focus-ring flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--av-border)] text-[var(--av-text-secondary)] hover:bg-[var(--av-surface-subtle)]"
        >
          {theme === "dark" ? <Sun size={15} aria-hidden="true" /> : <Moon size={15} aria-hidden="true" />}
        </button>

        <button
          type="button"
          onClick={() => onNavigate("#/settings")}
          aria-label="Preferences and session permissions"
          title="Preferences and session permissions"
          className="av-focus-ring flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--av-border)] text-[var(--av-text-secondary)] hover:bg-[var(--av-surface-subtle)]"
        >
          <Settings size={15} aria-hidden="true" />
        </button>

        <div className="hidden items-center gap-2 border-l border-[var(--av-border)] pl-3 xl:flex">
          <div className="flex h-7 w-7 items-center justify-center rounded-full border border-[var(--av-border)] bg-[var(--av-surface-subtle)] text-[var(--av-text-secondary)]">
            <User size={14} aria-hidden="true" />
          </div>
          <div className="leading-tight">
            <div className="max-w-[160px] truncate text-xs font-semibold text-[var(--av-text)]">
              {user?.full_name}
            </div>
            <div className="max-w-[160px] truncate text-[10px] text-[var(--av-text-muted)]">
              {isSuperuser ? "Superuser" : displayRoleLabel}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void logout()}
          aria-label="Sign out"
          title="Sign out"
          className="av-focus-ring flex h-8 items-center gap-1.5 rounded-lg border border-[var(--av-border)] px-2.5 text-xs font-medium text-[var(--av-text-secondary)] hover:border-[var(--av-critical-border)] hover:bg-[var(--av-critical-soft)] hover:text-[var(--av-critical)]"
        >
          <LogOut size={14} aria-hidden="true" />
          <span className="hidden sm:inline">Sign Out</span>
        </button>
      </div>
    </header>
  );
};
