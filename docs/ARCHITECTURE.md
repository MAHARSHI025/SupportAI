# Architecture and review

One modular NestJS application serves versioned HTTP and eventually Socket.IO. A separate Nest application context hosts background tasks. Keep business rules in services, persistence in repositories and provider calls in adapters. Arrows show intended dependencies, including future phases.

```mermaid
flowchart LR
  Staff[Staff SPA] --> API
  Portal[Customer portal] --> API
  Widget[Sandboxed widget] --> API
  API[Nest REST and gateway] --> PG[(PostgreSQL + vector)]
  API --> Mongo[(MongoDB)]
  API --> Redis[(Redis)]
  PG -->|outbox poll| Worker
  Worker -->|BullMQ| Redis
  Worker --> Mongo
  Worker --> PG
  Worker --> Providers[AI / mail / storage / webhooks]
  API -->|signed access| Storage[Object storage]
```

## Module dependencies

The [Phase 5 worker](AUTOMATION.md) consumes SQL work through BullMQ. Policy validation lives in the server config package and browser-safe types in contracts. The worker uses no API imports. The notification feed and service clocks refresh over authenticated HTTP.

Phase 4 adds the [live chat gateway](CHAT.md) above SupportModule. Socket.IO uses WebSocket transport and a Redis adapter. Redis notifications invalidate authenticated clients' views. MongoDB stores permanent messages. Widget configuration and membership remain in PostgreSQL. The iframe launcher and standalone page share the visitor client and never restore a staff session.

Phase 3 [support](SUPPORT.md) imports the registered identity module once. The routing catalog, customer directory and ticket workflow share an authorized PostgreSQL transaction. The React workspace reads shared lifecycle rules from the contracts package. The server checks all transitions independently. Pending outbox events remain in PostgreSQL until Phase 5.

```mermaid
flowchart TD
  HTTP[HTTP controllers] --> Health --> Stores[Store probes]
  HTTP --> Access[Auth and permission guards] --> Membership[Identity and memberships]
  HTTP --> Tickets --> Customers
  Tickets --> Teams[Departments and agents]
  Tickets --> Outbox
  Gateway --> Access
  Gateway --> Conversations --> Customers
  Worker --> Outbox
  Worker --> Jobs[Assignment / SLA / rules / notifications]
  Jobs --> Tickets
  Worker --> AI --> Knowledge
  AI --> Quotas[Entitlements and usage]
  Analytics --> ReadModels[Authorized read models]
  Stores --> Config[Validated configuration]
```

Use explicit events for reverse communication. Shared libraries expose narrow public entrypoints. Neither executable imports the other.

## Technology responsibilities and workspace map

| Location                                         | Responsibility                                                                                                                                                                                                                             | Introduce |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------- |
| backend/api                                      | NestJS, DTO validation, Helmet, throttling, Swagger, Pino, health. Passport and Socket.IO later                                                                                                                                            | 1, 2, 4   |
| backend/worker                                   | Headless Nest runtime and resource lifecycle, then BullMQ and scheduled reconciliation                                                                                                                                                     | 1, 5      |
| frontend/web                                     | React, Vite, Router, Ant Design, Tailwind, Lucide, TanStack Query and Axios. Redux Toolkit for shared UI state when needed, React Hook Form/Zod for forms, Day.js for timezone display, Recharts for analytics, DOMPurify for rich content | 1 onward  |
| frontend/customer-portal, frontend/widget        | Customer experience and iframe loader with scoped Socket.IO sessions and demo host                                                                                                                                                         | 4         |
| packages/contracts                               | Browser-safe API contracts                                                                                                                                                                                                                 | 1         |
| backend/config, backend/database                 | Server environment schema, Pino, Drizzle/pg, Mongoose and ioredis                                                                                                                                                                          | 1         |
| packages/typescript-config                       | Strict TypeScript defaults. Root ESLint and Prettier enforce common style                                                                                                                                                                  | 1         |
| packages/ui, api-client, validation, core, types | Extract on first real sharing need. Keep browser dependencies independent of Node                                                                                                                                                          | 2 onward  |
| .github, scripts                                 | Native setup, CI and developer commands. Nginx, metrics and deployment hardening later                                                                                                                                                     | 1 onward  |
| tests                                            | Colocated Jest, Supertest and React Testing Library first. Add Playwright journeys, dedicated test services and k6 as workflows mature                                                                                                     | 1 onward  |

## Routes

- The public homepage is at / and the live service status view is at /status.
- Phase 2 adds /login, /signup, /register, /verify, /forgot-password, /reset-password, /onboarding, /workspaces, /w/:id and /profile. See [identity](IDENTITY.md). Platform administration remains planned.
- Under /w/:workspaceId load authorized dashboard, tickets/:ticketId, inbox/:conversationId, customers, agents, departments, roles, sla, automations, knowledge, ai, analytics, notifications, billing, integrations, widget, audit and settings by feature. Reset tenant query caches and disconnect rooms on switch. Hide unavailable controls and independently enforce access in the API.
- Serve customer tickets and chat on a separate origin. Authenticate widget messages and validate postMessage origins.

See [data model](DATABASE_DESIGN.md), [API](API_STANDARDS.md), [trust boundaries](SECURITY.md), [deployment](DEPLOYMENT.md) and [decisions](adr/001-foundation.md).
