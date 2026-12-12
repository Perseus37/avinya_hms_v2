import React from "react";
import { ArrowLeft, CheckCircle2, Layers } from "lucide-react";
import { AppRouteSpec } from "../../app/RouteRegistry";
import { usePermissions } from "../../core/context/PermissionsContext";
import { AlertBanner, DsBadge, DsButton, DsCard } from "../../design-system/primitives";

interface ModuleStagePlaceholderProps {
  route: AppRouteSpec;
  onReturnHome: () => void;
}

export const ModuleStagePlaceholder: React.FC<ModuleStagePlaceholderProps> = ({
  route,
  onReturnHome,
}) => {
  const { isSuperuser, hasPermission } = usePermissions();
  const matchedPermissions = route.requiredAnyPermissions.filter(
    (code) => isSuperuser || hasPermission(code)
  );

  return (
    <div className="space-y-5">
      <AlertBanner
        tone="info"
        title={`${route.label} scheduled for ${route.stage}`}
        message="This module's authorization gate is verified in Stage 1, and its full workflow screens will be implemented in its authorized build stage without fabricating clinical or billing data."
      />

      <DsCard
        title={route.label}
        subtitle={route.description}
        actions={<DsBadge tone="neutral">{route.stage}</DsBadge>}
      >
        <div className="grid gap-4 md:grid-cols-2">
          <div className="av-surface-subtle rounded-lg border p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--av-text)]">
              <CheckCircle2 size={15} className="text-[var(--av-success)]" aria-hidden="true" />
              Verified Access Permissions
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {isSuperuser ? (
                <DsBadge tone="info">Superuser Bypass (is_superuser === true)</DsBadge>
              ) : (
                matchedPermissions.map((code) => (
                  <code
                    key={code}
                    className="av-mono rounded border border-[var(--av-border)] bg-[var(--av-surface)] px-2 py-0.5 text-[11px] text-[var(--av-text)]"
                  >
                    {code}
                  </code>
                ))
              )}
            </div>
          </div>

          <div className="av-surface-subtle rounded-lg border p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--av-text)]">
              <Layers size={15} className="text-[var(--av-info)]" aria-hidden="true" />
              Tracked Backend Dependencies
            </div>
            {route.dependencies.length === 0 ? (
              <p className="mt-2 text-xs text-[var(--av-text-muted)]">No open dependencies.</p>
            ) : (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {route.dependencies.map((dep) => (
                  <DsBadge key={dep} tone="warning">
                    {dep}
                  </DsBadge>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="mt-5">
          <DsButton variant="secondary" size="sm" onClick={onReturnHome}>
            <ArrowLeft size={14} aria-hidden="true" />
            Return to Home Cockpit
          </DsButton>
        </div>
      </DsCard>
    </div>
  );
};
