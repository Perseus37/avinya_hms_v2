import React, { useEffect, useId, useRef } from "react";
import clsx from "clsx";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  FileSearch,
  Info,
  Lock,
  RefreshCw,
  ShieldAlert,
  X,
} from "lucide-react";

export interface DsButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "danger" | "ghost" | "outline";
  size?: "sm" | "md" | "lg";
  isLoading?: boolean;
}

export const DsButton: React.FC<DsButtonProps> = ({
  children,
  className,
  variant = "primary",
  size = "md",
  isLoading = false,
  disabled,
  type = "button",
  ...props
}) => {
  const sizeClass = {
    sm: "h-8 px-3 text-xs",
    md: "h-9 px-4 text-sm",
    lg: "h-10 px-5 text-sm",
  }[size];

  const variantClass = {
    primary: "bg-[var(--av-primary)] hover:bg-[var(--av-primary-hover)] text-white font-semibold border border-transparent",
    secondary: "bg-[var(--av-surface-subtle)] hover:bg-[var(--av-border)] text-[var(--av-text)] border border-[var(--av-border-strong)] font-medium",
    danger: "bg-[var(--av-critical)] text-white hover:opacity-90 border border-transparent font-semibold",
    ghost: "bg-transparent hover:bg-[var(--av-surface-subtle)] text-[var(--av-text-secondary)] border border-transparent font-medium",
    outline: "bg-transparent hover:bg-[var(--av-surface-subtle)] text-[var(--av-text)] border border-[var(--av-border-strong)] font-medium",
  }[variant];

  return (
    <button
      type={type}
      disabled={disabled || isLoading}
      className={clsx(
        "av-focus-ring inline-flex items-center justify-center gap-2 rounded-lg transition-colors disabled:pointer-events-none disabled:opacity-50",
        sizeClass,
        variantClass,
        className
      )}
      {...props}
    >
      {isLoading ? (
        <>
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
          <span>Working...</span>
        </>
      ) : (
        children
      )}
    </button>
  );
};

export interface DsBadgeProps {
  children: React.ReactNode;
  tone?: "neutral" | "success" | "warning" | "critical" | "info";
  className?: string;
}

export const DsBadge: React.FC<DsBadgeProps> = ({ children, tone = "neutral", className }) => {
  const toneClass = {
    neutral: "bg-[var(--av-surface-subtle)] text-[var(--av-text-secondary)] border-[var(--av-border)]",
    success: "bg-[var(--av-success-soft)] text-[var(--av-success)] border-[var(--av-success-border)]",
    warning: "bg-[var(--av-warning-soft)] text-[var(--av-warning)] border-[var(--av-warning-border)]",
    critical: "bg-[var(--av-critical-soft)] text-[var(--av-critical)] border-[var(--av-critical-border)]",
    info: "bg-[var(--av-info-soft)] text-[var(--av-info)] border-[var(--av-info-border)]",
  }[tone];

  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
        toneClass,
        className
      )}
    >
      {children}
    </span>
  );
};

export interface DsCardProps {
  title?: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export const DsCard: React.FC<DsCardProps> = ({ title, subtitle, actions, children, className }) => (
  <section
    className={clsx(
      "av-surface rounded-xl border shadow-[var(--av-shadow-sm)]",
      className
    )}
  >
    {(title || subtitle || actions) && (
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--av-border)] px-5 py-4">
        <div className="min-w-0">
          {title && <h2 className="text-sm font-semibold text-[var(--av-text)]">{title}</h2>}
          {subtitle && <p className="mt-0.5 text-xs text-[var(--av-text-muted)]">{subtitle}</p>}
        </div>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </header>
    )}
    <div className="p-5">{children}</div>
  </section>
);

export interface AlertBannerProps {
  tone: "info" | "success" | "warning" | "critical";
  title?: string;
  message: string;
  onDismiss?: () => void;
  action?: React.ReactNode;
  className?: string;
}

