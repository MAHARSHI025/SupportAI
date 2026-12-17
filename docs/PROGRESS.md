# SupportFlow AI progress

## Phase 5 · Automation and background jobs

Added [automation](AUTOMATION.md) including the BullMQ worker, transactional outbox dispatch, assignment strategies, versioned rules, SLA cycles, escalation, a personal feed and opt-in mail. Owners and admins configure policies. Staff can record a response or reply in a linked conversation. Manual assignment remains the default. See the guide for tests, retry behavior, visibility and remaining work. Phase 6 covers basic AI.

### Phase 5 local verification

Applied 0005 twice. Formatting and ESLint passed. All six Turbo builds succeeded. Passed 14 frontend tests in six isolated suites, six API unit tests, five live API integration scenarios and four worker tests. The worker suite used a disposable SQL schema and Redis queue to verify duplicate scans, capacity, delayed delivery, recovery of overdue targets, opt-out cancellation and reopen cycles. The API tests verified a private note leaves the clock untouched and a retried public reply records the response time once. The built API and worker passed the local smoke test. No external email delivery, multi-host or production load test was performed.

## Phase 4 · Live communication

Added [live chat and widget setup](CHAT.md), an authenticated agent inbox, queue filtering, presence, typing, private notes, message replies, receipts, private attachments, manual routing and links to tickets. Widget access starts disabled. The Phase 4 guide records security boundaries and remaining limitations. Phase 5 covers automation and background jobs.

The local database suite now runs under Node's native test runner. Its five tests cover the existing account and ticket workflows plus real Socket.IO clients, denied origins, cross-workspace and cross-visitor rejection, duplicate requests, attachment visibility, receipts, missed messages, assignment, ratings, close, reopen, widget disablement and clean shutdown. Temporary PostgreSQL and MongoDB test data use a random isolated name. The API unit tests still run in Jest.

### Phase 4 local verification

Applied migration 0004 twice. The database integration suite passed all five tests, the API unit suite passed all six and all ten React tests passed. Both the production Vite build and TypeScript API build passed. ESLint passed. Under local memory pressure the frontend suite used one shared Vitest thread. Two fresh worker processes had timed out in an earlier run. No external website or cloud environment was changed.

## Phase 3 · Core support workflow

Added [workspace support](SUPPORT.md) with departments and agent rosters, settings, categories, custom fields, customer profiles, ticket management, activity history, audit and outbox. Applied migration 0003 twice locally. PostgreSQL, Redis and MongoDB passed read/write checks.

The local integration suite now covers cross-workspace references, agent restrictions, stale versions, simultaneous allocation, resolution, closure, reopening, activity records and transactional outbox entries. See the support guide for limits and follow-up work. Phase 4 is realtime communication.

### Local verification on 16 December 2026

- `pnpm db:start`, `pnpm mail:start` and two `pnpm db:migrate` runs succeeded. No new packages were required.
- `pnpm test:identity` passed all four integration tests in an isolated PostgreSQL schema. Six concurrent requests received HELP-00001 through HELP-00006. Competing edits returned one 200 and one 409.
- `pnpm verify` passed formatting, lint, type checks, seven React tests, six API tests and production builds. The React journeys use a mocked HTTP client. A signed-in browser walkthrough remains unverified.
- `node scripts/smoke.mjs` passed for the built API and worker. The running frontend proxy returned healthy store checks, registered support routes and 401 for an unauthenticated ticket read.

## Phase 2 · Identity and workspace access

Added a public homepage, email verification and recovery, Passport sessions with refresh rotation and replay detection, workspace onboarding, team membership and invitations. The earlier status screen is at /status. Read [the account flow and its limits](IDENTITY.md).

Applied migrations 0001 and 0002 to local PostgreSQL. Confirmed the local browser signup request reached Mailpit. Isolated PostgreSQL tests exercise token reuse, reset, revocation, access across workspaces, invitations, role changes and transaction-local isolation. No external mail delivery or cloud deployment has been configured.

## Phase 1 · Foundation

## 15 December 2026

The project started in an empty directory. All source and configuration files are new. The [root guide](../README.md) maps the folder structure and [development plan](DEVELOPMENT_PLAN.md) records the acceptance gate. Reviewed the supplied brief against the architectural decisions and dependency diagrams before coding. BRIEF.md reflects the updated native runtime requirements. The requested frontend/backend split supersedes its example apps directory.

### Delivered

- Added a pnpm and Turbo repository, strict shared TypeScript, ESLint, Prettier, optional Husky hook, lockfile, initial GitHub Actions workflow and local setup scripts.
- Added frontend/web with a live status screen, system checks, theme switch, retry, API documentation link during development and a missing route view.
- Added backend/api with NestJS health probes, development Swagger, sanitized logging, envelopes, validation, request IDs, throttling, Helmet and CORS. Added the independent backend/worker Nest context. It does not process jobs yet.
- Added backend/config, backend/database and browser-safe packages/contracts. Wrote the explicit Drizzle vector migration. No business tables, seed records or production changes.
- Use native Node processes with configurable PostgreSQL, MongoDB and Redis URLs. Live integration checks are available through manual CI runs with dedicated test services.

### Verification record

- Installed with pnpm 10.28.1 and Node 24.13.0. Rechecked with `pnpm install --frozen-lockfile --offline`. Strict peer dependency resolution passed. The installer reported transitive glob deprecations.
- Ran formatting, ESLint, TypeScript, builds and tests. Six Jest/Supertest checks and two React Testing Library checks passed. The API integration suite replaces store calls and verifies cleanup, recovery, validation, IDs, CORS and sanitized errors.
- Ran `node scripts/smoke.mjs --offline` against the built Nest process with unreachable local databases. Liveness returned 200 before and after readiness returned 503. A separate startup check confirmed the worker initialized and Vite served the HTML page. Test processes were stopped.
- The generated .env is excluded from Git.

### Local database verification

- Reused MongoDB 7.0.5 on Windows. Provisioned PostgreSQL 16.16, pgvector 0.6.0 and Redis 7.0.15 in a dedicated Ubuntu 24.04 WSL 2 distribution. All three project endpoints listen on loopback. The existing Windows PostgreSQL 18 installation was left untouched.
- Applied `pnpm db:migrate` twice and confirmed one migration record. The PostgreSQL application role is a non-superuser. The cluster administrator installed the vector extension in advance.
- Verified local writes, reads, vector distance and Redis TTL via `pnpm db:check`. Stopped the two new services, restarted them using `pnpm db:start` and verified repeated starts. The real API smoke check returned 200 for liveness and readiness.
- Fixed a cold-start Redis probe that attempted a command before the connection was ready. The smoke script now also checks the worker in a fresh process. Live and offline runs passed for both processes.
- At the end of Phase 1, CI had not run remotely and no cloud resources had been provisioned.
