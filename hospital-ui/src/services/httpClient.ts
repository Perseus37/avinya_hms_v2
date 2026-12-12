import { parseFastApiValidationError } from "../core/validation/validators.js";

/**
 * Authoritative Stage 0 HTTP Gateway Client.
 *
 * Security boundaries:
 * - `X-Hospital-Subdomain` is sent strictly as a routing hint; backend JWT
 *   (`tenant_slug`, `branch_code`, `jti`) and `AuthSession` remain authoritative.
 * - Preserves structured Pydantic `422` field errors instead of flattening messages.
 * - Surfaces `isOffline` cleanly so mutating clinical/financial commits block offline.
 */

export const STORAGE_KEYS = Object.freeze({
  ACCESS_TOKEN: "avinya_access_token",
  TENANT_SLUG: "avinya_tenant_slug",
});

export class ApiRequestError extends Error {
  readonly status: number;
  readonly fieldErrors: Record<string, string>;
  readonly formErrors: string[];
  readonly isOffline: boolean;
  readonly rawBody: unknown;

  constructor(params: {
    status: number;
    message: string;
    fieldErrors?: Record<string, string>;
    formErrors?: string[];
    isOffline?: boolean;
    rawBody?: unknown;
  }) {
    super(params.message);
    this.name = "ApiRequestError";
    this.status = params.status;
    this.fieldErrors = params.fieldErrors ?? {};
    this.formErrors = params.formErrors ?? [params.message];
    this.isOffline = Boolean(params.isOffline);
    this.rawBody = params.rawBody;
  }

  get isValidation(): boolean {
    return this.status === 422;
  }

  get isConflict(): boolean {
    return this.status === 409;
  }

  get isForbidden(): boolean {
    return this.status === 403;
  }

  get isUnauthorized(): boolean {
    return this.status === 401;
  }
}

const TENANT_SLUG_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

export function sanitizeTenantSlug(raw: string | null | undefined): string {
  const normalized = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  return TENANT_SLUG_REGEX.test(normalized) ? normalized : "default";
}

export function getTenantRoutingHint(): string {
  if (typeof window === "undefined") return "default";
  const host = window.location.hostname.toLowerCase();
  const parts = host.split(".");
  if (parts.length >= 2 && parts[parts.length - 1] === "localhost" && parts[0] !== "localhost" && parts[0] !== "www") {
    return sanitizeTenantSlug(parts[0]);
  }
  if (parts.length >= 3 && parts[0] !== "www") {
    return sanitizeTenantSlug(parts[0]);
  }
  return sanitizeTenantSlug(localStorage.getItem(STORAGE_KEYS.TENANT_SLUG));
}

export function getAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN);
}

export function setAccessToken(token: string): void {
  if (typeof window !== "undefined") {
    localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, token);
  }
}

export function clearAccessSession(): void {
  if (typeof window !== "undefined") {
    localStorage.removeItem(STORAGE_KEYS.ACCESS_TOKEN);
    localStorage.removeItem("avinya_user_profile");
    localStorage.removeItem("avinya_dev_simulated_role");
  }
}

export function isBrowserOnline(): boolean {
  if (typeof navigator === "undefined") return true;
  return navigator.onLine !== false;
}

export interface HttpRequestOptions extends RequestInit {
  params?: Record<string, string | number | boolean | undefined | null>;
  idempotencyKey?: string;
}

let inflightRefresh: Promise<string | null> | null = null;

async function refreshAccessTokenOnce(currentToken: string, tenantHint: string): Promise<string | null> {
  if (inflightRefresh) return inflightRefresh;

  inflightRefresh = (async () => {
    try {
      const refreshRes = await fetch("/api/auth/session/refresh", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${currentToken}`,
          "X-Hospital-Subdomain": tenantHint,
        },
      });
      if (!refreshRes.ok) return null;
      const body = (await refreshRes.json()) as { access_token?: string };
      if (body.access_token) {
        setAccessToken(body.access_token);
        return body.access_token;
      }
      return null;
    } catch {
      return null;
    } finally {
      inflightRefresh = null;
    }
  })();

  return inflightRefresh;
}

function buildUrlWithParams(
  endpoint: string,
  params?: Record<string, string | number | boolean | undefined | null>
): string {
  if (!params) return endpoint;
  const searchParams = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== null) {
      searchParams.append(key, String(val));
    }
  }
  const qs = searchParams.toString();
  if (!qs) return endpoint;
  return `${endpoint}${endpoint.includes("?") ? "&" : "?"}${qs}`;
}

async function toApiError(response: Response): Promise<ApiRequestError> {
  const rawBody = await response.json().catch(() => null);
  const parsed = parseFastApiValidationError(
    rawBody,
    response.statusText || `HTTP Error ${response.status}`
  );
  const primaryMsg =
    parsed.formErrors[0] ??
    Object.values(parsed.fieldErrors)[0] ??
    `HTTP Error ${response.status}`;

  return new ApiRequestError({
    status: response.status,
    message: primaryMsg,
    fieldErrors: parsed.fieldErrors,
    formErrors: parsed.formErrors,
    rawBody,
  });
}

async function executeFetch(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (err) {
    throw new ApiRequestError({
      status: 0,
      message:
        err instanceof Error && err.message
          ? `Network error: ${err.message}`
          : "Network request failed while reaching Avinya API.",
      isOffline: true,
    });
  }
}

async function parseSuccessOrThrow<T>(response: Response, endpoint: string): Promise<T> {
  if (!response.ok) {
    const err = await toApiError(response);
    if (response.status === 403 && typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("avinya:forbidden", {
          detail: { endpoint, message: err.message },
        })
      );
    }
    throw err;
  }
  if (response.status === 204) {
    return undefined as T;
  }
  return response.json() as Promise<T>;
}

function notifySessionExpired(): void {
  clearAccessSession();
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("avinya:session-expired"));
  }
}

export async function httpRequest<T>(endpoint: string, options: HttpRequestOptions = {}): Promise<T> {
  if (!isBrowserOnline()) {
    throw new ApiRequestError({
      status: 0,
      message: "You appear to be offline. Online backend connectivity is required for live hospital operations.",
      isOffline: true,
    });
  }

  const token = getAccessToken();
  const tenantHint = getTenantRoutingHint();
  const url = buildUrlWithParams(endpoint, options.params);
  const isFormDataBody = typeof FormData !== "undefined" && options.body instanceof FormData;

  const headers: Record<string, string> = {
    ...(isFormDataBody ? {} : { "Content-Type": "application/json" }),
    "X-Hospital-Subdomain": tenantHint,
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  if (options.idempotencyKey) {
    headers["Idempotency-Key"] = options.idempotencyKey;
  }

  const { params: _ignoredParams, idempotencyKey: _ignoredKey, ...fetchOptions } = options;

  const response = await executeFetch(url, { ...fetchOptions, headers });

  if (response.status === 401 && token && !endpoint.includes("/auth/")) {
    const newToken = await refreshAccessTokenOnce(token, tenantHint);
    if (newToken) {
      headers["Authorization"] = `Bearer ${newToken}`;
      const retryRes = await executeFetch(url, { ...fetchOptions, headers });
      if (retryRes.status === 401) {
        notifySessionExpired();
      }
      return parseSuccessOrThrow<T>(retryRes, endpoint);
    }
    notifySessionExpired();
  }

  return parseSuccessOrThrow<T>(response, endpoint);
}
