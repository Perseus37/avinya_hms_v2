# Stage 0 Architecture & Testing Setup (`frontend/replacement-v1`)

Branch origin: Exact `origin/main` HEAD (`41614d24f31f3b7ece9623c910ee0155b3312ee8`).  
Note: Legacy `ui-redesign/v1` (`27069b3a93f38268521f55808f1ff26864776cbc`) and its 73 working-tree entries remain untouched as a reference archive.

## Scaffold Layout Implemented in Stage 0

- `src/app/`, `src/design-system/`, `src/features/` — Reserved clean module boundaries for Stages 1–6 (existing `origin/main` runtime remains untouched and buildable until Stage 1 replaces Shell/Auth).
- `src/contexts/ActiveCareContext.tsx` — Stores **only record identifiers and entry-pathway metadata** (`patientId`, `appointmentId`, `encounterId`, `admissionId`, `entryPathway`, `linkedPriorEncounterId`). Resets encounter/admission links automatically on patient switch; never duplicates clinical or financial records in frontend state.
- `src/core/money/paise.js` — Strict integer-paise arithmetic and INR currency formatting; bans float rupee calculations.
- `src/core/validation/validators.js` — Field normalizers, range/format validators (`full_name`, `phone`, `pincode`, `abha`, `email`, `dobOrAge` with explicit `EXACT` vs `ESTIMATED_YEAR` precision, `discount_reason`, `rejection_reason`, `emar_notes`), and `parseFastApiValidationError` preserving Pydantic `422` field `loc` paths.
- `src/core/validation/idempotency.js` — Per-attempt UUIDv4 `Idempotency-Key` manager reusing keys across recoverable retries and rotating only post-commit or explicit reset.
- `src/core/auth/permissionResolver.js` — Strict backend-authoritative permission resolver honoring ONLY verified `user.is_superuser === true` (`"*"`) and top-level `user.permissions[]`; completely ignores nested `role.permissions[]` and role names, failing closed (`hasAuthoritativePermissions() === false` or zero-permission denial on empty `[]`) when `DEP-01` permissions are missing, empty, or malformed. (`resolveSeededRoleKey()` is display-only metadata.)
- `src/services/httpClient.ts` — Gateway client enforcing routing-hint semantics for `X-Hospital-Subdomain`, single-flight `401` token refresh, structured `ApiRequestError` (`422` / `409` / `403`), `Idempotency-Key` header support, and offline commit blocking.
- `src/services/contracts.ts` — Exact backend-verified DTOs separated from explicit `[Proposed Backend Dependency]` contracts.

## Testing Setup

1. **Node Built-In Runner (`npm test` -> `node --test tests/*.test.js`):**
   - Zero-framework pure-JS engine tests covering `paise`, `validators` (`422` parsing, Unicode, boundaries), `idempotency`, `permissionResolver`, and `roleMapping`.
2. **Vitest + React Testing Library (`npm run test:components` -> `vitest run`):**
   - Lightweight `jsdom` suite for contexts, HTTP gateway interceptors, and Stage 1+ UI components (`tests/vitest/`).
3. **Type & Build Gates (`npm run lint`, `npm run build`):**
   - Strict TypeScript (`noUnusedLocals`, `noUnusedParameters`, `strict: true`) and Vite production bundle verification.
4. **Playwright E2E (Planned Stage 2+ against live Docker stack):**
   - End-to-end clinical/financial journey verification once Stage 1 shell and Stage 2 intake routes exist.
