import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { App } from "../../src/app/App";
import { STORAGE_KEYS, clearAccessSession, setAccessToken } from "../../src/services/httpClient";

const DEFAULT_BRANDING = {
  tenant_slug: "default",
  hospital_name: "Avinya Test Hospital",
  display_name: "Avinya Test Hospital",
  logo_url: null,
  favicon_url: null,
  primary_color: "#1d4ed8",
  secondary_color: "#0f172a",
  accent_color: "#0284c7",
  tagline: "Clinical Operations",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Stage 1A–1C Application Shell, Auth & Authorization", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    clearAccessSession();
    localStorage.removeItem(STORAGE_KEYS.TENANT_SLUG);
    localStorage.removeItem("avinya_ui_theme");
    window.location.hash = "";
  });

  it("renders LoginScreen when unauthenticated and logs in a custom-role user using top-level permissions", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url === "/api/ui/tenant-branding") {
        return jsonResponse(DEFAULT_BRANDING);
      }
      if (url === "/api/auth/login" && init?.method === "POST") {
        return jsonResponse({ access_token: "token-lab-1", token_type: "bearer" });
      }
      if (url === "/api/auth/me") {
        return jsonResponse({
          id: 42,
          login_id: "LAB001",
          email: "lab@default.com",
          full_name: "Meera Lab Tech",
          status: "ACTIVE",
          is_superuser: false,
          roles: [{ id: 9, code: "CUSTOM_LAB_TECH", name: "Custom Lab Tech" }],
          permissions: ["diagnostics:read"],
        });
      }
      if (url === "/api/auth/me/preferences") {
        return jsonResponse({ default_workspace: "dashboard", theme: "light" });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    render(<App />);

    expect(await screen.findByRole("button", { name: /Sign In to Hospital Workspace/i })).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/Staff Email Address/i), {
      target: { value: "lab@default.com" },
    });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: "StaffPass123!" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Sign In to Hospital Workspace/i }));

    const matches = await screen.findAllByText("Meera Lab Tech");
    expect(matches.length).toBeGreaterThanOrEqual(1);
    const nav = screen.getByRole("navigation", { name: "Hospital navigation" });
    expect(within(nav).getByRole("button", { name: "Diagnostics & LIS" })).toBeTruthy();
    expect(within(nav).queryByRole("button", { name: "Billing & Insurance" })).toBeNull();
    expect(within(nav).queryByRole("button", { name: "Administration" })).toBeNull();
    expect(localStorage.getItem("avinya_user_profile")).toBeNull();
    expect(fetchSpy).toHaveBeenCalled();
  });

  it("fails closed when backend /api/auth/me omits permissions or returns empty []", async () => {
    setAccessToken("valid-token-empty");
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url === "/api/ui/tenant-branding") return jsonResponse(DEFAULT_BRANDING);
      if (url === "/api/auth/me") {
        return jsonResponse({
          id: 7,
          login_id: "NOROLE01",
          email: "norole@default.com",
          full_name: "Unassigned Staff",
          status: "ACTIVE",
          is_superuser: false,
          roles: [{ id: 1, code: "ROLE_ADMIN", name: "Administrator" }],
          permissions: [],
        });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    render(<App />);

    expect(await screen.findByText("Hospital access is not authorized")).toBeTruthy();
    expect(screen.getByText("0 Permissions Assigned")).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: "Hospital navigation" })).toBeNull();
  });

  it("fails closed when backend /api/auth/me omits top-level permissions completely", async () => {
    setAccessToken("valid-token-missing-perms");
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url === "/api/ui/tenant-branding") return jsonResponse(DEFAULT_BRANDING);
      if (url === "/api/auth/me") {
        return jsonResponse({
          id: 8,
          login_id: "LEGACY01",
          email: "legacy@default.com",
          full_name: "Legacy Payload User",
          status: "ACTIVE",
          is_superuser: false,
          roles: [{ id: 2, code: "ROLE_DOCTOR", name: "Doctor", permissions: ["patients:read"] }],
        });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    render(<App />);

    expect(await screen.findByText("Hospital access is not authorized")).toBeTruthy();
    expect(screen.getByText("Permission Contract Missing")).toBeTruthy();
  });

  it("grants full shell navigation only when user.is_superuser === true", async () => {
    setAccessToken("super-token");
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url === "/api/ui/tenant-branding") return jsonResponse(DEFAULT_BRANDING);
      if (url === "/api/auth/me") {
        return jsonResponse({
          id: 1,
          login_id: "ADMIN001",
          email: "admin@default.com",
          full_name: "System Superuser",
          status: "ACTIVE",
          is_superuser: true,
          roles: [],
          permissions: ["patients:read"],
        });
      }
      if (url === "/api/auth/me/preferences") {
        return jsonResponse({ default_workspace: "dashboard", theme: "light" });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    render(<App />);

    expect(await screen.findByText("Superuser Authority (*)")).toBeTruthy();
    const nav = screen.getByRole("navigation", { name: "Hospital navigation" });
    expect(within(nav).getByRole("button", { name: "Administration" })).toBeTruthy();
    expect(within(nav).getByRole("button", { name: "Billing & Insurance" })).toBeTruthy();
  });

  it("recovers an expired bootstrap token via /api/auth/session/refresh and preserves deep link", async () => {
    setAccessToken("expired-jwt");
    window.location.hash = "#/diagnostics";
    let meCalls = 0;

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url === "/api/ui/tenant-branding") return jsonResponse(DEFAULT_BRANDING);
      if (url === "/api/auth/me") {
        meCalls += 1;
        if (meCalls === 1) {
          return jsonResponse({ detail: "Token expired" }, 401);
        }
        return jsonResponse({
          id: 12,
          login_id: "LAB012",
          email: "lab12@default.com",
          full_name: "Recovered Clinician",
          status: "ACTIVE",
          is_superuser: false,
          roles: [{ id: 9, code: "LAB", name: "Lab Tech" }],
          permissions: ["diagnostics:read"],
        });
      }
      if (url === "/api/auth/session/refresh" && init?.method === "POST") {
        return jsonResponse({ access_token: "refreshed-jwt", token_type: "bearer" });
      }
      if (url === "/api/auth/me/preferences") {
        return jsonResponse({ default_workspace: "dashboard", theme: "light" });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    render(<App />);

    expect(await screen.findByRole("heading", { level: 1, name: "Diagnostics & LIS" })).toBeTruthy();
    expect(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN)).toBe("refreshed-jwt");
  });

  it("clears session and shows expiry notice when 401 refresh fails", async () => {
    setAccessToken("revoked-jwt");
    window.location.hash = "#/diagnostics";

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url === "/api/ui/tenant-branding") return jsonResponse(DEFAULT_BRANDING);
      if (url === "/api/auth/me") {
        return jsonResponse({ detail: "Invalid session" }, 401);
      }
      if (url === "/api/auth/session/refresh") {
        return jsonResponse({ detail: "Session revoked" }, 401);
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    render(<App />);

    expect(await screen.findByText(/Your session has expired/i)).toBeTruthy();
    expect(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN)).toBeNull();
    expect(window.location.hash).toBe("#/diagnostics");
  });

  it("renders 403 PermissionDeniedState on unauthorized routes and surfaces API 403 banners", async () => {
    setAccessToken("token-doc");
    window.location.hash = "#/billing";

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url === "/api/ui/tenant-branding") return jsonResponse(DEFAULT_BRANDING);
      if (url === "/api/auth/me") {
        return jsonResponse({
          id: 5,
          login_id: "DOC005",
          email: "doc@default.com",
          full_name: "Dr. Rao",
          status: "ACTIVE",
          is_superuser: false,
          roles: [{ id: 2, code: "ROLE_DOCTOR", name: "Attending Physician" }],
          permissions: ["patients:read", "clinical:read"],
        });
      }
      if (url === "/api/auth/me/preferences") {
        return jsonResponse({ default_workspace: "dashboard", theme: "light" });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    render(<App />);

    expect(await screen.findByText("403 — Access Denied for Billing & Insurance")).toBeTruthy();

    // Simulate backend returning 403 Forbidden from an API request while session remains active.
    window.dispatchEvent(
      new CustomEvent("avinya:forbidden", {
        detail: { endpoint: "/api/billing/invoices", message: "Access denied: billing:read missing." },
      })
    );

    expect(await screen.findByText("Access denied: billing:read missing.")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Return to Home Cockpit/i }));
    await waitFor(() => {
      expect(screen.getByRole("heading", { level: 1, name: "Home Cockpit" })).toBeTruthy();
    });
  });

  it("supports explicit logout cleanup and 404 unknown route handling", async () => {
    setAccessToken("token-logout");
    window.location.hash = "#/does-not-exist";

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url === "/api/ui/tenant-branding") return jsonResponse(DEFAULT_BRANDING);
      if (url === "/api/auth/me") {
        return jsonResponse({
          id: 9,
          login_id: "DOC009",
          email: "doc9@default.com",
          full_name: "Dr. Nair",
          status: "ACTIVE",
          is_superuser: false,
          roles: [],
          permissions: ["patients:read"],
        });
      }
      if (url === "/api/auth/me/preferences") {
        return jsonResponse({ default_workspace: "dashboard", theme: "light" });
      }
      if (url === "/api/auth/logout" && init?.method === "POST") {
        return new Response(null, { status: 204 });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    render(<App />);

    expect(await screen.findByText("404 — Route Not Found")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));

    expect(await screen.findByRole("button", { name: /Sign In to Hospital Workspace/i })).toBeTruthy();
    expect(localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN)).toBeNull();
    expect(fetchSpy.mock.calls.some(([u]) => String(u) === "/api/auth/logout")).toBe(true);
  });
});
