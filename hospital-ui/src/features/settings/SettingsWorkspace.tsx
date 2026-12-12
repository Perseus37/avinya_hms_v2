import React, { useEffect, useId, useMemo, useState } from "react";
import { Moon, Save, Sun } from "lucide-react";
import { useAuth } from "../../core/context/AuthContext";
import { usePermissions } from "../../core/context/PermissionsContext";
import { useTheme } from "../../design-system/ThemeContext";
import { authService } from "../../services/authService";
import { getTenantRoutingHint } from "../../services/httpClient";
import { getPermittedRoutes } from "../../app/RouteRegistry";
import {
  AlertBanner,
  DsBadge,
  DsButton,
  DsCard,
  SkeletonCard,
} from "../../design-system/primitives";

export const SettingsWorkspace: React.FC = () => {
  const { user } = useAuth();
  const { isSuperuser, effectivePermissions, displayRoleLabel } = usePermissions();
  const { theme, setTheme } = useTheme();

  const permittedRoutes = useMemo(() => getPermittedRoutes(user), [user]);
  const [defaultWorkspace, setDefaultWorkspace] = useState("dashboard");
  const [loadingPrefs, setLoadingPrefs] = useState(true);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsError, setPrefsError] = useState<string | null>(null);
  const [prefsSuccess, setPrefsSuccess] = useState<string | null>(null);
  const [permFilter, setPermFilter] = useState("");

  const workspaceSelectId = useId();
  const filterId = useId();

  useEffect(() => {
    let active = true;
    setLoadingPrefs(true);
    setPrefsError(null);
    authService
      .getPreferences()
      .then((prefs) => {
        if (!active) return;
        if (prefs.theme === "dark" || prefs.theme === "light") {
          setTheme(prefs.theme);
        }
        if (
          prefs.default_workspace &&
          permittedRoutes.some((r) => r.id === prefs.default_workspace)
        ) {
          setDefaultWorkspace(prefs.default_workspace);
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        setPrefsError(err instanceof Error ? err.message : "Unable to load saved user preferences.");
      })
      .finally(() => {
        if (active) setLoadingPrefs(false);
      });
    return () => {
      active = false;
    };
  }, [permittedRoutes, setTheme]);

  const handleSavePreferences = async (event: React.FormEvent) => {
    event.preventDefault();
    setSavingPrefs(true);
    setPrefsError(null);
    setPrefsSuccess(null);
    try {
      await authService.updatePreferences({
        theme,
        default_workspace: defaultWorkspace,
      });
      setPrefsSuccess("Preferences saved to your server profile.");
    } catch (err: unknown) {
      setPrefsError(err instanceof Error ? err.message : "Unable to save preferences.");
    } finally {
      setSavingPrefs(false);
    }
  };

  const permissionList = useMemo(() => {
    const sorted = Array.from(effectivePermissions).sort();
    if (!permFilter.trim()) return sorted;
    const q = permFilter.trim().toLowerCase();
    return sorted.filter((code) => code.toLowerCase().includes(q));
  }, [effectivePermissions, permFilter]);

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        {loadingPrefs ? (
          <SkeletonCard lines={4} />
        ) : (
          <DsCard
            title="Interface Theme & Default Workspace"
            subtitle="Synced with PATCH /api/auth/me/preferences"
          >
            <form onSubmit={handleSavePreferences} className="space-y-5">
              {prefsError && <AlertBanner tone="warning" title="Preference sync notice" message={prefsError} />}
              {prefsSuccess && <AlertBanner tone="success" title="Saved" message={prefsSuccess} />}

              <div>
                <div className="mb-2 text-xs font-semibold text-[var(--av-text-secondary)]">
                  Interface Theme
                </div>
                <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Interface theme">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={theme === "light"}
                    onClick={() => setTheme("light")}
                    className={`av-focus-ring flex items-center gap-2.5 rounded-xl border p-3 text-left text-xs transition-colors ${
                      theme === "light"
                        ? "border-[var(--av-primary)] bg-[var(--av-primary-soft)] font-semibold text-[var(--av-text)]"
                        : "border-[var(--av-border)] bg-[var(--av-surface-subtle)] text-[var(--av-text-muted)]"
                    }`}
                  >
                    <Sun size={16} aria-hidden="true" />
                    <div>
                      <div>Daylight Clinical</div>
                      <div className="text-[11px] font-normal text-[var(--av-text-muted)]">High-contrast light</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={theme === "dark"}
                    onClick={() => setTheme("dark")}
                    className={`av-focus-ring flex items-center gap-2.5 rounded-xl border p-3 text-left text-xs transition-colors ${
                      theme === "dark"
                        ? "border-[var(--av-primary)] bg-[var(--av-primary-soft)] font-semibold text-[var(--av-text)]"
                        : "border-[var(--av-border)] bg-[var(--av-surface-subtle)] text-[var(--av-text-muted)]"
                    }`}
                  >
                    <Moon size={16} aria-hidden="true" />
                    <div>
                      <div>Low-Glare Night</div>
                      <div className="text-[11px] font-normal text-[var(--av-text-muted)]">Dark ward mode</div>
                    </div>
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor={workspaceSelectId}
                  className="mb-1.5 block text-xs font-semibold text-[var(--av-text-secondary)]"
                >
                  Preferred Landing Workspace
                </label>
                <select
                  id={workspaceSelectId}
                  value={defaultWorkspace}
                  onChange={(e) => setDefaultWorkspace(e.target.value)}
                  className="av-focus-ring w-full rounded-lg border border-[var(--av-border-strong)] bg-[var(--av-surface-subtle)] px-3 py-2 text-xs text-[var(--av-text)]"
                >
                  {permittedRoutes.map((route) => (
                    <option key={route.id} value={route.id}>
                      {route.label} ({route.group})
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-[var(--av-text-muted)]">
                  Only workspaces authorized by your backend permissions can be selected.
                </p>
              </div>

              <DsButton type="submit" variant="primary" size="md" isLoading={savingPrefs}>
                <Save size={14} aria-hidden="true" />
                Save Preferences
              </DsButton>
            </form>
          </DsCard>
        )}

        <DsCard
          title="Authoritative Session & Permission Audit"
          subtitle="Read-only reflection of GET /api/auth/me"
        >
          <dl className="mb-4 space-y-2 rounded-lg border border-[var(--av-border)] bg-[var(--av-surface-subtle)] p-3 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--av-text-muted)]">Account</dt>
              <dd className="av-mono text-[var(--av-text)]">{user?.email}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--av-text-muted)]">Display Role Label</dt>
              <dd className="text-[var(--av-text)]">{displayRoleLabel}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--av-text-muted)]">Subdomain Routing Hint</dt>
              <dd className="av-mono text-[var(--av-text-muted)]">{getTenantRoutingHint()}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--av-text-muted)]">Authority Mode</dt>
              <dd>
                <DsBadge tone={isSuperuser ? "info" : "success"}>
                  {isSuperuser ? "is_superuser === true" : "Top-level user.permissions[]"}
                </DsBadge>
              </dd>
            </div>
          </dl>

          <div className="mb-3">
            <label htmlFor={filterId} className="sr-only">
              Filter granted permissions
            </label>
            <input
              id={filterId}
              type="search"
              value={permFilter}
              onChange={(e) => setPermFilter(e.target.value)}
              placeholder="Filter permission codes (e.g. patients:read)..."
              className="av-focus-ring av-mono w-full rounded-lg border border-[var(--av-border-strong)] bg-[var(--av-surface-subtle)] px-3 py-1.5 text-xs text-[var(--av-text)]"
            />
          </div>

          <div className="max-h-56 overflow-y-auto rounded-lg border border-[var(--av-border)] p-3">
            {isSuperuser && !permFilter.trim() && (
              <p className="mb-2 text-[11px] text-[var(--av-text-muted)]">
                Wildcard access granted via strict <code>is_superuser === true</code>.
              </p>
            )}
            <div className="flex flex-wrap gap-1.5">
              {permissionList.length === 0 ? (
                <span className="text-xs text-[var(--av-text-muted)]">No matching permissions.</span>
              ) : (
                permissionList.map((code) => (
                  <code
                    key={code}
                    className="av-mono rounded border border-[var(--av-border)] bg-[var(--av-surface-subtle)] px-2 py-0.5 text-[11px] text-[var(--av-text)]"
                  >
                    {code}
                  </code>
                ))
              )}
            </div>
          </div>
        </DsCard>
      </div>
    </div>
  );
};
