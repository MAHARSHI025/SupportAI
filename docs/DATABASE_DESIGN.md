# Data ownership and initial ER model

The diagram shows the target model. Migration 0000 enables vector. Migrations 0001 and 0002 add users, account_links, user_sessions, refresh_tokens, businesses, business_members, roles, role_permissions, business_invitations and their access policies. Currently a membership has one role from the shared catalog. Custom roles and multiple grants are future extensions. See [identity](IDENTITY.md).

```mermaid
erDiagram
  users ||--o{ user_sessions : opens
  users ||--o{ business_members : joins
  businesses ||--o{ business_members : includes
  businesses ||--o{ roles : defines
  business_members ||--o{ member_roles : receives
  roles ||--o{ member_roles : grants
  roles ||--o{ role_permissions : includes
  permissions ||--o{ role_permissions : maps
  businesses ||--o{ departments : organizes
  departments ||--o{ department_members : contains
  business_members ||--o{ department_members : serves
  businesses ||--o{ customers : supports
  customers ||--o{ tickets : opens
  departments o|--o{ tickets : handles
  tickets ||--o{ ticket_assignments : tracks
  business_members ||--o{ ticket_assignments : accepts
  tickets ||--o{ ticket_activities : records
  sla_policies o|--o{ tickets : governs
  businesses ||--o{ outbox_events : produces
  businesses ||--o{ audit_logs : generates
  businesses ||--o{ knowledge_articles : owns
  knowledge_articles ||--|{ knowledge_article_versions : versions
  knowledge_article_versions ||--o{ knowledge_embeddings : indexes
  businesses ||--o{ subscriptions : holds
  subscription_plans ||--o{ subscriptions : prices
  subscriptions ||--o{ payments : receives
```

## PostgreSQL

Migration 0005 adds automation_settings, automation_runs, sla_cycles, agent_presence, notifications, notification_preferences and chat_signals under forced tenant scope. The worker_directory table exposes only opaque workspace IDs for discovery. A trigger captures lifecycle changes even during worker downtime. See [automation](AUTOMATION.md).

Migration 0003 implements the [support schema](SUPPORT.md). Department rosters reference active workspace members at write time. Current assignments live on tickets and revisions in ticket_activities record changes. Tags use arrays and custom values use validated JSONB. Audit and pending outbox entries share a composite key. Skills, shifts, watchers and feedback remain planned.

Use normalized snake_case Drizzle schemas. UUID public keys permit distributed generation. BIGINT identity is suitable for high-volume internal audit order. Use UTC TIMESTAMPTZ, integer minor units plus currency, validated JSONB settings, explicit checks and restrictive deletion. Use expand, backfill, switch, contract migrations with recovery tested first. No automatic DDL at API boot.

- Phase 2 adds global users, sessions with token families, permission catalog, businesses, invitations, settings and tenant memberships unique by (business_id, user_id). Scope role names and grants per business.
- Phase 3 adds departments, skills, shifts, customer tags and custom fields, ticket categories, tags, assignments, activities, watchers, feedback and outbox. Use composite (business_id, id) references, a locked counter per workspace and unique (business_id, ticket_number). Version edits. Start list indexes with business_id, status and updated_at plus id for stable cursors.
- Later add widget configuration, calendars, SLA rules, automation execution history, notification preferences, API keys, integrations and delivery records. Versioned vectors include business, article version, model, dimension and chunk order. Filter by access before returning results. Meter usage and deduplicate provider event IDs. Review EXPLAIN ANALYZE on realistic datasets.

## MongoDB and consistency

Phase 4 migration 0004 introduces the PostgreSQL chat_widgets table with forced business scope and a key-scoped discovery policy. MongoDB conversations and messages use compound tenant indexes initialized on first chat connection. See the [current model and local file strategy](CHAT.md). The conversation event stream and external file storage below are planned.

Store conversations, individual messages and conversation_events separately. Reference SQL customer and ticket UUIDs with business_id. Index (business_id, assigned_agent_id, updated_at), (business_id, customer_id) and (business_id, conversation_id, created_at, id). Deduplicate by unique business, conversation, sender and client message ID. Apply retention only to temporary sanitized integration_payloads and ai_execution_logs. Keep authoritative audit in SQL.

Commit a versioned outbox event alongside its SQL mutation. Relay with bounded retries and claim leases. Consumers recheck tenancy, deduplicate by event ID and upsert deterministically before acknowledging. Reconcile stranded events and inspect failed jobs. Persist Mongo messages before broadcasting and resync by cursor. Cross-store delivery is at least once.

Redis stores transient cache entries with TTL, rate counters, presence, pub/sub and queues. Use supportflow:{environment}:tenant:{businessId}:resource:{id}. Separate evictable caches from non-evicting queues in production. Reconstruct deadlines from SQL. Private object storage holds file bytes only.
