"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  WifiOff,
  AlertTriangle,
  RefreshCw,
  Home,
  ChevronDown,
  Loader2,
} from "lucide-react";

/**
 * Branded Claude Terracotta editorial state screen for:
 * - State A ("offline"): Backend / API unreachable (ERR_CONNECTION_REFUSED)
 * - State B ("error"): Unexpected UI runtime error (ErrorBoundary / Next.js error.js)
 */
export function SystemStateScreen({
  variant = "offline",
  error = null,
  onRetry,
  onReset,
}) {
  const [isRetrying, setIsRetrying] = useState(false);
  const [showDetails, setShowDetails] = useState(false);

  const isOffline = variant === "offline";

  const handlePrimaryAction = async () => {
    if (isOffline && onRetry) {
      setIsRetrying(true);
      try {
        await onRetry();
      } finally {
        setIsRetrying(false);
      }
      return;
    }
    if (onReset) {
      onReset();
      return;
    }
    if (typeof window !== "undefined") {
      window.location.reload();
    }
  };

  const errorSummary =
    error?.message ||
    (typeof error === "string" ? error : "An unexpected rendering error occurred.");

  return (
    <div className="min-h-dvh w-full bg-canvas text-text-primary flex items-center justify-center p-4 sm:p-6 font-sans select-none">
      <div className="w-full max-w-md rounded-2xl border border-border-subtle bg-surface shadow-sm p-6 sm:p-7 space-y-5">
        {/* Status Badge */}
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-accent-soft border border-accent/25 text-accent font-mono text-[11px] font-semibold">
            {isOffline ? (
              <WifiOff size={12} className="shrink-0" />
            ) : (
              <AlertTriangle size={12} className="shrink-0" />
            )}
            <span>{isOffline ? "Connection Interrupted" : "Workspace Error"}</span>
          </span>

          <div className="w-7 h-7 rounded-full bg-accent/12 border border-accent/30 flex items-center justify-center text-accent font-extrabold text-xs">
            N
          </div>
        </div>

        {/* Title & Explanation */}
        <div className="space-y-2">
          <h1 className="text-lg sm:text-xl font-bold tracking-tight text-text-primary">
            {isOffline
              ? "Unable to reach NexusNode server"
              : "Something went wrong in this view"}
          </h1>
          <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
            {isOffline
              ? "The backend API at localhost:5000 is not responding. Start the backend service and retry."
              : "An unexpected UI exception interrupted rendering. Your documents and session remain safe."}
          </p>
        </div>

        {/* Expandable Error Details (State B) */}
        {!isOffline && (
          <div className="rounded-xl border border-border-subtle bg-surface-elevated/60 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowDetails((prev) => !prev)}
              className="w-full px-3 py-2 flex items-center justify-between text-[11px] font-mono font-semibold text-text-secondary hover:text-text-primary cursor-pointer"
            >
              <span>Error details</span>
              <ChevronDown
                size={13}
                className={`transition-transform duration-150 ${
                  showDetails ? "rotate-180" : ""
                }`}
              />
            </button>
            {showDetails && (
              <div className="px-3 pb-2.5 pt-0.5 border-t border-border-subtle">
                <p className="font-mono text-[11px] text-text-muted break-words select-text">
                  {errorSummary}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Primary & Secondary Actions */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={handlePrimaryAction}
            disabled={isRetrying}
            className="flex-1 h-10 px-4 rounded-xl bg-accent text-accent-fg text-xs font-semibold flex items-center justify-center gap-2 hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60 shadow-xs"
          >
            {isRetrying ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                <span>Retrying...</span>
              </>
            ) : (
              <>
                <RefreshCw size={14} />
                <span>{isOffline ? "Retry Connection" : "Reload Workspace"}</span>
              </>
            )}
          </button>

          <Link
            href="/"
            className="h-10 px-4 rounded-xl border border-border-subtle bg-surface-elevated hover:bg-surface text-xs font-semibold text-text-primary flex items-center justify-center gap-1.5 transition-colors"
          >
            <Home size={13} />
            <span>{isOffline ? "Back to Home" : "Return Home"}</span>
          </Link>
        </div>
      </div>
    </div>
  );
}

/**
 * React Error Boundary to prevent blank screens on component render exceptions
 */
export class WorkspaceErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error("[WorkspaceErrorBoundary] Caught render error:", error, info);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
    this.props.onReset?.();
  };

  render() {
    if (this.state.hasError) {
      return (
        <SystemStateScreen
          variant="error"
          error={this.state.error}
          onReset={this.handleReset}
        />
      );
    }
    return this.props.children;
  }
}

export default SystemStateScreen;