export const AlertBanner: React.FC<AlertBannerProps> = ({
  tone,
  title,
  message,
  onDismiss,
  action,
  className,
}) => {
  const styles = {
    info: {
      box: "bg-[var(--av-info-soft)] border-[var(--av-info-border)] text-[var(--av-info)]",
      Icon: Info,
      label: "Information",
      role: "status" as const,
    },
    success: {
      box: "bg-[var(--av-success-soft)] border-[var(--av-success-border)] text-[var(--av-success)]",
      Icon: CheckCircle2,
      label: "Confirmed",
      role: "status" as const,
    },
    warning: {
      box: "bg-[var(--av-warning-soft)] border-[var(--av-warning-border)] text-[var(--av-warning)]",
      Icon: AlertTriangle,
      label: "Attention",
      role: "alert" as const,
    },
    critical: {
      box: "bg-[var(--av-critical-soft)] border-[var(--av-critical-border)] text-[var(--av-critical)]",
      Icon: AlertCircle,
      label: "Error",
      role: "alert" as const,
    },
  }[tone];

  const Icon = styles.Icon;

  return (
    <div
      role={styles.role}
      aria-live={tone === "critical" || tone === "warning" ? "assertive" : "polite"}
      className={clsx("flex items-start gap-3 rounded-lg border px-3.5 py-2.5 text-xs", styles.box, className)}
    >
      <Icon size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <div className="font-semibold">
          <span className="sr-only">{styles.label}: </span>
          {title || styles.label}
        </div>
        <p className="mt-0.5 leading-relaxed text-[var(--av-text)]">{message}</p>
        {action && <div className="mt-2">{action}</div>}
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="av-focus-ring rounded p-1 text-[var(--av-text-muted)] hover:text-[var(--av-text)]"
        >
          <X size={14} />
        </button>
      )}
    </div>
  );
};

export const SkeletonLine: React.FC<{ className?: string }> = ({ className }) => (
  <div className={clsx("h-3 animate-pulse rounded bg-[var(--av-border)]", className)} />
);

export const SkeletonCard: React.FC<{ lines?: number }> = ({ lines = 3 }) => (
  <div className="av-surface rounded-xl border p-5" aria-busy="true" aria-label="Loading section">
    <SkeletonLine className="mb-4 h-4 w-1/3" />
    <div className="space-y-2.5">
      {Array.from({ length: lines }).map((_, idx) => (
        <SkeletonLine key={idx} className={idx === lines - 1 ? "w-2/3" : "w-full"} />
      ))}
    </div>
  </div>
);

export const AppBootstrapSkeleton: React.FC<{ label?: string }> = ({
  label = "Verifying authenticated hospital session...",
}) => (
  <div
    className="av-shell flex h-screen w-screen flex-col items-center justify-center p-6"
    role="status"
    aria-live="polite"
    aria-busy="true"
  >
    <div className="av-surface w-full max-w-sm rounded-xl border p-6 text-center shadow-[var(--av-shadow-md)]">
      <div className="mx-auto mb-3 h-7 w-7 animate-spin rounded-full border-2 border-[var(--av-border-strong)] border-t-[var(--av-primary)]" />
      <p className="text-sm font-semibold text-[var(--av-text)]">Avinya HMS</p>
      <p className="mt-1 text-xs text-[var(--av-text-muted)]">{label}</p>
    </div>
  </div>
);

export const EmptyState: React.FC<{
  title: string;
  description: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
}> = ({ title, description, action, icon }) => (
  <div className="av-surface-subtle flex flex-col items-center justify-center rounded-xl border border-dashed px-6 py-10 text-center">
    <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--av-border)] bg-[var(--av-surface)] text-[var(--av-text-muted)]">
      {icon || <FileSearch size={20} />}
    </div>
    <h3 className="text-sm font-semibold text-[var(--av-text)]">{title}</h3>
    <p className="mt-1 max-w-md text-xs leading-relaxed text-[var(--av-text-muted)]">{description}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const ErrorState: React.FC<{
  title?: string;
  message: string;
  onRetry?: () => void;
}> = ({ title = "Unable to load data", message, onRetry }) => (
  <div
    role="alert"
    className="rounded-xl border border-[var(--av-critical-border)] bg-[var(--av-critical-soft)] p-6 text-center"
  >
    <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--av-critical-border)] bg-[var(--av-surface)] text-[var(--av-critical)]">
      <AlertCircle size={20} />
    </div>
    <h3 className="text-sm font-semibold text-[var(--av-text)]">{title}</h3>
    <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[var(--av-text-secondary)]">{message}</p>
    {onRetry && (
      <div className="mt-4">
        <DsButton variant="secondary" size="sm" onClick={onRetry}>
          <RefreshCw size={14} />
          Retry
        </DsButton>
      </div>
    )}
  </div>
);

