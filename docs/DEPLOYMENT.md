# Deployment design

Apply migration 0005 before starting the Phase 5 worker. Use a dedicated Redis instance with persistence and no eviction in production. Never run independent databases against the same production queue namespace. Keep Mailpit on loopback. Review [worker operation and local limits](AUTOMATION.md).

Phase 4 requires migration 0004, WebSocket upgrades on /socket.io, a shared Redis service and write access to the configured MongoDB database. Serve the launcher and customer page with the [widget origin controls](CHAT.md). Local development uses the Vite proxy.

For Phase 3 run `pnpm db:migrate` before starting the updated API. The local database role must enforce row security. Retain pending outbox rows for the future automation relay.

Build with `pnpm install --frozen-lockfile` and `pnpm build`. Serve `frontend/web/dist` as static files with a single-page fallback. Set VITE_API_URL at build time or forward /health and future /api requests to the API. Provide the backend environment variables through the hosting platform. After migrations, run `node backend/api/dist/main.js` and `node backend/worker/dist/main.js` as separate unprivileged processes from the workspace root with their dependencies installed.

Pushes and pull requests run isolated tests and an offline smoke check. A manual Foundation workflow run also applies migrations twice and probes real services. Configure TEST_DATABASE_URL, TEST_MONGODB_URI and TEST_REDIS_URL as repository secrets for dedicated test instances before using this mode. Never target production from the test workflow.

Keep databases on a private network with loopback access for native development. Run migrations explicitly before readiness. Gate external access behind TLS and an ingress such as Nginx. Keep secrets per environment and production database roles distinct from migration roles.

The future portfolio topology uses Cloudflare Pages for static clients, Render for Nest, Neon with pgvector, Atlas for conversations, Upstash for Redis, R2 for private files, Resend for mail, Gemini for AI, Razorpay test mode, Grafana Cloud and Sentry for diagnostics. GitHub Actions should use environment-scoped secrets and manual deployment approval. Verify current limits and availability before provisioning. No cloud services are required in Phase 1.

If worker hosting is unavailable, plan an opt-in combined process with bounded concurrency and low polling. Sleeping instances delay deadlines. Reconcile from SQL after waking. Track Redis commands, embedding and token quotas, storage billing requirements and domain verification. Never use synthetic traffic to evade sleep.

Before a release, back up both authoritative stores, test restores in isolation, run compatible migrations once and smoke test. Roll back by routing to the previous build while retaining compatible schema. Use reviewed forward repairs for data changes. Never discard persistent data as a routine recovery step.
