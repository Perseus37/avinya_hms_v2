import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { ArrowRight, Search } from "lucide-react";
import { AppRouteSpec, ROUTE_ICONS } from "./RouteRegistry";

interface CommandPaletteProps {
  isOpen: boolean;
  permittedRoutes: AppRouteSpec[];
  onClose: () => void;
  onSelectRoute: (path: string) => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  permittedRoutes,
  onClose,
  onSelectRoute,
}) => {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const titleId = useId();

  const filteredRoutes = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return permittedRoutes;
    return permittedRoutes.filter(
      (route) =>
        route.label.toLowerCase().includes(q) ||
        route.group.toLowerCase().includes(q) ||
        route.id.toLowerCase().includes(q)
    );
  }, [permittedRoutes, query]);

  useEffect(() => {
    if (!isOpen) {
      setQuery("");
      setSelectedIndex(0);
      return;
    }
    const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  if (!isOpen) return null;

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (filteredRoutes.length > 0) {
        setSelectedIndex((prev) => (prev + 1) % filteredRoutes.length);
      }
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (filteredRoutes.length > 0) {
        setSelectedIndex((prev) => (prev - 1 + filteredRoutes.length) % filteredRoutes.length);
      }
      return;
    }
    if (event.key === "Enter" && filteredRoutes[selectedIndex]) {
      event.preventDefault();
      onSelectRoute(filteredRoutes[selectedIndex].path);
      onClose();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-20"
    >
      <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]" onClick={onClose} />
      <div className="av-surface relative z-10 flex max-h-[70vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border shadow-[var(--av-shadow-md)]">
        <h2 id={titleId} className="sr-only">
          Quick Workspace Navigation
        </h2>
        <div className="flex items-center border-b border-[var(--av-border)] px-4 py-3">
          <Search size={16} className="mr-2.5 text-[var(--av-text-muted)]" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Filter authorized workspaces..."
            aria-label="Filter authorized workspaces"
            className="w-full bg-transparent text-sm text-[var(--av-text)] placeholder:text-[var(--av-text-muted)] focus:outline-none"
          />
          <kbd className="av-mono rounded border border-[var(--av-border)] px-1.5 py-0.5 text-[10px] text-[var(--av-text-muted)]">
            Esc
          </kbd>
        </div>

        <div className="overflow-y-auto p-2">
          {filteredRoutes.length === 0 ? (
            <div className="px-3 py-6 text-center text-xs text-[var(--av-text-muted)]">
              No authorized workspace matches &ldquo;{query}&rdquo;.
            </div>
          ) : (
            <ul role="listbox" aria-label="Authorized workspaces" className="space-y-1">
              {filteredRoutes.map((route, idx) => {
                const Icon = ROUTE_ICONS[route.id];
                const isSelected = idx === selectedIndex;
                return (
                  <li key={route.id} role="option" aria-selected={isSelected}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectRoute(route.path);
                        onClose();
                      }}
                      onMouseEnter={() => setSelectedIndex(idx)}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs transition-colors ${
                        isSelected
                          ? "bg-[var(--av-primary-soft)] text-[var(--av-primary-text)]"
                          : "text-[var(--av-text-secondary)] hover:bg-[var(--av-surface-subtle)]"
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon size={15} aria-hidden="true" />
                        <span>
                          <span className="font-semibold text-[var(--av-text)]">{route.label}</span>
                          <span className="ml-2 text-[11px] text-[var(--av-text-muted)]">{route.group}</span>
                        </span>
                      </span>
                      <ArrowRight size={13} aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
