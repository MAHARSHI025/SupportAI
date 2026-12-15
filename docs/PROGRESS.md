# SupportFlow AI progress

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
- CI has not run remotely. No cloud resources were provisioned. No authentication, ticket management, realtime chat, AI or billing has been implemented.
