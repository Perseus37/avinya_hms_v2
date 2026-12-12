import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { UserProfile } from "../../types";
import { authService } from "../../services/authService";
import { ApiRequestError, clearAccessSession, getAccessToken } from "../../services/httpClient";

export interface LoginStepResult {
  mfaRequired?: boolean;
  mfaSetupRequired?: boolean;
  mfaToken?: string;
}

interface AuthContextType {
  user: UserProfile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  sessionExpiredMessage: string | null;
  authError: string | null;
  clearSessionNotice: () => void;
  login: (email: string, pass: string, slug?: string) => Promise<LoginStepResult>;
  verifyMfa: (mfaToken: string, code: string) => Promise<void>;
  logout: () => Promise<void>;
  reloadUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [sessionExpiredMessage, setSessionExpiredMessage] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const fetchCurrentUser = useCallback(async () => {
    const token = getAccessToken();
    if (!token) {
      setUser(null);
      setAuthError(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setAuthError(null);

    try {
      const profile = await authService.getMe();
      setUser(profile);
      setSessionExpiredMessage(null);
    } catch (err: unknown) {
      if (err instanceof ApiRequestError && err.isUnauthorized) {
        // /api/auth/me intentionally bypasses automatic 401 refresh inside httpRequest;
        // attempt one explicit session refresh during bootstrap for clean recovery.
        try {
          const refreshed = await authService.refreshSession();
          if (refreshed) {
            const recoveredProfile = await authService.getMe();
            setUser(recoveredProfile);
            setSessionExpiredMessage(null);
            return;
          }
        } catch {
          // Fall through to fail-closed session expiry cleanup.
        }
        clearAccessSession();
        setUser(null);
        setSessionExpiredMessage("Your session has expired. Please sign in again to continue.");
        return;
      }

      setUser(null);
      setAuthError(
        err instanceof Error && err.message
          ? err.message
          : "Unable to verify session with the hospital server."
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchCurrentUser();

    const handleExpired = () => {
      clearAccessSession();
      setUser(null);
      setAuthError(null);
      setSessionExpiredMessage("Your session expired or was revoked. Please sign in again.");
    };

    window.addEventListener("avinya:session-expired", handleExpired);
    return () => window.removeEventListener("avinya:session-expired", handleExpired);
  }, [fetchCurrentUser]);

  const clearSessionNotice = useCallback(() => {
    setSessionExpiredMessage(null);
    setAuthError(null);
  }, []);

  const login = useCallback(
    async (email: string, pass: string, slug?: string): Promise<LoginStepResult> => {
      setIsLoading(true);
      setAuthError(null);
      setSessionExpiredMessage(null);
      try {
        const res = await authService.login(email, pass, slug);
        if (res.mfa_required || res.mfa_setup_required) {
          return {
            mfaRequired: Boolean(res.mfa_required),
            mfaSetupRequired: Boolean(res.mfa_setup_required),
            mfaToken: res.mfa_token,
          };
        }
        const profile = await authService.getMe();
        setUser(profile);
        return {};
      } catch (err) {
        clearAccessSession();
        setUser(null);
        throw err;
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  const verifyMfa = useCallback(async (mfaToken: string, code: string) => {
    setIsLoading(true);
    setAuthError(null);
    setSessionExpiredMessage(null);
    try {
      await authService.verifyMfaLogin(mfaToken, code);
      const profile = await authService.getMe();
      setUser(profile);
    } catch (err) {
      clearAccessSession();
      setUser(null);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    setIsLoading(true);
    try {
      await authService.logout();
    } finally {
      setUser(null);
      setAuthError(null);
      setSessionExpiredMessage(null);
      setIsLoading(false);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        isLoading,
        sessionExpiredMessage,
        authError,
        clearSessionNotice,
        login,
        verifyMfa,
        logout,
        reloadUser: fetchCurrentUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
