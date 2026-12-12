# Stage 1 Frontend Validation Checklist

Target branch: `frontend/replacement-v1`

This checklist validates Stage 1A–1C only. It does not authorize Stage 2 implementation, a frontend PR, merge, deployment, or changes to the preserved `ui-redesign/v1` worktree.

## Preconditions

- Work from a clean checkout of `frontend/replacement-v1`.
- Confirm the branch is not `ui-redesign/v1`.
- Confirm `git status --short` is empty before starting.
- Use Node.js 20.20.2 (the repository CI major version) or Node.js 22.
- Use the committed `package-lock.json`; do not regenerate or update dependency locks during validation.

## Required commands

Run from `hospital-ui/` in this order:

```bash
node --version
npm --version
npm ci --no-audit --no-fund
npm run lint
npm test
npm run test:components
npm run build
```

## Required evidence

Record the following against the exact tested commit SHA:

1. Node and npm versions.
2. `npm ci` exit status.
3. TypeScript and test TypeScript checks from `npm run lint`.
4. Node built-in unit test totals and pass/fail counts from `npm test`.
5. Vitest/React Testing Library totals and pass/fail counts from `npm run test:components`.
6. Production build result from `npm run build`.
7. Final `git status --short` and tested commit SHA.

A failed command is a failed gate; do not hide failures by skipping tests or changing package versions during the validation run.

## Known CI limitation

The existing `.github/workflows/on-demand-validation.yml` `frontend` scope currently runs the Hospital UI production build and onboarding UI tests/build. It does **not** run the Hospital UI `lint`, Node unit tests, or Vitest component tests listed above. The release-gates workflow runs the Hospital UI Node test suite and build, but does not currently run `test:components`.

Therefore, a green existing workflow alone is not sufficient evidence for full Stage 1 acceptance. Capture the four Hospital UI command results above separately, or obtain approval for a dedicated CI workflow enhancement.

## Stage 1 acceptance boundary

Stage 1 may be reviewed for acceptance only after all four Hospital UI commands pass and the integration dependencies are addressed:

- DEP-01 is merged and `GET /api/auth/me` returns authoritative top-level `permissions[]`.
- DEP-02A permission/role documentation matches merged `main`.
- DEP-02B clinic/branch context is explicitly unresolved; the UI must not invent branch selection or affiliation behavior.

No Stage 2 Unified Intake work is included in this validation.
