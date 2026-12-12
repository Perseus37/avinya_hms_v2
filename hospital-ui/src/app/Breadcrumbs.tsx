import React from "react";
import { ChevronRight } from "lucide-react";
import { AppRouteSpec } from "./RouteRegistry";

interface BreadcrumbsProps {
  route: AppRouteSpec | null;
  fallbackLabel?: string;
  onNavigateHome: () => void;
}

export const Breadcrumbs: React.FC<BreadcrumbsProps> = ({
  route,
  fallbackLabel,
  onNavigateHome,
}) => (
  <nav aria-label="Breadcrumb" className="mb-3 flex items-center gap-1.5 text-xs text-[var(--av-text-muted)]">
    <button
      type="button"
      onClick={onNavigateHome}
      className="av-focus-ring rounded px-1 py-0.5 hover:text-[var(--av-text)]"
    >
      Avinya HMS
    </button>
    {route ? (
      <>
        <ChevronRight size={13} aria-hidden="true" />
        <span>{route.group}</span>
        <ChevronRight size={13} aria-hidden="true" />
        <span className="font-semibold text-[var(--av-text)]" aria-current="location">
          {route.label}
        </span>
      </>
    ) : (
      fallbackLabel && (
        <>
          <ChevronRight size={13} aria-hidden="true" />
          <span className="font-semibold text-[var(--av-text)]">{fallbackLabel}</span>
        </>
      )
    )}
  </nav>
);
