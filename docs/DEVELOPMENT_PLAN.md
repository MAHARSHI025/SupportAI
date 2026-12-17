# Delivery plan

## Phase 1 acceptance criteria

- Review the full requirements, dependency graph, ownership, isolation, route plan and decisions before application code.
- Reproduce a frozen pnpm workspace with strict TypeScript and Turbo builds. Keep browser imports server-free.
- Start API, independent worker context and responsive Vite status page. Validate environment without printing secrets. Confirm graceful resource cleanup.
- Start persistent local PostgreSQL, MongoDB and Redis with health checks, apply the explicit vector migration twice and verify readiness against all three. Confirm liveness stays available on failure and readiness recovers.
- Test envelopes, request IDs, invalid configuration, sanitization, validation, status rendering and retry. Pass formatting, lint, type checking, tests and builds. Provide initial CI and setup instructions.
- Track evidence and outstanding checks in [progress](PROGRESS.md). No business features before this gate.

## Subsequent phases

See the [Phase 5 worker and verification plan](AUTOMATION.md).

See the [Phase 4 implementation sequence](CHAT.md) for the current chat protocol, testing scope and follow-up work.

See the [Phase 3 schema and implementation sequence](SUPPORT.md) and [local evidence](PROGRESS.md).

| Phase        | Prerequisite and implementation order                                                                        | Exit evidence                                                         |
| ------------ | ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| 2 Identity   | Foundation → sessions → verified accounts → onboarding and invitations → membership, RBAC and tenant context | Rotation/reuse tests, switching and negative isolation tests          |
| 3 Support    | Membership → teams, settings and customers → categories and tickets → audit and outbox                       | Concurrent numbering, edit conflicts, permissions and lifecycle tests |
| 4 Realtime   | Customers and tickets → Mongo history → gateway and Redis adapter → inbox, portal, widget and files          | Reconnect, duplicate delivery, room denial and origin tests           |
| 5 Automation | Outbox → BullMQ relay → assignment, calendar SLA, rules and delivery                                         | Repeat processing, downtime recovery and rule limits                  |
| 6 AI         | Workers → provider interface → Gemini classification, drafts, sentiment, summaries and quotas                | Mock outages, invalid responses and review controls                   |
| 7 Knowledge  | Files and AI → versioned extraction → embeddings → retrieval and handoff                                     | Citation, deletion, isolation and prompt injection tests              |
| 8 Reporting  | Stable domain events → metrics and dashboards → entitlements and test billing                                | Metric fixtures, webhook replay and server quota tests                |
| 9 Hardening  | Full flows → security, accessibility, recovery, observability and k6                                         | Playwright journeys, restore drill, measured latency report           |
| 10 Portfolio | Hardened release → synthetic demo and approved free deployment                                               | Verify provider terms, smoke tests, screenshots and rollback record   |
