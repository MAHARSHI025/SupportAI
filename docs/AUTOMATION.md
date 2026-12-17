# Phase 5 automation

## Implementation sequence

1. Add workspace-scoped configuration, availability, notifications, decisions and deadline records. Keep manual assignment and email off by default.
2. Consume SQL outbox events in BullMQ. Validate workspace and role at execution. Lock routing state before the ticket and use versioned edits. Record actions, decisions and failures.
3. Compute response and resolution targets in local business time. Track waiting intervals, actual responses and reopen cycles in PostgreSQL. Queue delayed checks and rescan after downtime.
4. Connect the configuration, personal notifications, queue and ticket UI. Verify repeated delivery, concurrent assignment, timing, tenant isolation and rule limits using isolated data.

```mermaid
erDiagram
 businesses ||--o| automation_settings : configures
 business_members ||--o| agent_presence : updates
 business_members ||--o| notification_preferences : chooses
 business_members ||--o{ notifications : receives
 tickets ||--o{ sla_cycles : measures
 tickets ||--o{ automation_runs : records
 audit_logs ||--|| outbox_events : schedules
```

## Try it locally

Use the standard local setup in the [README](../README.md). Run `pnpm db:start`, `pnpm mail:start`, `pnpm db:migrate` and `pnpm dev`. Start the worker alongside the API and web application. The worker reads WORKER_CONCURRENCY from the server environment, defaulting to two jobs with a maximum of eight.

1. Sign in as a workspace owner or admin and open Automation. Routing starts in manual mode. Enable automatic routing only for workspaces where it should run.
2. Select Round robin for rotation or Fewest active tickets for workload balancing. Department only requires a department, Match ticket tags to skills requires a matching tag, and Online agents only requires recent presence. All three use workload to break ties. Use the checkboxes to opt members out. Each member starts with capacity for ten active tickets. All strategies respect configured shifts, department rosters and capacity. Manual edits remain available.
3. In Service targets add a priority, optional department and category, first response and resolution minutes, and an advance warning. Zero warning minutes disables reminders. A matching department takes precedence over category alone. A match for both wins. With business hours enabled, targets consume only working minutes in the workspace timezone. Set the schedule and holidays under Settings. Use at least one open day.
4. Add rules under Rules and save the combined draft. For example, match an urgent created ticket, apply the tag billing and notify leads. A breach rule can escalate the priority, transfer the department or assign an agent. Direct rule assignment is an explicit override of the strategy and shift preferences. The worker checks roster, eligibility and capacity. Review Recent activity and retry failed events and emails on the Automation page.
5. Open a new ticket. The service panel updates every 15 seconds. The worker also processes new chat messages and ratings. Link a conversation to a ticket through Inbox → Manage. A public staff reply records first response. Internal notes do not. Record first response is for replies made elsewhere and sends nothing. If the ticket has already been resolved without a recorded reply, its resolution time is the fallback for measuring the response deadline.
6. Open Notifications in the workspace. Leads and the assignee receive updates. Each member can choose in-app or email alerts, mark an individual update read by opening it, or mark all read. The web client checks every 15 seconds while active. Online routing uses a 90-second workspace heartbeat. Email requires the recipient to opt in and uses the configured SMTP service. Local mail stays in [Mailpit](http://127.0.0.1:8025).

## Durability and isolation

Migration 0005 registers only opaque business IDs in worker_directory. All business data remains under forced row policies. Jobs carry IDs, a task kind and optional cycle or version. The worker scopes its transaction, checks active business status and uses a PostgreSQL advisory lock per business. It locks the ticket before assignment. Automatic changes are attributed to the administrator who saved the policy and identified as automated in the timeline. Removing that administrator's rights disables their policy until another administrator saves it.

The worker scans every five seconds. Pre-migration outbox rows are acknowledged without creating alerts. A new unassigned ticket is eligible for another routing attempt after a minute, then every five minutes if it remains open or reopened. A stale event never replaces a newer ticket revision. One event runs at most twenty validated rules in order. Conditions see earlier changes. No scripts execute. Automated edits record activity and audit and do not feed another rule pass.

Waiting for the customer pauses both clocks. Reopening starts a fresh SLA cycle. Target changes apply to active cycles, measured from their original start. The service report counts cycles. A cycle with either missed deadline counts once as breached. Deadlines use calendar windows with an upper search bound of ten years. Existing tickets acquire a cycle on their next lifecycle edit. PostgreSQL persists the next check. BullMQ holds delayed jobs and wakes up for upcoming deadlines. The scan reconstructs missing work after a restart or Redis loss. Warning and breach delivery is deduplicated by cycle, metric and stage.

The environment-specific BullMQ queue handles separate event, deadline, chat, routing and email job types. Completed jobs are removed. Failed jobs retain up to 500 records for a day. Jobs use four attempts and exponential backoff. SQL retains unresolved events and mail failures for admin retry. SMTP has bounded timeouts and a stable message ID. A crash after SMTP acceptance but before database commit can still duplicate an email. MongoDB and PostgreSQL cannot commit atomically. Retrying a chat message with its original ID replays the SQL signal without duplicating the message.

## Scope

Run `pnpm test:automation` against local PostgreSQL and Redis and `pnpm test:identity` for the HTTP and live chat integration suite. Tests create isolated data. The current release uses one queue and periodic in-app synchronization. Browser push, arbitrary external webhooks, AI actions, cloud delivery, scheduled shifts by weekday, a dedicated operator job dashboard and long-term reporting remain follow-up work. Assignment and SLA policies apply to tickets. Standalone conversations retain manual routing. Only linked conversations run ticket rules.
