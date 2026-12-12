import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError, httpRequest, setAccessToken, clearAccessSession } from "../../src/services/httpClient";

describe("httpClient Stage 0 gateway", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    clearAccessSession();
  });

  it("injects Authorization, routing hint, and Idempotency-Key headers", async () => {
    setAccessToken("jwt-demo-token");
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
    expect(headers["X-Hospital-Subdomain"]).toBe("default");
    expect(headers["Idempotency-Key"]).toBe("11111111-2222-4333-8444-555555555555");
  });

  it("preserves structured FastAPI 422 fieldErrors cleanly", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          detail: [{ loc: ["body", "pincode"], msg: "Pincode must be 6 digits", type: "value_error" }],
        }),
        { status: 422 }
      )
    );

    let caught: unknown;
    try {
      await httpRequest("/api/patients", { method: "POST" });
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(ApiRequestError);
    const apiErr = caught as ApiRequestError;
    expect(apiErr.isValidation).toBe(true);
    expect(apiErr.fieldErrors.pincode).toBe("Pincode must be 6 digits");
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
});
