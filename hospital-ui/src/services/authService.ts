import { UserProfile } from "../types";
import {
  STORAGE_KEYS,
  clearAccessSession,
  getAccessToken,
  httpRequest,
  sanitizeTenantSlug,
  setAccessToken,
} from "./httpClient";

export interface LoginResponse {
  access_token?: string;
  token_type?: string;
  mfa_required?: boolean;
  mfa_setup_required?: boolean;
  mfa_token?: string;
}

export interface UserPreferencesDto {
  default_workspace?: string | null;
  theme?: string | null;
  default_ward_id?: number | null;
  default_department_id?: number | null;
}

export const authService = {
  async login(email: string, password: string, hospitalSlug?: string): Promise<LoginResponse> {
    const cleanSlug = hospitalSlug?.trim() ? sanitizeTenantSlug(hospitalSlug) : undefined;
    if (cleanSlug && typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEYS.TENANT_SLUG, cleanSlug);
    }

    const res = await httpRequest<LoginResponse>("/api/auth/login", {
      method: "POST",
      headers: cleanSlug ? { "X-Hospital-Subdomain": cleanSlug } : undefined,
      body: JSON.stringify({
        email: email.trim(),
        password,
        hospital_slug: cleanSlug,
      }),
    });
    if (res.access_token) {
      setAccessToken(res.access_token);
    }
    return res;
  },

  async verifyMfaLogin(mfaToken: string, code: string): Promise<{ access_token: string }> {
    const res = await httpRequest<{ access_token: string }>("/api/auth/mfa/verify-login", {
      method: "POST",
      body: JSON.stringify({ mfa_token: mfaToken, code: code.trim() }),
    });
    if (res.access_token) {
      setAccessToken(res.access_token);
    }
    return res;
  },

  async refreshSession(): Promise<string | null> {
    const currentToken = getAccessToken();
    if (!currentToken) return null;
    const res = await httpRequest<{ access_token?: string }>("/api/auth/session/refresh", {
      method: "POST",
    });
    if (res.access_token) {
      setAccessToken(res.access_token);
      return res.access_token;
    }
    return null;
  },

  async getMe(): Promise<UserProfile> {
    return httpRequest<UserProfile>("/api/auth/me");
  },

  async logout(): Promise<void> {
    try {
      if (getAccessToken()) {
        await httpRequest("/api/auth/logout", { method: "POST" });
      }
    } catch {
      // Clear local session cleanly even if the remote token was already expired/revoked.
    } finally {
      clearAccessSession();
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("avinya:logout"));
      }
    }
  },

  async getPreferences(): Promise<UserPreferencesDto> {
    return httpRequest<UserPreferencesDto>("/api/auth/me/preferences");
  },

  async updatePreferences(prefs: UserPreferencesDto): Promise<UserPreferencesDto> {
    return httpRequest<UserPreferencesDto>("/api/auth/me/preferences", {
      method: "PATCH",
      body: JSON.stringify(prefs),
    });
  },

  async requestUnlock(email: string): Promise<{ message: string }> {
    return httpRequest<{ message: string }>("/api/auth/unlock/request", {
      method: "POST",
      body: JSON.stringify({ email: email.trim() }),
    });
  },

  async requestPasswordReset(email: string): Promise<{ message: string }> {
    return httpRequest<{ message: string }>("/api/auth/password/forgot", {
      method: "POST",
      body: JSON.stringify({ email: email.trim() }),
    });
  },
};
