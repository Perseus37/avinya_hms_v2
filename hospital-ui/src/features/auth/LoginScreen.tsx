import React, { useId, useState } from "react";
import { Activity, ArrowLeft, Key, KeyRound, ShieldCheck, Unlock } from "lucide-react";
import { useAuth } from "../../core/context/AuthContext";
import { useTenantBranding } from "../../core/context/TenantBrandingContext";
import { authService } from "../../services/authService";
import { getAccessToken, getTenantRoutingHint } from "../../services/httpClient";
import { AlertBanner, DsButton } from "../../design-system/primitives";

type AuthMode = "login" | "unlock" | "forgot_password";

export const LoginScreen: React.FC = () => {
  const {
    login,
    verifyMfa,
    reloadUser,
    isLoading,
    sessionExpiredMessage,
    authError,
    clearSessionNotice,
  } = useAuth();
  const { branding } = useTenantBranding();

  const detectedHint = getTenantRoutingHint();
  const [authMode, setAuthMode] = useState<AuthMode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [hospitalSlug, setHospitalSlug] = useState(detectedHint !== "default" ? detectedHint : "");
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [actionLoading, setActionLoading] = useState(false);

  const [mfaToken, setMfaToken] = useState<string | null>(null);
  const [mfaSetupRequired, setMfaSetupRequired] = useState(false);
  const [mfaCode, setMfaCode] = useState("");

  const emailId = useId();
  const passwordId = useId();
  const slugId = useId();
  const mfaId = useId();
  const recoveryEmailId = useId();

  const switchMode = (mode: AuthMode) => {
    setAuthMode(mode);
    setErrorMessage("");
    setSuccessMessage("");
    clearSessionNotice();
  };

  const handleLoginSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");
    clearSessionNotice();
    try {
      const res = await login(email, password, hospitalSlug.trim() || undefined);
      if ((res.mfaRequired || res.mfaSetupRequired) && res.mfaToken) {
        setMfaToken(res.mfaToken);
        setMfaSetupRequired(Boolean(res.mfaSetupRequired));
      }
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Authentication failed. Check credentials.");
    }
  };

  const handleMfaSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");
    if (!mfaToken) return;
    try {
      await verifyMfa(mfaToken, mfaCode);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Invalid verification code.");
    }
  };

  const handleUnlockSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");
    setActionLoading(true);
    try {
      const res = await authService.requestUnlock(email);
      setSuccessMessage(res.message || "Unlock instructions sent if the account is registered.");
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Unable to submit unlock request.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleForgotSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");
    setActionLoading(true);
    try {
      const res = await authService.requestPasswordReset(email);
      setSuccessMessage(res.message || "Password reset instructions dispatched if the account is registered.");
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Unable to submit password reset request.");
    } finally {
      setActionLoading(false);
    }
  };

  const hospitalTitle = branding?.display_name || branding?.hospital_name || "Avinya HMS";
  const canRetrySession = Boolean(authError && getAccessToken());

  return (
    <main className="av-shell flex min-h-screen w-full items-center justify-center p-4 sm:p-6">
      <section
        aria-label="Hospital Staff Sign In"
        className="av-surface w-full max-w-md rounded-2xl border p-6 shadow-[var(--av-shadow-md)] sm:p-8"
      >
        <div className="mb-6 flex flex-col items-center text-center">
          {branding?.logo_url ? (
            <img src={branding.logo_url} alt="" className="mb-3 h-12 w-12 rounded-xl object-contain" />
          ) : (
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--av-primary)] text-white shadow-sm">
              <Activity size={24} aria-hidden="true" />
            </div>
          )}
          <h1 className="text-lg font-bold tracking-tight text-[var(--av-text)]">{hospitalTitle}</h1>
          <p className="mt-1 text-xs text-[var(--av-text-muted)]">
            {branding?.tagline || "Hospital Operations & Clinical Portal"}
          </p>
        </div>

        <div className="space-y-3">
          {sessionExpiredMessage && (
            <AlertBanner
              tone="warning"
              title="Session expired"
              message={sessionExpiredMessage}
              onDismiss={clearSessionNotice}
            />
          )}

          {authError && (
            <AlertBanner
              tone="critical"
              title="Session verification failed"
              message={authError}
              action={
                canRetrySession ? (
                  <DsButton size="sm" variant="secondary" onClick={() => void reloadUser()}>
                    Retry Session Check
                  </DsButton>
                ) : undefined
              }
            />
          )}

          {errorMessage && <AlertBanner tone="critical" title="Sign-in error" message={errorMessage} />}
          {successMessage && <AlertBanner tone="success" title="Request submitted" message={successMessage} />}
        </div>

        {authMode === "login" && !mfaToken && (
          <form onSubmit={handleLoginSubmit} className="mt-5 space-y-4">
            <div>
              <label htmlFor={emailId} className="mb-1 block text-xs font-semibold text-[var(--av-text-secondary)]">
                Staff Email Address
              </label>
              <input
                id={emailId}
                type="email"
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="clinician@hospital.org"
                required
                className="av-focus-ring av-mono w-full rounded-lg border border-[var(--av-border-strong)] bg-[var(--av-surface-subtle)] px-3 py-2 text-sm text-[var(--av-text)]"
              />
            </div>

            <div>
              <label htmlFor={passwordId} className="mb-1 block text-xs font-semibold text-[var(--av-text-secondary)]">
                Password
              </label>
              <input
                id={passwordId}
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                required
                className="av-focus-ring w-full rounded-lg border border-[var(--av-border-strong)] bg-[var(--av-surface-subtle)] px-3 py-2 text-sm text-[var(--av-text)]"
              />
            </div>

            <div>
              <label htmlFor={slugId} className="mb-1 block text-xs font-semibold text-[var(--av-text-muted)]">
                Hospital Routing Hint (Optional)
              </label>
              <input
                id={slugId}
                type="text"
                value={hospitalSlug}
                onChange={(e) => setHospitalSlug(e.target.value)}
                placeholder="Subdomain hint (e.g. default); host header used when blank"
                className="av-focus-ring av-mono w-full rounded-lg border border-[var(--av-border)] bg-[var(--av-surface-subtle)] px-3 py-2 text-xs text-[var(--av-text)]"
              />
            </div>

            <DsButton type="submit" variant="primary" size="lg" isLoading={isLoading} className="w-full">
              Sign In to Hospital Workspace
            </DsButton>

            <div className="flex items-center justify-between pt-1 text-xs text-[var(--av-text-muted)]">
              <button
                type="button"
                onClick={() => switchMode("unlock")}
                className="av-focus-ring inline-flex items-center gap-1 rounded px-1 py-0.5 hover:text-[var(--av-primary-text)]"
              >
                <Unlock size={13} aria-hidden="true" />
                Account Locked?
              </button>
              <button
                type="button"
                onClick={() => switchMode("forgot_password")}
                className="av-focus-ring inline-flex items-center gap-1 rounded px-1 py-0.5 hover:text-[var(--av-primary-text)]"
              >
                <Key size={13} aria-hidden="true" />
                Forgot Password?
              </button>
            </div>
          </form>
        )}

        {authMode === "login" && mfaToken && (
          <form onSubmit={handleMfaSubmit} className="mt-5 space-y-4">
            <AlertBanner
              tone="info"
              title={mfaSetupRequired ? "MFA enrollment verification" : "Multi-factor authentication required"}
              message="Enter the 6-digit authenticator code or recovery code to complete sign-in."
            />

            <div>
              <label htmlFor={mfaId} className="mb-1 block text-xs font-semibold text-[var(--av-text-secondary)]">
                Authenticator / Recovery Code
              </label>
              <input
                id={mfaId}
                type="text"
                inputMode="numeric"
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
                placeholder="000000"
                maxLength={16}
                required
                autoFocus
                className="av-focus-ring av-mono w-full rounded-lg border border-[var(--av-border-strong)] bg-[var(--av-surface-subtle)] px-3 py-2.5 text-center text-lg tracking-widest text-[var(--av-text)]"
              />
            </div>

            <DsButton type="submit" variant="primary" size="lg" isLoading={isLoading} className="w-full">
              <KeyRound size={15} aria-hidden="true" />
              Verify Code &amp; Continue
            </DsButton>

            <button
              type="button"
              onClick={() => {
                setMfaToken(null);
                setMfaCode("");
                setErrorMessage("");
              }}
              className="av-focus-ring flex w-full items-center justify-center gap-1.5 rounded py-1 text-xs text-[var(--av-text-muted)] hover:text-[var(--av-text)]"
            >
              <ArrowLeft size={13} aria-hidden="true" />
              Back to password sign-in
            </button>
          </form>
        )}

        {(authMode === "unlock" || authMode === "forgot_password") && (
          <form
            onSubmit={authMode === "unlock" ? handleUnlockSubmit : handleForgotSubmit}
            className="mt-5 space-y-4"
          >
            <AlertBanner
              tone={authMode === "unlock" ? "warning" : "info"}
              title={authMode === "unlock" ? "Self-service account unlock" : "Password reset request"}
              message={
                authMode === "unlock"
                  ? "Enter your staff email address to request a one-time unlock link."
                  : "Enter your staff email address to receive single-use password reset instructions."
              }
            />

            <div>
              <label htmlFor={recoveryEmailId} className="mb-1 block text-xs font-semibold text-[var(--av-text-secondary)]">
                Staff Email Address
              </label>
              <input
                id={recoveryEmailId}
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="clinician@hospital.org"
                required
                autoFocus
                className="av-focus-ring av-mono w-full rounded-lg border border-[var(--av-border-strong)] bg-[var(--av-surface-subtle)] px-3 py-2 text-sm text-[var(--av-text)]"
              />
            </div>

            <DsButton type="submit" variant="primary" size="lg" isLoading={actionLoading} className="w-full">
              {authMode === "unlock" ? "Send Unlock Instructions" : "Send Reset Instructions"}
            </DsButton>

            <button
              type="button"
              onClick={() => switchMode("login")}
              className="av-focus-ring flex w-full items-center justify-center gap-1.5 rounded py-1 text-xs text-[var(--av-text-muted)] hover:text-[var(--av-text)]"
            >
              <ArrowLeft size={13} aria-hidden="true" />
              Back to Login
            </button>
          </form>
        )}

        <footer className="mt-6 flex items-center justify-center gap-1.5 border-t border-[var(--av-border)] pt-4 text-[11px] text-[var(--av-text-muted)]">
          <ShieldCheck size={13} className="text-[var(--av-success)]" aria-hidden="true" />
          <span>Backend-authoritative tenant &amp; permission session</span>
        </footer>
      </section>
    </main>
  );
};
