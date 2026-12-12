import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "../core/context/AuthContext";
import { usePermissions } from "../core/context/PermissionsContext";
import { useActiveCare } from "../contexts/ActiveCareContext";
import { useTenantBranding } from "../core/context/TenantBrandingContext";
import { authService } from "../services/authService";
import {
  APP_ROUTE_SPECS,
  findRouteByPath,
  getDefaultAuthorizedRoute,
  getPermittedRoutes,
  isRoutePermitted,
  normalizeRoutePath,
} from "./RouteRegistry";
import { TopBar } from "./TopBar";
import { Sidebar, SidebarNavContent } from "./Sidebar";
import { Breadcrumbs } from "./Breadcrumbs";
import { CommandPalette } from "./CommandPalette";
import { HomeWorkspace } from "../features/home/HomeWorkspace";
import { SettingsWorkspace } from "../features/settings/SettingsWorkspace";
import { ModuleStagePlaceholder } from "../features/shell/ModuleStagePlaceholder";
import {
  AlertBanner,
  DsBadge,
  DsButton,
  DsDrawer,
  NotFoundState,
  PermissionDeniedState,
} from "../design-system/primitives";
import { ErrorBoundary } from "../components/ui/ErrorBoundary";
import { useTheme } from "../design-system/ThemeContext";

function readBrowserHash(): string {
  if (typeof window === "undefined") return "#/dashboard";
  return normalizeRoutePath(window.location.hash);
}

