<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Secret Management & GitHub Push Protection
- **NEVER hardcode Supabase Secret Keys or service role keys** (`sb_secret_*`) in code, tests, mocks, or configs.
- GitHub Push Protection blocks pushes containing `sb_secret_*`.
- Always read service role keys strictly via environment variables (`process.env.SUPABASE_SERVICE_ROLE_KEY`).
- Secret keys must remain only in gitignored files (`.env.local`, `.env.test.local`).

# Deployment Rules
- **NEVER run `wrangler deploy` or `opennextjs-cloudflare deploy` locally.** Local `.env.local` overrides `.env.production` during `next build` and can bake dev/test Supabase credentials into production.
- Always deploy by pushing to `main` (or triggering `.github/workflows/deploy.yml`), which builds in CI using production GitHub Secrets.

# Pre-Commit Test Verification
- **Before committing, make sure all tests are passing** so we don't waste GHA resources on failed CI/CD:
  - Typecheck, unit tests & production build: `npx tsc --noEmit && npm test && npm run build`
  - Match overview smoke check (against local server): `PLAYWRIGHT_BASE_URL=http://127.0.0.1:3000 npx playwright test tests/e2e/match-overview-smoke.spec.ts`
- **If tests fail, do NOT fix them automatically.** Report the failing tests and root cause to the user and wait for their decision on what to do.

# Cross-Platform Parity Verification (Web ↔ Mobile)
- **Every feature or UI/behavior fix in `scoreboard-web` must be checked against `../scoreboard-mobile`** (and vice versa), even when the user only mentions one platform, so Web and Mobile stay in feature and visual parity.
- **Verify on the sibling platform before finishing:**
  1. Check the corresponding screen/component/flow in `../scoreboard-mobile/src/` and apply the matching fix (or explicitly note why a platform-specific difference is intentional in `../docs/WEB_MOBILE_DEVIANCE_MAP.md`).
  2. Run tests on both `scoreboard-web` and `scoreboard-mobile`, and when running parity checks, run `../scripts/run-parity.sh` (or `tests/e2e/parity-*.spec.ts --project=mobile-chromium` + `../scoreboard-mobile/.maestro/parity/*.yaml`) and compare the paired screenshots under `../screenshots/parity/`.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
