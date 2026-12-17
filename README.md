# SupportFlow AI

A multi-tenant support platform in development. Phase 5 adds background processing, routing rules, service targets and notifications. See [automation setup](docs/AUTOMATION.md), [chat](docs/CHAT.md), [tickets](docs/SUPPORT.md), [progress](docs/PROGRESS.md) and [identity](docs/IDENTITY.md).

## Find your code

```text
frontend/
  web/                  React + Vite staff application
    src/
      main.tsx          React entry and providers
      app/              Routing, session coordination and API client
      features/access/  Homepage, authentication, onboarding and teams
      features/support/ Ticket queue, history, customers and settings
      features/chat/    Agent inbox, customer chat, widget and socket client
      features/automation/ Routing, service targets, rules and notifications
      features/status/  Health requests, screen and tests
      style.css         Theme and responsive styles
backend/
  api/                  NestJS HTTP server
    src/
      main.ts           Server startup
      app.module.ts     Dependency injection and middleware
      health/           Probe endpoints and checks
      identity/         Accounts, sessions, permissions and workspaces
      support/          Tenant-scoped support API and ticket lifecycle
      chat/             Visitor access, widget settings, gateway and message store
      automation/       Policies, service clocks and member notifications
      http.ts           Response formatting and errors
    test/               API integration tests
  worker/               BullMQ dispatcher, assignment, deadlines and notification delivery
  config/               Environment validation and logging
  database/             Connections and Drizzle migrations
packages/
  contracts/            HTTP types shared by both sides
  typescript-config/    Shared compiler defaults
scripts/                Local setup and smoke checks
docs/                   Requirements, architecture, roadmap, decisions
.github/workflows/      Continuous integration
```

## Local development

Use Node 24 and pnpm 10.28.1. Run these commands at the repository root. In PowerShell, use pnpm.cmd if script execution is restricted.

```sh
pnpm install --frozen-lockfile
pnpm env:init
pnpm db:migrate
pnpm mail:start
pnpm dev
```

Run `pnpm env:init` only on the first setup. It generates a signing key and refuses to overwrite an existing .env. Configure the data services below before migrating. Install Mailpit on PATH for local email or configure SMTP. Start at [the homepage](http://localhost:5173), use [the local inbox](http://127.0.0.1:8025) for verification, and visit [system status](http://localhost:5173/status) for dependency checks. [Swagger](http://127.0.0.1:3000/docs) is available during development.

### Start the configured Windows workspace

On the configured development machine, keep the existing root `.env`. After a reboot, open PowerShell in the project root and run:

```sh
pnpm db:start
pnpm mail:start
pnpm dev
```

The first command starts PostgreSQL 16 with pgvector on 5433 and Redis on 6379 in the dedicated `SupportFlow-Alpha` WSL 2 distribution. It also checks MongoDB on 27017, which starts automatically as a separate Windows service. The Windows PostgreSQL instance on 5432 is independent. The WSL data lives under `%LOCALAPPDATA%\SupportFlow\Alpha\WSL`. The command expects this distribution to be provisioned already.

Use `pnpm db:check` to check local reads and writes without starting services. It runs a vector query inside a rolled-back transaction, creates and removes a unique MongoDB test collection in the supportflow database, and checks a temporary Redis key with a TTL. This command is limited to IPv4 loopback URLs. Keep credentials private and avoid replacing the configured .env with the example.

### Connect services on a new machine

1. Start PostgreSQL with pgvector installed, MongoDB and Redis on your machine, or use existing development instances. Create a PostgreSQL database for this project. The example assumes a database and role named supportflow.
2. Set `DATABASE_URL`, `MONGODB_URI` and `REDIS_URL` in the root .env to match your services, including any required credentials and TLS settings. Use development credentials only. Default local ports are 5432, 27017 and 6379 respectively.
3. Run `pnpm db:migrate` with a PostgreSQL role that can enable the vector extension. No tenant data needs seeding yet.
4. Restart `pnpm dev` after changing .env. Check [readiness](http://127.0.0.1:3000/health/ready). A 503 response identifies unavailable dependencies. Check the vector migration if PostgreSQL alone is down.

Use `pnpm dev:frontend` and `pnpm dev:backend` in separate terminals if preferred. Vite reloads frontend edits and proxies /health and /docs to the API. Restart backend development to compile server edits. Ctrl+C stops the development processes. Database services have their own lifecycle.

| Command                          | Purpose                                                        |
| -------------------------------- | -------------------------------------------------------------- |
| pnpm verify                      | Format check, lint, type check, tests and build                |
| pnpm format                      | Format source                                                  |
| pnpm test                        | Run isolated API and frontend tests                            |
| pnpm build                       | Compile workspaces in dependency order                         |
| node scripts/smoke.mjs --offline | After building, check API behavior with unreachable stores     |
| node scripts/smoke.mjs           | After building and migrating, verify real connections          |
| pnpm hooks                       | Enable local Husky pre-commit checks. Use Conventional Commits |

## Environment

| Variables                            | Use                                                                                                  |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| NODE_ENV, LOG_LEVEL                  | Runtime mode and Pino threshold                                                                      |
| HOST, PORT                           | API bind address and port. Defaults to 127.0.0.1 and 3000                                            |
| WEB_ORIGIN                           | Exact allowed browser origin, HTTPS required in production                                           |
| DATABASE_URL, MONGODB_URI, REDIS_URL | Private backend connection URLs                                                                      |
| VITE_API_URL                         | Optional public API base URL for a separate frontend deployment. Never put secrets in Vite variables |

## Design

Start with the [requirements](docs/PROJECT_REQUIREMENTS.md), [architecture](docs/ARCHITECTURE.md), [database design](docs/DATABASE_DESIGN.md) and [delivery plan](docs/DEVELOPMENT_PLAN.md). See also [security](docs/SECURITY.md), [HTTP conventions](docs/API_STANDARDS.md), [deployment](docs/DEPLOYMENT.md) and [decisions](docs/adr/001-foundation.md).
