# Foundation decisions

## 001 · Modular monolith with separate worker

Shared transactional workflows and a small team favor one Nest codebase with feature boundaries. Independent worker startup allows long-running jobs to scale separately. Extract services only after measured contention justifies distributed operations.

## 002 · Shared schema with enforced tenant context

A shared schema keeps migrations manageable and supports multi-workspace accounts. A single missed filter can leak records. Require scoped foreign keys, repository filters, transaction-local RLS and negative integration tests before onboarding.

## 003 · Authoritative stores and eventual delivery

SQL owns business constraints. Mongo owns conversation history. Redis is recoverable coordination. Separate persistence makes a single atomic write across stores unavailable. Accept delayed propagation, use a transactional outbox, replayable versioned events and idempotent consumers.

## 004 · Readiness and scope

Expose a real service status screen while no tenant exists. Require all three configured stores for foundation readiness so a missing migration is observable. Isolate liveness from infrastructure and AI. Revisit per-feature degradation when independent traffic classes exist.

## 005 · One staff application

Role duplication across frontends would multiply permission and accessibility changes. Share the staff router with permission gates, isolate public customer surfaces and defer unused packages. The server remains responsible for every authorization decision.
