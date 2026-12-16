# Phase 3 support workflow

## Implementation order

1. Extend the membership permission catalog and reuse verified workspace scope. Add an additive migration with forced row policies and composite foreign keys.
2. Configure business preferences, routing departments, their agent rosters, ticket categories and typed custom fields. Keep Phase 2 invitations and role management.
3. Build the searchable customer directory and customer history before allowing ticket creation.
4. Allocate workspace numbers in PostgreSQL. Validate routing, fields and lifecycle on each write. Record the actor, timeline and pending events inside the transaction.
5. Connect workspace navigation, queue, editors and history. Test permissions, isolation, simultaneous creation, competing edits and the full lifecycle against a fresh schema. Run repository checks and migrate the local database.

## Schema plan

```mermaid
erDiagram
  businesses ||--o| support_settings : configures
  businesses ||--o| ticket_counters : sequences
  businesses ||--o{ departments : organizes
  departments ||--o{ department_members : includes
  business_members ||--o{ department_members : serves
  businesses ||--o{ custom_fields : defines
  businesses ||--o{ ticket_categories : defines
  businesses ||--o{ customers : supports
  customers ||--o{ tickets : requests
  departments o|--o{ tickets : routes
  business_members o|--o{ tickets : handles
  ticket_categories o|--o{ tickets : classifies
  tickets ||--|{ ticket_activities : records
  businesses ||--o{ audit_logs : retains
  audit_logs ||--|| outbox_events : enqueues
```

Settings and counters are independent so allocating a number does not upgrade a shared membership lock. Email uniqueness, ticket numbers and resource references are business scoped. Typed JSONB values use stable definition UUIDs. Each ticket revision has one activity. Notes remain internal. The outbox stores identifiers and versions for later asynchronous processing.

## Try it locally

Run `pnpm db:start`, `pnpm db:migrate`, `pnpm mail:start` and `pnpm dev`. Open [Workspaces](http://localhost:5173/workspaces) after [signing in](IDENTITY.md).

1. Open a workspace. The default view is Tickets. Team retains invitations and role management.
2. In Settings, set the business time zone, language code, holidays, weekly hours and ticket prefix. Defaults are English, Monday to Friday 09:00–17:00 and SF. Prefix changes affect new numbers and preserve the sequence.
3. Add a department and select the people who can receive assignments. Any active member can handle tickets. A department with no agents can still hold unassigned work. Add categories and optional or required text, number, date or yes/no fields. Clear Active to retire an entry. Existing references are retained.
4. Select New ticket. Search for a customer or add one and continue. Supply the subject and description. Assigning a person starts the ticket as assigned. Otherwise it starts open.
5. Use the ticket editor to change routing, add an internal note or move work forward. Resolve before closing. Closed tickets can reopen. The activity feed shows the actor, timestamp, changes and notes. Check Customers for contact details, internal notes and ticket history. Archived customers retain history and cannot open new tickets.

## API

All routes are relative to `/api/v1/workspaces/:id` and require a bearer token. Use the DTOs in `backend/api/src/support/dto.ts` and types in `packages/contracts/src/support.ts`. Browser routes use `/w/:id` followed by tickets, customers, team or settings.

| Method    | Path                                 | Purpose                                                                       |
| --------- | ------------------------------------ | ----------------------------------------------------------------------------- |
| GET       | /support                             | Preferences, permissions, rosters, workload, categories and field definitions |
| PUT       | /settings                            | Save preferences as owner or admin                                            |
| POST      | /departments, /categories            | Create or edit routing as manager, admin or owner                             |
| POST      | /fields                              | Create or edit a definition as admin or owner. Target and kind stay fixed     |
| GET, POST | /customers, /tickets                 | List or create                                                                |
| GET, PUT  | /customers/:target, /tickets/:target | Read or edit                                                                  |
| GET       | /tickets/:target/activity            | Newest revisions first                                                        |

Send version 0 to create and the last read version to edit. Catalog edits include the entry id. Ticket customer and source stay fixed. The server rejects stale saves with 409. Reload and reapply after reviewing changes. Duplicate names or customer emails also return 409. Send only known field UUIDs with correctly typed values. Omit empty optional values. Send null for unset assignment, department and category.

Lists accept page starting at 1 and return items and more. Search with q. Customers support state and sort. Tickets accept status, priority, customerId, departmentId, categoryId, agentId and unassigned=yes. Each page holds up to 20 results. Activity supports paging.

## Verification and limits

Run `pnpm test:identity` for HTTP integration against a temporary schema in local PostgreSQL. Run `pnpm verify` for repository checks. The business is the visibility boundary. Department membership governs new assignments. Changing a roster leaves existing tickets with their current assignees for explicit transfer. Active workload excludes resolved and closed tickets.

The [Phase 4 chat client](CHAT.md) uses business hours, private chat attachments, ratings and human replies. Scheduling, automatic assignment and SLA enforcement await automation. Ticket source labels describe intake and do not connect external channels. No notifications are delivered from the outbox yet. Ticket attachments, AI and billing remain future work.

Remaining backlog includes branding, shifts and skills, granular visibility, customer merge and privacy workflows, CSV import/export, bulk edits, saved views, linked and merged tickets, watchers, escalation, duplicate ticket matching, cursor pagination and production-scale search benchmarks. See [the brief](BRIEF.md) for the broader product requirements.
