import React from "react";
import { Lock, RefreshCw, LogOut } from "lucide-react";
import { useAuth } from "../../core/context/AuthContext";
import { usePermissions } from "../../core/context/PermissionsContext";
import { DsBadge, DsButton } from "../../design-system/primitives";

export const AccessRestrictedView: React.FC = () => {
  const { user, logout, reloadUser } = useAuth();
  const { isAuthoritative, displayRoleLabel } = usePermissions();

  return (
    <main className="av-shell flex min-h-screen w-full items-center justify-center p-6">
      <section
        role="alert"
        aria-live="assertive"
        className="av-surface w-full max-w-lg rounded-2xl border p-8 text-center shadow-[var(--av-shadow-md)]"
      >
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--av-warning-border)] bg-[var(--av-warning-soft)] text-[var(--av-warning)]">
          <Lock size={22} aria-hidden="true" />
        </div>

        <DsBadge tone="warning">
          {isAuthoritative ? "0 Permissions Assigned" : "Permission Contract Missing"}
        </DsBadge>

        <h1 className="mt-3 text-lg font-semibold text-[var(--av-text)]">
          Hospital access is not authorized
        </h1>

        <p className="mt-2 text-xs leading-relaxed text-[var(--av-text-muted)]">
          {isAuthoritative
            ? `Your signed-in account (${user?.email || "unknown"}, display role: ${displayRoleLabel}) has an empty effective permission set ([]). No modules are unlocked without explicit backend grants.`
            : `Your session response from /api/auth/me did not include a valid top-level permission list. Access fails closed until the backend authorization contract is verified.`}
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <DsButton variant="secondary" size="md" onClick={() => void reloadUser()}>
            <RefreshCw size={14} aria-hidden="true" />
            Retry Verification
          </DsButton>
          <DsButton variant="outline" size="md" onClick={() => void logout()}>
            <LogOut size={14} aria-hidden="true" />
            Sign Out
          </DsButton>
        </div>
      </section>
    </main>
  );
};