export const AppShell: React.FC = () => {
  const { user } = useAuth();
  const { displayRoleLabel } = usePermissions();
  const { patientId, entryPathway, clearCareContext } = useActiveCare();
  const { branding } = useTenantBranding();
  const { setTheme } = useTheme();

  const [currentPath, setCurrentPath] = useState<string>(readBrowserHash);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator === "undefined" ? true : navigator.onLine !== false
  );
  const [forbiddenNotice, setForbiddenNotice] = useState<string | null>(null);

  const permittedRoutes = useMemo(() => getPermittedRoutes(user), [user]);
  const defaultRoute = useMemo(() => getDefaultAuthorizedRoute(user), [user]);

  const navigate = useCallback((targetPath: string) => {
    const normalized = normalizeRoutePath(targetPath);
    setCurrentPath(normalized);
    setMobileNavOpen(false);
    setForbiddenNotice(null);
    if (typeof window !== "undefined" && window.location.hash !== normalized) {
      window.location.hash = normalized;
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleHashChange = () => {
      setCurrentPath(readBrowserHash());
      setForbiddenNotice(null);
    };
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    const handleForbidden = (event: Event) => {
      const custom = event as CustomEvent<{ endpoint?: string; message?: string }>;
      setForbiddenNotice(
        custom.detail?.message ||
          "The backend rejected that operation with HTTP 403 Forbidden."
      );
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
    };

    window.addEventListener("hashchange", handleHashChange);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("avinya:forbidden", handleForbidden);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("hashchange", handleHashChange);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("avinya:forbidden", handleForbidden);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  useEffect(() => {
    // Hydrate non-PHI user preferences safely on initial shell mount without overwriting deep-linked routes.
    let active = true;
    const rawInitialHash = typeof window !== "undefined" ? window.location.hash.trim() : "";
    const isInitialDefaultLanding =
      !rawInitialHash || rawInitialHash === "#" || rawInitialHash === "#/" || rawInitialHash === "#/dashboard";

    authService
      .getPreferences()
      .then((prefs) => {
        if (!active) return;
        if (prefs.theme === "dark" || prefs.theme === "light") {
          setTheme(prefs.theme);
        }
        if (isInitialDefaultLanding && prefs.default_workspace) {
          const preferredRoute = APP_ROUTE_SPECS.find((r) => r.id === prefs.default_workspace);
          if (preferredRoute && isRoutePermitted(user, preferredRoute) && preferredRoute.path !== "#/dashboard") {
            navigate(preferredRoute.path);
          }
        }
      })
      .catch(() => {
        // Preferences failure never blocks authenticated shell navigation.
      });

    return () => {
      active = false;
    };
  }, [user, navigate, setTheme]);

  const activeRoute = useMemo(() => findRouteByPath(currentPath), [currentPath]);
  const routeAllowed = activeRoute ? isRoutePermitted(user, activeRoute) : false;

  const renderMainContent = () => {
    if (!activeRoute) {
      return (
        <NotFoundState
          routePath={currentPath}
          onGoHome={() => navigate(defaultRoute?.path || "#/dashboard")}
        />
      );
    }

    if (!routeAllowed) {
      return (
        <PermissionDeniedState
          title={`403 — Access Denied for ${activeRoute.label}`}
          message="Your authenticated backend permissions do not permit opening this module."
          requiredPermissions={activeRoute.requiredAnyPermissions}
          primaryAction={
            <DsButton
              variant="primary"
              size="sm"
              onClick={() => navigate(defaultRoute?.path || "#/dashboard")}
            >
              Return to {defaultRoute?.label || "Home Cockpit"}
            </DsButton>
          }
        />
      );
    }

    if (activeRoute.id === "dashboard") {
      return <HomeWorkspace onNavigate={navigate} />;
    }

    if (activeRoute.id === "settings") {
      return <SettingsWorkspace />;
    }

    return (
      <ModuleStagePlaceholder
        route={activeRoute}
        onReturnHome={() => navigate("#/dashboard")}
      />
    );
  };

  return (
    <div className="av-shell flex h-screen w-screen flex-col overflow-hidden">
      <a href="#main-content" className="av-skip-link">
        Skip to main content
      </a>

      <TopBar
        isOnline={isOnline}
        onOpenMobileNav={() => setMobileNavOpen(true)}
        onOpenCommandPalette={() => setCommandPaletteOpen(true)}
        onNavigate={navigate}
      />

      {patientId !== null && (
        <div
          aria-label="Active patient context indicator"
          className="av-surface-subtle flex items-center justify-between border-b px-4 py-1.5 text-xs"
        >
          <div className="flex items-center gap-2">
            <DsBadge tone="info">Active Care Context</DsBadge>
            <span className="av-mono text-[var(--av-text)]">Patient ID #{patientId}</span>
            {entryPathway && (
              <span className="text-[var(--av-text-muted)]">Pathway: {entryPathway}</span>
            )}
          </div>
          <button
            type="button"
            onClick={clearCareContext}
            className="av-focus-ring rounded px-2 py-0.5 text-[11px] font-medium text-[var(--av-text-secondary)] hover:underline"
          >
            Clear Context
          </button>
        </div>
      )}

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <Sidebar
          permittedRoutes={permittedRoutes}
          activePath={currentPath}
          displayRoleLabel={displayRoleLabel}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
          onSelectRoute={navigate}
        />

        <main id="main-content" tabIndex={-1} className="flex min-w-0 flex-1 flex-col overflow-y-auto p-4 sm:p-6">
          <div className="mx-auto w-full max-w-6xl flex-1">
            <Breadcrumbs
              route={activeRoute}
              fallbackLabel={activeRoute ? undefined : "Not Found"}
              onNavigateHome={() => navigate("#/dashboard")}
            />

            <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-xl font-bold tracking-tight text-[var(--av-text)]">
                  {activeRoute
                    ? routeAllowed
                      ? activeRoute.label
                      : "Access Denied"
                    : "Route Not Found"}
                </h1>
                {activeRoute && routeAllowed && (
                  <p className="mt-0.5 text-xs text-[var(--av-text-muted)]">{activeRoute.description}</p>
                )}
              </div>
              {activeRoute && routeAllowed && (
                <DsBadge tone={activeRoute.stage === "Stage 1" ? "success" : "neutral"}>
                  {activeRoute.stage}
                </DsBadge>
              )}
            </header>

            {!isOnline && (
              <AlertBanner
                tone="critical"
                title="Browser Offline"
                message="Network connectivity is unavailable. Mutating clinical and financial actions require a live backend connection."
                className="mb-4"
              />
            )}

            {forbiddenNotice && (
              <AlertBanner
                tone="warning"
                title="403 Forbidden"
                message={forbiddenNotice}
                onDismiss={() => setForbiddenNotice(null)}
                className="mb-4"
              />
            )}

            <ErrorBoundary moduleName={activeRoute?.label || "Application Shell"}>
              {renderMainContent()}
            </ErrorBoundary>
          </div>
        </main>
      </div>

      <footer className="av-surface flex h-8 shrink-0 items-center justify-between border-t px-4 text-[11px] text-[var(--av-text-muted)]">
        <span>
          {branding?.display_name || branding?.hospital_name || "Avinya HMS"} · Stage 1 Shell
        </span>
        <span className="av-mono">{isOnline ? "API Link: Online" : "API Link: Offline"}</span>
      </footer>

      <DsDrawer
        isOpen={mobileNavOpen}
        onClose={() => setMobileNavOpen(false)}
        title="Hospital Navigation"
        side="left"
      >
        <SidebarNavContent
          permittedRoutes={permittedRoutes}
          activePath={currentPath}
          onSelectRoute={navigate}
        />
      </DsDrawer>

      <CommandPalette
        isOpen={commandPaletteOpen}
        permittedRoutes={permittedRoutes}
        onClose={() => setCommandPaletteOpen(false)}
        onSelectRoute={navigate}
      />
    </div>
  );
};
