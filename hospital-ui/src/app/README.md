# `app/` — Application Shell & Routing Layer (Stage 1)

Reserved for the replacement shell implemented in Stage 1:
- `App.tsx` — Root providers (`Theme`, `Auth`, `Permissions`, `TenantContext`, `ActiveCareContext`, `Toast`, `ErrorBoundary`)
- `AppShell.tsx` — Accessible landmark frame, breadcrumbs, connectivity/stale-data status, shortcuts
- `RouteRegistry.ts` — Permission-evaluated route registry with 403/404 fallbacks
- `Sidebar.tsx` & `TopBar.tsx` — Dynamic role- & permission-gated navigation

Until Stage 1 authorization, the inherited `origin/main` entry point remains intact so Vite builds remain verifiable.