export const PermissionDeniedState: React.FC<{
  title?: string;
  message: string;
  requiredPermissions?: string[];
  primaryAction?: React.ReactNode;
}> = ({
  title = "403 — Access Not Permitted",
  message,
  requiredPermissions,
  primaryAction,
}) => (
  <section
    role="alert"
    className="av-surface mx-auto my-8 max-w-xl rounded-xl border p-8 text-center shadow-[var(--av-shadow-sm)]"
  >
    <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--av-warning-border)] bg-[var(--av-warning-soft)] text-[var(--av-warning)]">
      <Lock size={22} />
    </div>
    <DsBadge tone="warning">Authorization Required</DsBadge>
    <h2 className="mt-3 text-lg font-semibold text-[var(--av-text)]">{title}</h2>
    <p className="mt-2 text-xs leading-relaxed text-[var(--av-text-muted)]">{message}</p>
    {requiredPermissions && requiredPermissions.length > 0 && (
      <div className="mt-4 rounded-lg border border-[var(--av-border)] bg-[var(--av-surface-subtle)] p-3 text-left">
        <div className="text-[11px] font-semibold text-[var(--av-text-secondary)]">
          Required backend permission scope (any of):
        </div>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {requiredPermissions.map((code) => (
            <code
              key={code}
              className="av-mono rounded border border-[var(--av-border)] bg-[var(--av-surface)] px-2 py-0.5 text-[11px] text-[var(--av-text)]"
            >
              {code}
            </code>
          ))}
        </div>
      </div>
    )}
    {primaryAction && <div className="mt-5 flex justify-center gap-2">{primaryAction}</div>}
  </section>
);

export const NotFoundState: React.FC<{
  routePath: string;
  onGoHome: () => void;
}> = ({ routePath, onGoHome }) => (
  <section className="av-surface mx-auto my-8 max-w-lg rounded-xl border p-8 text-center shadow-[var(--av-shadow-sm)]">
    <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--av-border)] bg-[var(--av-surface-subtle)] text-[var(--av-text-muted)]">
      <ShieldAlert size={22} />
    </div>
    <DsBadge tone="neutral">404 — Route Not Found</DsBadge>
    <h2 className="mt-3 text-lg font-semibold text-[var(--av-text)]">Workspace route not recognized</h2>
    <p className="mt-2 text-xs leading-relaxed text-[var(--av-text-muted)]">
      The requested route <code className="av-mono text-[var(--av-text)]">{routePath}</code> is not registered in this Hospital UI.
    </p>
    <div className="mt-5">
      <DsButton variant="primary" size="sm" onClick={onGoHome}>
        Return to Authorized Cockpit
      </DsButton>
    </div>
  </section>
);

export const DsDrawer: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  title: string;
  side?: "left" | "right";
  children: React.ReactNode;
}> = ({ isOpen, onClose, title, side = "right", children }) => {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    const timer = window.setTimeout(() => {
      panelRef.current?.focus();
    }, 10);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKeyDown);
      prevFocus?.focus?.();
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 flex"
    >
      <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]" onClick={onClose} />
      <div
        ref={panelRef}
        tabIndex={-1}
        className={clsx(
          "av-surface relative z-10 flex h-full w-full max-w-sm flex-col border shadow-[var(--av-shadow-md)] focus:outline-none",
          side === "right" ? "ml-auto border-l" : "mr-auto border-r"
        )}
      >
        <header className="flex items-center justify-between border-b border-[var(--av-border)] px-4 py-3.5">
          <h2 id={titleId} className="text-sm font-semibold text-[var(--av-text)]">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="av-focus-ring rounded-lg p-1.5 text-[var(--av-text-muted)] hover:bg-[var(--av-surface-subtle)] hover:text-[var(--av-text)]"
          >
            <X size={16} />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto p-4">{children}</div>
      </div>
    </div>
  );
};
