# Stage 1A–1C: Application Shell, Authentication & Permission Integration (`frontend/replacement-v1`)

## Stage 1A — Modular Application Shell & Design System

- **Design Tokens & Themes (`src/design-system/tokens.css`, `src/design-system/ThemeContext.tsx`):**
  - Calm healthcare Light (`daylight`) and Dark (`low-glare night`) tokens supporting tenant primary accent overrides, accessible focus rings (`av-focus-ring`), semantic non-color-only status banners, and `@media print` monochrome rules.
- **Accessible Primitives (`src/design-system/primitives/index.tsx`):**
  - `DsButton`, `DsBadge`, `DsCard`, `AlertBanner`, `SkeletonLine`, `SkeletonCard`, `AppBootstrapSkeleton`, `EmptyState`, `ErrorState`, `PermissionDeniedState` (`403`), `NotFoundState` (`404`), and `DsDrawer`.
- **Modular Shell (`src/app/`):**
  - `App.tsx` / `RootRouter` — root providers (`Theme`, `TenantBranding`, `Auth`, `Permissions`, `ActiveCare`) with fail-closed bootstrap and restricted-access gates.
  - `AppShell.tsx` — skip link, `<header>` (`TopBar`), collapsible `<aside>/<nav>` (`Sidebar` + mobile `DsDrawer`), `Breadcrumbs`, `CommandPalette` (`Ctrl/Cmd+K`), online/offline awareness, `403` `avinya:forbidden` banner, and non-PHI `ActiveCareContext` identifier chip.
  - `RouteRegistry.ts` & `routeAccess.js` — permission-evaluated route registry covering Stage 1 (`#/dashboard`, `#/settings`) and authorized Stage 2–6 module placeholders without fabricating clinical or operational metrics.

## Stage 1B — Backend-Authoritative Auth & Session Lifecycle

- **`src/services/authService.ts` + `src/services/httpClient.ts`:**
  - Executes `POST /api/auth/login` (with `X-Hospital-Subdomain` strictly as a routing hint), MFA TOTP verification (`POST /api/auth/mfa/verify-login`), `GET /api/auth/me`, single-flight `POST /api/auth/session/refresh` (both mid-session `401` and bootstrap `401`), `POST /api/auth/logout`, `GET`/`PATCH /api/auth/me/preferences`, unlock, and password recovery.
  - No `avinya_user_profile`, PHI, clinical, or financial drafts are persisted in browser storage.
- **`src/core/context/PermissionsContext.tsx` & `src/core/auth/permissionResolver.js`:**
  - Consumes strictly top-level backend `user.permissions[]` for non-superusers and strict `user.is_superuser === true` for wildcard access.
  - Ignores role names (`role.code`) and nested `role.permissions[]` completely.
  - Fails closed (`AccessRestrictedView`) when permissions are missing, null, malformed, or `[]`.
  - Deep-linked hash routes (`#/diagnostics`, etc.) are preserved across login and session expiry without external redirects, rendering explicit `403 PermissionDeniedState` when unauthorized or `404 NotFoundState` when unknown.

## Stage 1C — Consumer Migration & Legacy Retirement

- Migrated all remaining API modules and components (`uiApi.ts`, `patientApi.ts`, `analyticsApi.ts`, `encounterApi.ts`, `nursingErApi.ts`, `pharmacyApi.ts`, `registersApi.ts`, `DiagnosticsWorkspace.tsx`, `HospitalConfigContext.tsx`) onto `src/services/httpClient.ts` and `src/services/authService.ts`.
- Retired obsolete legacy files with zero remaining callers: `src/api/client.ts`, `src/api/authApi.ts`, `src/core/context/roleMapping.{js,d.ts}`, `src/components/auth/LoginView.tsx`, `src/components/layout/{AppShell,Sidebar,TopNavbar,MyWorkDrawer}.tsx`, `src/components/clinical/CommandPalette.tsx`, and `tests/roleMapping.test.js`.
- Marked **`DEP-01` accepted** in `BACKEND_DEPENDENCY_REGISTER.md` (verified on separate backend branch `fix/dep-01-auth-me-permissions` @ `1cb4580fead052d7f10dc98b347032cc7cedff12`, pending separate merge into `main`).
