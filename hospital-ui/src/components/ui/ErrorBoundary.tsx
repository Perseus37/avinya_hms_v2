import { Component, ErrorInfo, ReactNode } from "react";
import { AlertOctagon, RotateCcw } from "lucide-react";
import { Button } from "./Button";

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
  moduleName?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Clinical Workstation Render Error Caught:", error, errorInfo);
  }

  public handleReset = () => {
    this.setState({ hasError: false, error: null });
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="av-surface-subtle flex flex-1 flex-col items-center justify-center rounded-xl border p-8 text-center">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--av-critical-border)] bg-[var(--av-critical-soft)] text-[var(--av-critical)]">
            <AlertOctagon size={24} aria-hidden="true" />
          </div>
          <h2 className="text-base font-bold text-[var(--av-text)]">
            {this.props.fallbackTitle || "Workspace Render Exception"}
          </h2>
          <p className="mb-4 mt-1 max-w-md text-xs leading-relaxed text-[var(--av-text-muted)]">
            An isolated rendering error occurred in {this.props.moduleName || "this workspace"}. Your session and other modules remain unaffected.
          </p>
          <div className="av-mono mb-4 max-w-lg overflow-x-auto rounded-lg border border-[var(--av-critical-border)] bg-[var(--av-surface)] p-3 text-[11px] text-[var(--av-critical)]">
            {this.state.error?.message || "Unknown rendering exception"}
          </div>
          <Button onClick={this.handleReset} className="flex items-center gap-1.5 text-xs font-semibold">
            <RotateCcw size={14} aria-hidden="true" />
            <span>Recover Workspace</span>
          </Button>
        </div>
      );
    }

    return this.props.children;
  }
}
