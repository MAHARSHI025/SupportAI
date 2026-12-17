# SupportFlow AI requirements

See [automation](AUTOMATION.md) for the Phase 5 scope, defaults and follow-up work.

See the [Phase 4 guide](CHAT.md) for implemented human chat functions and outstanding production features.

The [Phase 3 guide](SUPPORT.md) distinguishes the implemented support workflow from the full product backlog below.

The product is a shared support platform for independent businesses. Staff can serve several businesses with different permissions. Customers use a portal or a site widget. A failed AI provider must never interrupt ticket creation or human support. [Original brief](./BRIEF.md) is the detailed backlog. [Plan](./DEVELOPMENT_PLAN.md) defines delivery gates.

| Area                  | Product outcome and constraints                                                                                                                                                                                                                                                                             |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identity              | Email registration, verification, login, recovery, session revocation, invitations and workspace switching. Optional OAuth and TOTP. Platform operators manage plans, business suspension, usage, audit and health separately from tenant permissions.                                                      |
| Administration        | Owners manage branding, locale, timezone, hours, holidays, departments, teams, roles, permissions, custom fields, settings, integrations, entitlements and widget policy. Managers oversee assignment, availability, escalation, performance and feedback.                                                  |
| Customer records      | Search and paginate profiles, history, notes, tags, status and custom fields. Support audited duplicate merges, CSV, privacy exports and deletion.                                                                                                                                                          |
| Tickets               | Agents triage, transfer, collaborate, resolve and reopen. Enforce explicit transitions and concurrency checks. Include per-business numbering, categories, priorities, source, tags, notes, files, watchers, linking, merging, bulk edits, saved filters, timeline, export, SLA and satisfaction.           |
| Messaging             | Three-pane staff inbox, customer portal and isolated branded widget. Anonymous or verified sessions, offline intake, allowed origins, handoff, typing, presence, delivery/read state, attachments, deduplication, acknowledgements and reconnect history.                                                   |
| Operations            | Configurable manual, round-robin, capacity, department, skills and availability rules. Durable calendar-aware deadlines with pause, warnings, reconciliation and escalation. Bounded declarative automation with execution history. Asynchronous preference-aware in-app, realtime and email notifications. |
| AI and knowledge      | Optional classification, tone, drafting, translation, summaries and sentiment. Validate outputs, record cost/usage, require human review of assisted replies. Version articles and files, extract, chunk, embed, cite tenant sources or escalate.                                                           |
| Reporting and billing | Role-specific dashboards, timezone-aware comparisons, filters, exports, scheduled reports, SLA, workload, satisfaction, usage and AI metrics. Plan limits, upgrades, cancellation, metering, payments and invoices in test mode only.                                                                       |
| Engineering           | Accessible responsive themes, least privilege, tenant isolation, observability, reproducible builds, migrations, CI, recovery procedures, synthetic demo data and cost controls. Measure latency and throughput under stated conditions before making performance claims.                                   |

Each delivery must cover validation, authorization, error and loading states, relevant indexes and migrations, tests, security review and updated documentation. Scope is incremental. A design entry does not imply a working endpoint.
