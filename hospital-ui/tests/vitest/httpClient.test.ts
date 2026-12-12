import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ApiRequestError,
  STORAGE_KEYS,
  clearAccessSession,
  getAccessToken,
  getTenantRoutingHint,
  httpRequest,
  setAccessToken,
} from "../../src/services/httpClient";

describe("httpClient Stage 0 gateway", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    clearAccessSession();
    localStorage.removeItem(STORAGE_KEYS.TENANT_SLUG);
  });

  it("injects Authorization, sanitized routing hint, and Idempotency-Key headers", async () => {
    setAccessToken("jwt-demo-token");
    localStorage.setItem(STORAGE_KEYS.TENANT_SLUG, "city-general");
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), { status: 200 })
    );

    const res = await httpRequest<{ ok: boolean }>("/api/patients", {
      method: "POST",
      idempotencyKey: "11111111-2222-4333-8444-555555555555",
      body: JSON.stringify({ full_name: "Test Patient" }),
    });

    expect(res.ok).toBe(true);
    const [, init] = fetchSpy.mock.calls[0];
    const headers = init?.headers as Record<string, string>;
    expect(headers["Authorization"]).toBe("Bearer jwt-demo-token");
    expect(headers["X-Hospital-Subdomain"]).toBe("city-general");
    expect(headers["Idempotency-Key"]).toBe("11111111-2222-4333-8444-555555555555");
  });

  it("sanitizes invalid stored tenant slugs to default", () => {
    localStorage.setItem(STORAGE_KEYS.TENANT_SLUG, "bad slug/..!");
    expect(getTenantRoutingHint()).toBe("default");
  });

  it("omits forced JSON Content-Type for FormData uploads", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ uploaded: true }), { status: 200 })
    );
    const form = new FormData();
    form.append("file", new Blob(["hello"], { type: "text/plain" }), "note.txt");

    await httpRequest("/api/documents", { method: "POST", body: form });
    const [, init] = fetchSpy.mock.calls[0];
    const headers = init?.headers as Record<string, string>;
    expect(headers["Content-Type"]).toBeUndefined();
  });

  it("preserves structured FastAPI 422 fieldErrors and 409/403 HTTP flags", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            detail: [{ loc: ["body", "pincode"], msg: "Pincode must be 6 digits", type: "value_error" }],
          }),
          { status: 422 }
        )
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ detail: "Duplicate ABHA number" }), { status: 409 })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ detail: "Permission denied" }), { status: 403 })
      );

    await expect(httpRequest("/api/patients", { method: "POST" })).rejects.toMatchObject({
      isValidation: true,
      fieldErrors: { pincode: "Pincode must be 6 digits" },
    });
    await expect(httpRequest("/api/patients", { method: "POST" })).rejects.toMatchObject({
      isConflict: true,
      status: 409,
    });
    await expect(httpRequest("/api/admin/policies")).rejects.toMatchObject({
      isForbidden: true,
      status: 403,
    });
  });

  it("refreshes 401 once across concurrent requests and handles 204 retry cleanly", async () => {
    setAccessToken("expired-token");
    let refreshCalls = 0;

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url === "/api/auth/session/refresh") {
        refreshCalls += 1;
        return new Response(JSON.stringify({ access_token: "fresh-token" }), { status: 200 });
      }
      if (url === "/api/patients/1") {
        // First hit fails 401, retry after refresh succeeds 200
        if (refreshCalls === 0) return new Response(null, { status: 401 });
        return new Response(JSON.stringify({ id: 1 }), { status: 200 });
      }
      if (url === "/api/opd/appointments/9") {
        if (refreshCalls === 0) return new Response(null, { status: 401 });
        return new Response(null, { status: 204 });
      }
      throw new Error(`Unexpected URL ${url}`);
    });

    const [p1, deleted] = await Promise.all([
      httpRequest<{ id: number }>("/api/patients/1"),
      httpRequest<void>("/api/opd/appointments/9", { method: "DELETE" }),
    ]);

    expect(refreshCalls).toBe(1);
    expect(p1.id).toBe(1);
    expect(deleted).toBeUndefined();
    expect(getAccessToken()).toBe("fresh-token");
  });

  it("wraps retry network failures into ApiRequestError with isOffline=true", async () => {
    setAccessToken("old-token");
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ access_token: "fresh-token" }), { status: 200 }))
      .mockRejectedValueOnce(new TypeError("Failed to fetch"));

    await expect(httpRequest("/api/patients")).rejects.toMatchObject({
      isOffline: true,
      status: 0,
    });
  });

  it("clears session and emits avinya:session-expired when refresh fails", async () => {
    setAccessToken("expired-token");
    let expiredFired = 0;
    const onExpired = () => {
      expiredFired += 1;
    };
    window.addEventListener("avinya:session-expired", onExpired);

    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify({ detail: "Expired" }), { status: 401 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ detail: "Refresh denied" }), { status: 401 }));

    await expect(httpRequest("/api/patients")).rejects.toBeInstanceOf(ApiRequestError);
    expect(getAccessToken()).toBeNull();
    expect(expiredFired).toBe(1);

    window.removeEventListener("avinya:session-expired", onExpired);
  });

  it("fails closed when browser reports offline without making fetch call", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    vi.spyOn(window.navigator, "onLine", "get").mockReturnValue(false);

    await expect(httpRequest("/api/patients", { method: "POST" })).rejects.toMatchObject({
      isOffline: true,
      status: 0,
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("dispatches avinya:forbidden on HTTP 403 while keeping valid access session intact", async () => {
    setAccessToken("valid-session-jwt");
    let forbiddenDetail: { endpoint?: string; message?: string } | null = null;
    const onForbidden = (ev: Event) => {
      forbiddenDetail = (ev as CustomEvent<{ endpoint?: string; message?: string }>).detail;
    };
    window.addEventListener("avinya:forbidden", onForbidden);

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ detail: "Required permission 'billing:read' missing." }), {
        status: 403,
      })
    );

    await expect(httpRequest("/api/billing/invoices")).rejects.toMatchObject({
      status: 403,
      isForbidden: true,
    });
    expect(getAccessToken()).toBe("valid-session-jwt");
    expect(forbiddenDetail).toMatchObject({
      endpoint: "/api/billing/invoices",
      message: "Required permission 'billing:read' missing.",
    });

    window.removeEventListener("avinya:forbidden", onForbidden);
  });

  it("clears access session and fires exactly one session-expired event if retried request also returns 401", async () => {
    setAccessToken("stale-token");
    let expiredFired = 0;
    const onExpired = () => {
      expiredFired += 1;
    };
    window.addEventListener("avinya:session-expired", onExpired);

    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify({ detail: "Expired" }), { status: 401 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ access_token: "fresh-but-rejected" }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ detail: "Still unauthorized" }), { status: 401 }));

    await expect(httpRequest("/api/patients")).rejects.toMatchObject({
      status: 401,
      isUnauthorized: true,
    });
    expect(getAccessToken()).toBeNull();
    expect(expiredFired).toBe(1);

    window.removeEventListener("avinya:session-expired", onExpired);
  });

  it("preserves refreshed valid session and dispatches avinya:forbidden when retried request returns 403", async () => {
    setAccessToken("stale-token");
    let expiredFired = 0;
    let forbiddenDetail: { endpoint?: string; message?: string } | null = null;
    const onExpired = () => {
      expiredFired += 1;
    };
    const onForbidden = (ev: Event) => {
      forbiddenDetail = (ev as CustomEvent<{ endpoint?: string; message?: string }>).detail;
    };
    window.addEventListener("avinya:session-expired", onExpired);
    window.addEventListener("avinya:forbidden", onForbidden);

    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify({ detail: "Expired" }), { status: 401 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ access_token: "fresh-valid-token" }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ detail: "Forbidden resource" }), { status: 403 }));

    await expect(httpRequest("/api/billing/invoices")).rejects.toMatchObject({
      status: 403,
      isForbidden: true,
    });
    expect(getAccessToken()).toBe("fresh-valid-token");
    expect(expiredFired).toBe(0);
    expect(forbiddenDetail).toMatchObject({
      endpoint: "/api/billing/invoices",
      message: "Forbidden resource",
    });

    window.removeEventListener("avinya:session-expired", onExpired);
    window.removeEventListener("avinya:forbidden", onForbidden);
  });
});
