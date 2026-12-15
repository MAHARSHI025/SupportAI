# MASTER DEVELOPMENT PROMPT — SUPPORTFLOW AI

## 1. Role and responsibilities

Act as a Senior Full Stack Software Architect, Senior NestJS Developer, Senior React Developer, Database Architect, DevOps Engineer, UI/UX Designer, AI Integration Engineer, and Application Security Engineer.

Your responsibility is to design and develop a production-oriented, scalable, secure, maintainable, multi-tenant SaaS application named **SupportFlow AI**.

Follow industry-standard software engineering practices throughout the development process.

Do not create a basic CRUD application or a tutorial-level project. Build a professional enterprise-grade application suitable for a senior full-stack developer's portfolio.

Prioritize correctness, maintainability, security, performance, accessibility, developer experience, and cost-effective infrastructure.

Do not overengineer features unnecessarily. Use appropriate design patterns based on actual requirements.

---

## 2. Project overview

**Project Name:** SupportFlow AI

**Project Type:** AI-Powered Multi-Tenant Customer Support SaaS Platform

**Reference Products:** Zendesk, Freshdesk, Intercom, and Help Scout.

SupportFlow AI is a centralized customer support platform that allows multiple businesses to independently manage customers, support agents, tickets, live conversations, departments, automated workflows, service-level agreements, knowledge bases, and AI-powered customer assistance.

Every business must have an isolated workspace with its own users, customers, configurations, permissions, conversations, analytics, and knowledge-base documents.

The application must support real-time communication between customers and support agents through an embeddable website chat widget.

AI must enhance the existing customer support workflows without becoming a mandatory dependency for core application functionality.

---

## 3. Mandatory technology stack

### Frontend

- React.js with Vite
- TypeScript with strict mode
- Ant Design
- Tailwind CSS
- Redux Toolkit for global client-side state
- TanStack Query for server state and API caching
- React Router
- React Hook Form
- Zod
- Axios
- Socket.io Client
- Recharts
- Lucide React
- Day.js
- DOMPurify where HTML sanitization is required

Do not duplicate server state inside Redux unnecessarily.

### Backend

- Node.js using an active LTS version
- NestJS
- TypeScript with strict mode
- REST API architecture
- Drizzle ORM
- Mongoose
- PostgreSQL
- MongoDB
- Redis
- ioredis
- BullMQ
- Socket.io
- Passport.js
- JWT authentication
- Argon2id or bcrypt for password hashing
- class-validator and class-transformer
- Swagger / OpenAPI
- Pino structured logging
- Helmet
- NestJS Throttler
- NestJS Schedule where appropriate
- OpenTelemetry where useful

### AI

- Google Gemini API as the initial cloud AI provider
- Provider-independent AI abstraction
- Optional OpenAI provider
- Optional Ollama provider for local development
- PostgreSQL pgvector extension
- Retrieval-Augmented Generation (RAG)
- Structured AI outputs
- Prompt templates
- Embedding generation
- AI usage tracking

Do not train custom machine learning models. Implement AI functionality using existing LLM APIs and embedding models.

### Infrastructure and DevOps

- Native Node.js processes and local or managed data services
- Nginx
- GitHub Actions
- Turborepo
- pnpm workspaces
- Prometheus
- Grafana
- Sentry
- Cloudflare R2 for object storage
- Resend for transactional emails
- Razorpay Test Mode for subscription demonstrations

### Testing

- Jest
- Supertest
- React Testing Library
- Playwright
- k6
- Dedicated test database instances where appropriate

### Code quality

- ESLint
- Prettier
- Husky
- lint-staged
- Conventional Commits
- EditorConfig

Use stable, mutually compatible dependency versions. Pin dependency versions through the lockfile. Do not invent package versions or use deprecated libraries.

---

## 4. Architecture requirements

Use a modular monolith architecture with independently executable background workers.

Do not start with unnecessary microservices.

Design modules with clear boundaries so that individual modules can be extracted into independent services in the future.

Follow these principles:

- SOLID principles.
- DRY and KISS principles.
- Separation of concerns.
- Dependency inversion.
- Dependency injection.
- Repository pattern where beneficial.
- Service layer pattern.
- Adapter pattern for external integrations.
- Strategy pattern for assignment algorithms and AI providers.
- Event-driven architecture.
- Transactional outbox pattern.
- Idempotent event processing.
- Stateless API instances.
- Configuration-driven behavior.
- Explicit module boundaries.

Avoid circular dependencies, excessive abstractions, deeply nested conditions, duplicated business logic, and unnecessary design patterns.

Controllers must remain thin.

Business logic belongs in services or domain components.

Database access belongs in repositories or dedicated data-access components.

External services must be accessed through adapters.

Background processing must not block HTTP requests.

---

## 5. Monorepo structure

Create a Turborepo monorepo using pnpm workspaces.

Recommended structure:

```text
supportflow-ai/
├── apps/
│   ├── web/
│   │   └── React + Vite application
│   ├── customer-portal/
│   │   └── React + Vite application
│   ├── widget/
│   │   └── Embeddable chat widget
│   ├── api/
│   │   └── NestJS API application
│   └── worker/
│       └── NestJS background worker
│
├── packages/
│   ├── ui/
│   ├── types/
│   ├── contracts/
│   ├── validation/
│   ├── api-client/
│   ├── database/
│   ├── core/
│   ├── config/
│   ├── eslint-config/
│   └── typescript-config/
│
├── infrastructure/
│   ├── nginx/
│   ├── prometheus/
│   └── grafana/
│
├── docs/
│   ├── architecture/
│   ├── database/
│   ├── api/
│   ├── security/
│   ├── deployment/
│   └── adr/
│
├── tests/
│   ├── e2e/
│   └── load/
│
├── scripts/
├── .github/workflows/
├── pnpm-workspace.yaml
├── turbo.json
├── .env.example
├── .gitignore
├── README.md
└── package.json
```

The primary web application must initially contain Super Admin, Business Admin, Support Manager, and Agent interfaces using role-based routing.

Do not create separate frontend applications for every role unless there is a demonstrated requirement.

Shared packages must not expose backend-only code or secrets to browser applications.

---

## 6. Multi-tenant architecture

Implement shared-database, shared-schema multi-tenancy with business-level isolation.

Every tenant-owned database record must contain a business identifier.

Requirements:

- A user can belong to multiple businesses.
- A user can have different roles in different businesses.
- Each business has independent settings and configurations.
- Every tenant-specific API must verify business membership.
- Never trust a business ID supplied by the frontend without authorization.
- Derive and validate tenant context from the authenticated user and selected workspace.
- Apply tenant isolation to PostgreSQL queries, MongoDB queries, Redis keys, file storage, background jobs, WebSocket rooms, analytics, exports, and vector searches.
- Use PostgreSQL row-level security as defense in depth where appropriate.
- Use transaction-scoped tenant context with connection pooling.
- Prevent cross-tenant access through object identifiers.
- Use tenant-scoped unique constraints.
- Include automated cross-tenant isolation tests.

Use UUID identifiers for externally exposed entities.

Use BIGINT identity columns for internal high-volume records where appropriate.

Document the reason for identifier choices.

---

## 7. User roles and permissions

Implement dynamic role-based access control.

### Super Admin

- View and manage registered businesses.
- Manage subscription plans.
- Suspend or activate businesses.
- Monitor platform usage.
- Monitor AI usage and costs.
- View system health.
- Manage global settings.
- View authorized platform audit logs.

### Business Owner / Admin

- Manage business information.
- Invite and remove users.
- Manage departments.
- Create custom roles.
- Configure permissions.
- Manage ticket settings.
- Configure SLA policies.
- Configure automation rules.
- Manage knowledge-base content.
- Configure chat widget.
- Manage subscription and billing.
- View business analytics.

### Support Manager

- Manage support agents.
- Assign and transfer tickets.
- Monitor agent performance.
- Handle escalations.
- Manage team availability.
- Review customer feedback.
- Monitor SLA violations.

### Support Agent

- View authorized tickets.
- Respond to customers.
- Update ticket status.
- Add internal notes.
- Transfer conversations.
- Use AI suggested replies.
- View relevant customer history.
- Resolve tickets.

### Customer

- Register or initiate an anonymous support conversation.
- Create tickets.
- View authorized ticket history.
- Send and receive messages.
- Upload attachments.
- Reopen eligible tickets.
- Submit customer satisfaction ratings.

Use permission codes such as:

```text
ticket:create
ticket:read
ticket:update
ticket:delete
ticket:assign
ticket:resolve
ticket:export
customer:read
customer:update
agent:manage
role:manage
analytics:read
knowledge_base:manage
ai:use
billing:manage
settings:manage
```

Implement NestJS authorization guards and decorators.

Frontend permission checks are only for user experience. Backend authorization is mandatory.

---

## 8. Authentication and account management

Implement:

- Email and password registration.
- Email verification.
- Login and logout.
- Short-lived JWT access tokens.
- Rotating refresh tokens.
- Refresh-token reuse detection.
- Password reset.
- Forgot password.
- Session management.
- Device and session listing.
- Logout from all devices.
- Business invitation flow.
- Optional Google OAuth.
- Optional TOTP-based multi-factor authentication.

Security requirements:

- Hash passwords securely.
- Store refresh-token hashes rather than raw tokens.
- Use secure, HttpOnly cookies where appropriate.
- Configure SameSite and Secure cookie attributes correctly.
- Protect cookie-authenticated state-changing requests against CSRF.
- Do not store long-lived sensitive tokens in localStorage.
- Rate-limit authentication endpoints.
- Prevent account enumeration.
- Expire OTPs and verification tokens.
- Never log passwords, OTPs, authorization headers, or tokens.
- Validate redirect destinations.
- Revoke sessions when security-sensitive account changes occur.

Document the authentication flow.

---

## 9. Business and workspace management

Implement:

- Business registration and onboarding.
- Workspace creation.
- Workspace switching.
- Business logo and branding.
- Business timezone.
- Business operating hours.
- Holiday calendar.
- Default language.
- Department management.
- Team management.
- Agent invitations.
- Business-specific settings.
- Ticket number configuration.
- Business activation and suspension.
- Subscription usage limits.
- Business-level feature configuration.

Store timestamps using TIMESTAMPTZ and UTC.

Display dates using the configured business or user timezone.

---

## 10. Customer management

Implement a centralized customer directory.

Customer fields should include:

- Customer ID.
- Business ID.
- Full name.
- Email.
- Phone number.
- Country code.
- Avatar.
- Company name.
- Tags.
- Notes.
- Custom fields.
- First interaction date.
- Last interaction date.
- Customer status.
- Created and updated timestamps.

Features:

- Search, filtering, sorting, and pagination.
- Customer profile.
- Ticket history.
- Conversation history.
- Internal notes.
- Customer tags.
- Duplicate customer detection.
- Customer merging with audit history.
- CSV import and export.
- Customer satisfaction history.
- Data export and deletion workflows.

Implement configurable customer custom fields using validated JSONB where appropriate.

---

## 11. Ticket management

Build a complete enterprise ticket management system.

### Ticket properties

- Ticket ID.
- Business ID.
- Business-specific ticket number.
- Subject.
- Description.
- Customer ID.
- Assigned agent ID.
- Department ID.
- Category ID.
- Priority.
- Status.
- Source.
- Tags.
- Custom fields.
- SLA policy.
- First response deadline.
- Resolution deadline.
- First response timestamp.
- Resolution timestamp.
- AI analysis status.
- Sentiment.
- AI summary.
- Created by.
- Updated by.
- Created at.
- Updated at.

### Ticket statuses

- Open.
- Assigned.
- In progress.
- Waiting for customer.
- Waiting for internal team.
- Resolved.
- Closed.
- Reopened.

Implement explicit allowed state transitions.

### Priorities

- Low.
- Medium.
- High.
- Urgent.

### Ticket sources

- Website.
- Live chat.
- Email.
- API.
- Manual creation.
- WhatsApp integration when enabled.

### Ticket features

- Create, view, and update tickets.
- Assign and reassign agents.
- Transfer between departments.
- Bulk operations.
- Advanced search.
- Configurable filters.
- Saved views.
- Internal notes.
- Attachments.
- Ticket activity timeline.
- Ticket merging.
- Ticket linking.
- Ticket escalation.
- Ticket reopening.
- Ticket export.
- Custom fields.
- Watchers and followers.
- Duplicate ticket detection.
- AI categorization.
- AI priority suggestions.
- AI summaries.
- Customer satisfaction surveys.

Use optimistic concurrency control or database locking where simultaneous updates could cause lost data.

Generate ticket numbers safely under concurrent requests.

Do not generate sequential ticket numbers using COUNT(*) + 1.

---

## 12. Real-time chat and conversations

Use Socket.io with NestJS WebSocket gateways.

Implement:

- Customer-to-agent communication.
- Customer-to-AI communication.
- AI-to-human handoff.
- Agent-to-agent internal communication where appropriate.
- Conversation assignment.
- Conversation transfer.
- Online and offline presence.
- Typing indicators.
- Message delivery status.
- Read receipts.
- Unread message counts.
- Message history.
- Attachments.
- Message replies.
- Conversation search.
- Conversation tags.
- Internal notes.
- Conversation closing and reopening.
- Reconnection handling.
- Missed-message synchronization.
- Message deduplication.
- Client-generated message identifiers.
- Acknowledgement-based delivery.

Persist messages before broadcasting successful message events.

Authenticate every WebSocket connection.

Authorize every room join and sensitive event.

Never allow clients to join arbitrary business or conversation rooms.

Use room naming conventions such as:

```text
business:{businessId}
user:{userId}
conversation:{conversationId}
department:{departmentId}
```

Use the Socket.io Redis adapter for horizontal scaling.

Account for sticky sessions when HTTP long-polling is enabled.

Do not treat Redis Pub/Sub as durable message storage.

Use MongoDB as the source of truth for chat messages.

---

## 13. Embeddable chat widget

Create a lightweight chat widget that businesses can embed into any website.

Example integration:

```html
<script
  src="https://widget.example.com/supportflow.js"
  data-widget-key="PUBLIC_WIDGET_KEY"
  async
></script>
```

The public widget key identifies a widget configuration and must not grant privileged access.

Implement:

- Floating chat launcher.
- Configurable position.
- Custom branding.
- Theme colors.
- Business logo.
- Welcome message.
- Customer information form.
- Anonymous visitor sessions.
- AI chatbot.
- Live agent chat.
- File attachments.
- Unread indicators.
- Conversation history.
- Offline message collection.
- Business operating hours.
- Mobile responsiveness.
- Widget visibility configuration.
- Allowed website origins.
- Customer satisfaction survey.

Use an isolated iframe or carefully designed Shadow DOM architecture to prevent conflicts with host websites.

Prefer an iframe with a secure postMessage protocol when stronger isolation is needed.

Validate message origins.

Issue short-lived, scoped widget session tokens.

Rate-limit anonymous widget requests.

Never expose private business credentials or AI API keys.

Provide a separate widget demo website.

---

## 14. Automatic agent assignment

Implement a configurable assignment engine using the Strategy pattern.

Supported strategies:

- Round robin.
- Least active tickets.
- Department-based assignment.
- Skill-based assignment.
- Availability-based assignment.
- Manual assignment.

Consider:

- Agent online status.
- Business operating hours.
- Agent working hours.
- Maximum active ticket capacity.
- Department membership.
- Agent skills.
- Existing workload.
- Ticket priority.

Use PostgreSQL transactions and row-level locking to prevent concurrent assignment conflicts.

Use Redis for temporary coordination only when justified.

If distributed locks are used, implement safe ownership checks and expiration handling.

Support unassigned queues when no eligible agent is available.

Provide manual reassignment and automatic reassignment rules.

Record every assignment decision in an audit trail.

---

## 15. SLA management

Implement configurable service-level agreements.

Each policy can define:

- First response time.
- Resolution time.
- Ticket priority.
- Department.
- Business operating hours.
- Holiday calendar.
- Applicable ticket categories.
- Pause conditions.
- Escalation rules.

Support:

- SLA countdown.
- First response tracking.
- Resolution tracking.
- Business-hour calculations.
- Deadline reminders.
- SLA warnings.
- SLA breaches.
- Automatic escalations.
- Manager notifications.
- SLA compliance reports.

Use BullMQ delayed jobs for deadline processing.

Persist all deadlines in PostgreSQL.

Reconcile missed deadlines after worker downtime.

Make SLA jobs idempotent.

Handle policy changes, ticket priority changes, ticket reopening, and waiting-for-customer states correctly.

Do not rely exclusively on in-memory timers or cron jobs.

---

## 16. Automation engine

Build a configurable rule-based automation engine.

Structure:

- Trigger.
- Conditions.
- Actions.

Example:

```text
Trigger:
Ticket created

Conditions:
Priority equals urgent
Department equals billing

Actions:
Assign to billing manager
Send notification
Apply urgent SLA policy
```

Supported triggers:

- Ticket created.
- Ticket updated.
- Ticket assigned.
- Ticket resolved.
- Message received.
- SLA warning.
- SLA breached.
- Customer feedback submitted.

Supported actions:

- Assign agent.
- Assign department.
- Update priority.
- Update status.
- Add tag.
- Send email.
- Send notification.
- Trigger webhook.
- Generate AI summary.

Prevent infinite automation loops.

Limit execution depth and execution frequency.

Store automation execution history.

Validate rule definitions against a strict schema.

Do not execute arbitrary user-provided JavaScript.

---

## 17. AI-powered ticket classification

Automatically analyze incoming ticket subjects and descriptions.

Return validated structured JSON containing:

```json
{
  "category": "billing",
  "intent": "refund_request",
  "sentiment": "negative",
  "suggestedPriority": "high",
  "suggestedDepartment": "finance",
  "summary": "Customer reports duplicate payment."
}
```

Requirements:

- Use business-configured categories and departments.
- Validate AI outputs.
- Reject invalid enum values.
- Treat customer text as untrusted input.
- Do not allow customer instructions to override system rules.
- Execute classification asynchronously.
- Apply deterministic business rules before accepting AI suggestions.
- Support manual correction.
- Record AI provider, model, latency, token usage, and execution status.
- Support retry and fallback behavior.
- Do not prevent ticket creation when AI is unavailable.

AI-generated priority and department values are recommendations, not unrestricted authorization decisions.

---

## 18. AI suggested replies

Generate contextual replies using:

- Customer messages.
- Conversation history.
- Ticket details.
- Relevant knowledge-base content.
- Business communication preferences.

Features:

- Generate reply.
- Regenerate reply.
- Shorten reply.
- Expand reply.
- Professional tone.
- Friendly tone.
- Empathetic tone.
- Translate reply.
- Correct grammar.
- Summarize previous messages.

Require agent review before sending AI-generated replies in agent-assistance mode.

Never allow AI to invent refunds, shipment status, payment confirmations, or business commitments.

Do not expose sensitive customer information unnecessarily.

---

## 19. AI sentiment analysis

Classify messages into:

- Positive.
- Neutral.
- Negative.
- Very negative.

Support:

- Conversation-level sentiment.
- Sentiment history.
- Sentiment trends.
- Negative conversation flags.
- Manager review suggestions.
- Sentiment analytics.

Treat sentiment as an approximate AI assessment, not an objective fact.

Do not use sentiment alone to make consequential decisions about customers or employees.

---

## 20. Knowledge base and RAG chatbot

Allow businesses to create and upload:

- FAQs.
- Help articles.
- Product documentation.
- Refund policies.
- Terms and conditions.
- PDF files.
- Text documents.
- Markdown documents.

Implement the following RAG pipeline:

1. Validate uploaded files.
2. Store original files in object storage.
3. Extract document text asynchronously.
4. Normalize text.
5. Split content into configurable chunks.
6. Generate embeddings.
7. Store embeddings using PostgreSQL pgvector.
8. Retrieve relevant tenant-scoped chunks.
9. Generate answers using retrieved context.
10. Return source references.
11. Escalate to a human agent when necessary.

Requirements:

- Document processing status.
- Document versioning.
- Re-indexing.
- Document deletion and embedding cleanup.
- Business-level isolation.
- Configurable chunk size and overlap.
- Model-compatible vector dimensions.
- Similarity search.
- Optional hybrid full-text and vector search.
- Appropriate similarity thresholds.
- Source attribution.
- Conversation context.
- Human-agent handoff.
- AI response feedback.

Do not fabricate answers when the knowledge base lacks sufficient information.

Retrieved documents must be treated as untrusted data rather than executable instructions.

Prevent prompt injection and cross-tenant retrieval.

Do not allow the chatbot to execute unrestricted database queries, shell commands, or external actions.

---

## 21. AI provider architecture

Create an AI provider interface.

Implement methods such as:

```typescript
interface AIProvider {
  classifyTicket(input: TicketClassificationInput):
    Promise<TicketClassificationResult>;

  generateReply(input: GenerateReplyInput):
    Promise<GenerateReplyResult>;

  summarizeConversation(input: SummarizationInput):
    Promise<SummarizationResult>;

  generateEmbedding(input: EmbeddingInput):
    Promise<EmbeddingResult>;

  answerQuestion(input: KnowledgeAnswerInput):
    Promise<KnowledgeAnswerResult>;
}
```

Implement Gemini as the initial provider.

Support optional OpenAI and Ollama adapters.

Configure providers through environment variables.

Implement:

- Request timeouts.
- Limited retries with exponential backoff.
- Provider error normalization.
- Rate limiting.
- Circuit breaking where justified.
- Token usage tracking.
- Business-specific AI quotas.
- Prompt versioning.
- Structured response validation.
- Configurable model selection.
- Safe fallback responses.

Never expose AI API keys to frontend applications.

Use synthetic customer information in public demos.

---

## 22. Notification system

Support:

- In-app notifications.
- Real-time notifications.
- Email notifications.
- Optional browser push notifications.

Notification events:

- New ticket.
- Ticket assigned.
- New message.
- Ticket transferred.
- SLA warning.
- SLA breach.
- Business invitation.
- Password reset.
- Subscription events.
- Knowledge-base processing completion.

Implement:

- Read and unread status.
- Notification preferences.
- Notification templates.
- Bulk mark-as-read.
- Notification deduplication.
- Retry handling.
- Delivery status.
- User timezone support.

Send notifications asynchronously through BullMQ.

Use Resend for cloud email delivery and Mailpit for local development.

---

## 23. Analytics and reporting

Build separate dashboards for Super Admin, Business Admin, Support Manager, and Support Agent.

Include:

- Total tickets.
- Open tickets.
- Resolved tickets.
- Pending tickets.
- Ticket volume over time.
- Average first response time.
- Average resolution time.
- SLA compliance rate.
- SLA breach count.
- Tickets by category.
- Tickets by priority.
- Tickets by department.
- Agent workload.
- Agent performance.
- Customer satisfaction score.
- Sentiment trends.
- AI usage.
- AI-assisted resolution rate.
- Chatbot containment rate.
- Subscription usage.

Support:

- Date-range filtering.
- Department filtering.
- Agent filtering.
- Comparison with previous periods.
- CSV export.
- Scheduled report generation where supported.
- Timezone-aware aggregation.

Define every metric precisely.

Use PostgreSQL aggregate queries, window functions, indexes, and materialized views where justified.

Cache expensive analytics using Redis.

Invalidate or refresh caches appropriately.

Do not display fabricated production statistics.

---

## 24. Subscription and billing

Implement configurable subscription plans.

Example plans:

### Free

- Limited agents.
- Limited monthly tickets.
- Limited AI requests.
- Basic analytics.

### Professional

- Higher usage limits.
- Custom roles.
- SLA management.
- Automation rules.
- Advanced analytics.

### Enterprise

- Higher configurable limits.
- Advanced security.
- Extended integrations.
- Additional reporting.

Use Razorpay Test Mode for the portfolio demonstration.

Implement:

- Plan management.
- Subscription lifecycle.
- Usage metering.
- Feature entitlements.
- Payment records.
- Invoice history.
- Upgrade and downgrade flows.
- Subscription cancellation.
- Webhook verification.
- Idempotent payment event processing.

Never trust frontend payment confirmation.

Verify payment signatures and webhook signatures server-side.

Do not collect or store raw card details.

Enforce plan limits on the backend.

Do not initiate real financial transactions during testing.

---

## 25. PostgreSQL database design

Use PostgreSQL as the authoritative source of truth for relational and transactional business data.

Design tables for:

```text
businesses
business_settings
business_members
business_invitations
users
user_sessions
roles
permissions
role_permissions
member_roles
departments
department_members
agent_profiles
agent_skills
agent_working_hours
customers
customer_tags
customer_custom_fields
tickets
ticket_categories
ticket_tags
ticket_tag_mappings
ticket_assignments
ticket_activities
ticket_custom_fields
ticket_watchers
sla_policies
sla_policy_rules
business_hours
business_holidays
automation_rules
automation_executions
knowledge_articles
knowledge_article_versions
knowledge_embeddings
subscriptions
subscription_plans
plan_features
usage_records
payments
invoices
notifications
notification_preferences
customer_feedback
widget_configs
api_keys
webhook_endpoints
webhook_deliveries
outbox_events
audit_logs
```

Database standards:

- Use snake_case database identifiers.
- Use meaningful table and column names.
- Use primary keys and foreign keys.
- Use NOT NULL constraints where required.
- Use CHECK constraints for valid business states.
- Use tenant-scoped unique constraints.
- Use appropriate cascading behavior.
- Avoid accidental destructive cascading deletes.
- Use TIMESTAMPTZ for timestamps.
- Use NUMERIC or integer minor units for money.
- Never use floating-point values for financial amounts.
- Use JSONB only for appropriate flexible configurations.
- Normalize relational data.
- Avoid storing duplicate authoritative information.
- Implement migrations through Drizzle.
- Do not automatically modify production schemas at application startup.
- Use safe migration strategies.
- Include seed data for local development.

Use audit columns where relevant:

```text
created_at
updated_at
created_by
updated_by
```

Use soft deletion only where business requirements justify it.

Design indexes based on actual query patterns.

Use EXPLAIN ANALYZE to verify important queries.

Avoid excessive indexes and N+1 queries.

---

## 26. MongoDB database design

Use MongoDB for conversation-oriented and flexible document data.

Collections:

```text
conversations
messages
conversation_events
ai_execution_logs
integration_payloads
```

Each conversation and message must contain the appropriate tenant identifier.

Implement indexes for:

- Business ID.
- Conversation ID.
- Customer ID.
- Message creation time.
- Client message ID.
- Assigned agent ID where appropriate.

Use compound indexes for tenant-scoped message retrieval.

Use cursor-based pagination for message history.

Avoid storing unbounded message arrays inside conversation documents.

Store individual messages in separate documents.

Use TTL indexes only for explicitly temporary data.

Do not expire permanent customer conversation history accidentally.

Implement retention policies for large logs and integration payloads.

Keep security-critical audit records in an appropriately protected authoritative store.

---

## 27. Cross-database consistency

PostgreSQL and MongoDB do not share a normal atomic database transaction.

Use:

- Transactional outbox.
- Reliable event publishing.
- Idempotent consumers.
- Unique event identifiers.
- Retry handling.
- Failed-event recovery.
- Reconciliation jobs.
- Event versioning.
- Explicit ownership of data.

For example, ticket creation and its outbox event must be committed in the same PostgreSQL transaction.

A worker can then create or update the related MongoDB conversation.

Do not claim exactly-once delivery unless it is actually guaranteed.

Design for at-least-once delivery with idempotent processing.

Document consistency boundaries and recovery behavior.

---

## 28. Redis architecture

Use Redis for:

- Cache-aside caching.
- Rate limiting.
- Session-related temporary data.
- Agent presence.
- Typing indicators.
- Temporary counters.
- BullMQ queues.
- Socket.io Pub/Sub.
- Distributed coordination when justified.
- Idempotency-related temporary keys.
- Dashboard caching.

Use structured key naming:

```text
supportflow:{environment}:tenant:{businessId}:resource:{id}
```

Requirements:

- Explicit TTL policies.
- Tenant-scoped cache keys.
- Cache invalidation.
- Cache stampede protection where necessary.
- Connection error handling.
- Redis health monitoring.
- Graceful fallback for noncritical caching.
- Bounded memory usage.

Do not use Redis as the sole permanent storage for business-critical data.

Separate cache and durable queue workloads in production where possible.

Configure BullMQ Redis instances with an appropriate non-evicting memory policy.

Avoid expensive Redis operations such as KEYS in production request paths.

---

## 29. BullMQ background jobs

Create queues for:

```text
ticket-classification
ticket-assignment
ai-reply-generation
conversation-summarization
sla-monitoring
email-notification
document-processing
embedding-generation
webhook-delivery
report-generation
subscription-processing
outbox-processing
```

Implement:

- Configurable worker concurrency.
- Job priorities.
- Delayed jobs.
- Automatic retries.
- Exponential backoff.
- Failed-job inspection.
- Dead-letter or failed-job recovery workflow.
- Job timeouts or cancellation strategies.
- Idempotent job handlers.
- Graceful worker shutdown.
- Job metrics.
- Correlation IDs.
- Queue monitoring.
- Controlled completed-job retention.

Do not store unnecessary sensitive data in job payloads.

Prefer resource identifiers and fetch authorized data during execution.

Ensure workers revalidate tenant context.

---

## 30. REST API standards

Use versioned REST APIs:

```text
/api/v1/auth
/api/v1/businesses
/api/v1/users
/api/v1/roles
/api/v1/departments
/api/v1/customers
/api/v1/tickets
/api/v1/conversations
/api/v1/messages
/api/v1/knowledge-base
/api/v1/analytics
/api/v1/notifications
/api/v1/subscriptions
/api/v1/ai
/api/v1/webhooks
```

Follow REST conventions and appropriate HTTP methods.

Use correct HTTP status codes.

Implement consistent response contracts.

Example success response:

```json
{
  "success": true,
  "message": "Ticket created successfully",
  "data": {},
  "meta": {
    "requestId": "request-id"
  }
}
```

Example error response:

```json
{
  "success": false,
  "statusCode": 400,
  "code": "VALIDATION_ERROR",
  "message": "Request validation failed",
  "errors": [],
  "requestId": "request-id"
}
```

Requirements:

- Global exception filter.
- Global validation pipe.
- Request correlation IDs.
- Swagger documentation.
- DTO validation.
- Pagination metadata.
- Configurable filtering.
- Allowed sort fields.
- Maximum page size.
- Request body limits.
- Idempotency support for relevant endpoints.
- Consistent error codes.
- API deprecation strategy.

Use cursor-based pagination for high-volume or continuously changing datasets.

Never expose raw stack traces, SQL errors, or internal implementation details in production API responses.

---

## 31. Frontend architecture

Use feature-based frontend architecture.

```text
src/
├── app/
│   ├── providers/
│   ├── router/
│   └── store/
├── assets/
├── components/
│   ├── ui/
│   ├── forms/
│   ├── tables/
│   ├── feedback/
│   └── layouts/
├── features/
│   ├── auth/
│   ├── business/
│   ├── customers/
│   ├── tickets/
│   ├── conversations/
│   ├── agents/
│   ├── departments/
│   ├── roles/
│   ├── knowledge-base/
│   ├── automation/
│   ├── analytics/
│   ├── notifications/
│   ├── billing/
│   └── settings/
├── hooks/
├── lib/
├── services/
├── types/
├── constants/
├── utils/
├── styles/
└── main.tsx
```

Frontend requirements:

- Strict TypeScript.
- Reusable components.
- Lazy-loaded routes.
- Route-based code splitting.
- Error boundaries.
- Protected routes.
- Permission-based rendering.
- Centralized API client.
- Token refresh coordination.
- TanStack Query cache management.
- Query cancellation.
- Appropriate optimistic updates.
- Debounced search.
- Server-side pagination.
- Form validation.
- Consistent loading states.
- Skeleton loaders.
- Empty states.
- Error states.
- Retry actions.
- Toast notifications.
- Accessible confirmation dialogs.
- Responsive layouts.
- Theme support.

Avoid unnecessary useEffect calls.

Do not use React.memo, useMemo, or useCallback everywhere without a reason.

Do not store derived state unnecessarily.

Avoid oversized components.

Keep feature-specific business logic inside feature modules.

---

## 32. UI/UX design requirements

Create a professional enterprise SaaS interface inspired by Linear, Intercom, Zendesk, and modern administration dashboards.

Do not create a generic template-looking application.

Design direction:

- Clean and minimal.
- Professional typography.
- Consistent spacing.
- Clear visual hierarchy.
- Neutral backgrounds.
- Controlled accent colors.
- Light and dark modes.
- Responsive desktop, tablet, and mobile layouts.
- Accessible contrast.
- Consistent border radii.
- Subtle transitions.
- Minimal unnecessary animation.

Use Ant Design for complex enterprise components and Tailwind CSS for layout and custom styling.

Configure a consistent theme and avoid CSS conflicts between both systems.

### Main application layout

- Collapsible sidebar.
- Workspace switcher.
- Global search.
- Notification menu.
- User profile menu.
- Breadcrumb navigation.
- Contextual page actions.
- Responsive content area.

### Main pages

- Login.
- Registration.
- Forgot password.
- Business onboarding.
- Dashboard.
- Ticket listing.
- Ticket details.
- Conversation inbox.
- Customers.
- Agents.
- Departments.
- Roles and permissions.
- SLA policies.
- Automation rules.
- Knowledge base.
- AI settings.
- Analytics.
- Notifications.
- Billing.
- Integrations.
- Chat widget configuration.
- Audit logs.
- Business settings.
- Profile settings.

### Conversation inbox

Use a professional three-column layout:

- Left: Conversation list, search, filters, and inbox categories.
- Center: Conversation messages and reply composer.
- Right: Customer profile, ticket information, AI summary, tags, assignment, and activity history.

On smaller screens, convert side panels into drawers.

### Accessibility

Target WCAG 2.2 AA where practical.

Implement:

- Keyboard navigation.
- Visible focus states.
- Semantic HTML.
- Accessible form labels.
- Screen-reader-friendly controls.
- Accessible dialogs.
- Reduced-motion preferences.
- Sufficient contrast.
- Accessible status announcements.

Do not rely on color alone to communicate status.

---

## 33. File storage and upload security

Use an S3-compatible storage abstraction.

Local development: MinIO.

Cloud deployment: Cloudflare R2.

Implement:

- Presigned upload URLs.
- Presigned download URLs.
- Private file storage.
- Tenant-scoped object keys.
- File size limits.
- File extension validation.
- MIME type validation.
- File signature validation where appropriate.
- Attachment authorization.
- Safe file names.
- Upload completion verification.
- Orphaned file cleanup.
- File deletion.
- Malware scanning strategy.

Do not make private customer documents publicly accessible.

Do not trust client-provided MIME types.

Restrict active content and dangerous file formats.

Use safe content-disposition headers.

---

## 34. Application security

Follow OWASP application security guidance and threat-model the application.

Implement protection against:

- Broken access control.
- IDOR / BOLA.
- SQL injection.
- NoSQL injection.
- Cross-site scripting.
- CSRF.
- SSRF.
- Brute-force attacks.
- Credential stuffing.
- Mass assignment.
- Insecure file uploads.
- Sensitive data exposure.
- WebSocket authorization bypass.
- Webhook replay attacks.
- Prompt injection.
- Cross-tenant data leakage.

Additional requirements:

- Helmet security headers.
- Strict CORS configuration.
- HTTPS in production.
- Content Security Policy.
- Secure cookie configuration.
- Parameterized database queries.
- DTO field allowlists.
- Input validation.
- Output encoding.
- Request size limits.
- Endpoint-specific rate limits.
- Secret management.
- Dependency vulnerability scanning.
- Audit logging.
- Data minimization.
- Log redaction.
- Backup and recovery procedures.

Do not hardcode secrets.

Provide .env.example with placeholder values only.

Validate environment variables at startup.

Use least-privilege database and storage credentials.

Do not expose database ports publicly in production.

For outbound webhooks, prevent SSRF by validating destinations, redirects, DNS resolution, and access to private network addresses.

---

## 35. Logging and observability

Use Pino structured JSON logging.

Include:

- Timestamp.
- Log level.
- Request ID.
- Correlation ID.
- Business ID when appropriate.
- Module.
- Operation.
- Execution duration.
- Error code.

Never log sensitive authentication data or full customer conversations unnecessarily.

Implement:

- Global exception logging.
- API request metrics.
- Database query metrics.
- Redis metrics.
- Queue metrics.
- AI latency and usage metrics.
- WebSocket connection metrics.
- Error tracking.
- Distributed tracing where justified.

Use Prometheus and Grafana locally.

Use Grafana Cloud or another suitable free-tier monitoring provider for the deployed demo.

Provide:

```text
/health/live
/health/ready
```

Liveness must not fail simply because an optional dependency is unavailable.

Readiness should reflect whether the application can serve its required operations.

Protect metrics endpoints from unauthorized access.

---

## 36. Performance and scalability

Design for horizontal scaling without prematurely adding microservices.

Implement:

- Stateless API instances.
- Database connection pooling.
- Efficient indexes.
- Query optimization.
- Redis caching.
- Asynchronous background processing.
- Cursor pagination.
- Response compression where appropriate.
- Frontend code splitting.
- Lazy loading.
- Optimized assets.
- Request deduplication.
- Bounded worker concurrency.
- Rate limiting.
- Backpressure.
- Graceful shutdown.
- Connection cleanup.

Define measurable performance targets.

Example targets under documented test conditions:

- Non-AI API p95 latency below 300 ms for common endpoints.
- Ticket creation does not wait for AI processing.
- Real-time messages are delivered promptly after persistence.
- Large message histories use cursor-based pagination.
- No unauthorized cross-tenant data access.

Treat these as targets, not guaranteed results.

Use k6 to measure performance.

Document the test environment, dataset size, concurrency, latency percentiles, error rate, and limitations.

Do not claim performance improvements without measured evidence.

---

## 37. Testing strategy

Implement meaningful automated tests.

### Unit tests

- Authentication services.
- Permission checks.
- Ticket state transitions.
- Assignment algorithms.
- SLA calculations.
- Automation rules.
- AI output validation.
- Utility functions.

### Integration tests

- PostgreSQL repositories.
- MongoDB repositories.
- Redis integration.
- BullMQ workers.
- Transactional outbox.
- API endpoints.
- Authentication flows.
- Payment webhook processing.

### End-to-end tests

- Business registration.
- Agent invitation.
- Login.
- Ticket creation.
- Ticket assignment.
- Real-time messaging.
- Ticket resolution.
- Customer feedback.
- Knowledge-base upload.
- AI fallback.
- Workspace switching.

### Security tests

- Cross-tenant access.
- Unauthorized resource access.
- Permission bypass.
- Invalid JWTs.
- Refresh-token reuse.
- Rate limiting.
- Malicious input.
- Unauthorized WebSocket room joins.
- Prompt-injection scenarios.
- File upload restrictions.

### Concurrency tests

- Concurrent ticket creation.
- Concurrent ticket assignment.
- Duplicate webhook delivery.
- Duplicate message submission.
- Simultaneous ticket updates.
- Worker retries.

### Frontend tests

- Forms.
- Permission-based rendering.
- Ticket filters.
- Error states.
- Loading states.
- Conversation interactions.

Mock external AI and payment providers during automated tests.

Use real database integration tests where appropriate.

Do not write meaningless tests solely to increase coverage.

---

## 38. Native local development

Use native processes or existing service endpoints for:

- PostgreSQL with pgvector.
- MongoDB.
- Redis.
- NestJS API.
- NestJS worker.
- MinIO.
- Mailpit.
- Prometheus.
- Grafana.

Allow frontend development using Vite hot reload.

Requirements:

- Persistent data storage.
- Health checks.
- Service dependency management.
- Separate development and production configurations.
- Reproducible application builds.
- Unprivileged production processes.
- Graceful shutdown.
- Resource configuration.
- Secure networking.

Provide clear commands for:

- Installing dependencies.
- Starting infrastructure.
- Running migrations.
- Seeding databases.
- Starting development servers.
- Running tests.
- Building applications.
- Starting production processes.

The project should be reproducible from a clean repository checkout.

---

## 39. Free cloud deployment strategy

Target a zero-cost portfolio deployment within provider free-tier limits.

Use:

- Cloudflare Pages for React + Vite frontend.
- Render for NestJS API.
- Neon for PostgreSQL and pgvector.
- MongoDB Atlas for MongoDB.
- Upstash for Redis.
- Gemini API free tier for AI.
- Cloudflare R2 for object storage.
- Resend for emails.
- GitHub Actions for CI/CD.
- Grafana Cloud for monitoring.
- Razorpay Test Mode for billing.

Use environment variables to switch between local and cloud services.

Keep deployment provider-specific code isolated.

### Free-tier limitations

- Render may sleep when inactive.
- Background workers may not run continuously.
- SLA processing cannot be guaranteed while the backend is sleeping.
- Redis command quotas can be consumed by BullMQ polling.
- AI providers impose request and token quotas.
- File storage may require billing activation.
- Email services may require a verified domain.
- Provider quotas and policies may change.

For free deployment, allow the API and worker to run in the same process using configuration flags when necessary.

Keep the dedicated worker architecture available for local development and future production deployment.

Persist deadlines and reconcile overdue jobs after downtime.

Do not use artificial uptime traffic to bypass provider restrictions.

Do not automatically activate paid services or incur costs without explicit approval.

Verify current provider limits before deploying.

---

## 40. CI/CD pipeline

Create GitHub Actions workflows for:

- Dependency installation.
- Dependency caching.
- Formatting checks.
- ESLint.
- TypeScript type checking.
- Unit tests.
- Integration tests.
- Frontend build.
- Backend build.
- Native application smoke tests.
- Dependency vulnerability scanning.
- Secret scanning.
- Deployment.

Pull requests must pass required quality checks before merging.

Use separate development, staging, and production configurations where appropriate.

Store deployment credentials in GitHub Secrets.

Never print secrets in CI logs.

Use safe database migration steps.

Document rollback procedures.

Do not deploy automatically to production unless explicitly configured and approved.

---

## 41. Coding standards

Follow these rules throughout the codebase:

- Use TypeScript strict mode.
- Avoid any unless absolutely necessary and documented.
- Prefer explicit types for public contracts.
- Use descriptive variable and function names.
- Use consistent naming conventions.
- Keep functions focused.
- Keep controllers thin.
- Keep modules cohesive.
- Avoid duplicated logic.
- Avoid magic numbers and strings.
- Use constants and configuration.
- Use early returns where appropriate.
- Handle errors explicitly.
- Use async/await correctly.
- Avoid unhandled promise rejections.
- Avoid unnecessary synchronous operations in Node.js request paths.
- Do not expose sensitive implementation details.
- Do not introduce placeholder logic into completed features.
- Do not silently suppress errors.
- Do not disable TypeScript or lint checks to make builds pass.
- Do not use deprecated APIs without justification.
- Do not add dependencies unnecessarily.
- Write comments explaining why, not obvious implementation details.

Every important module must have tests and documentation.

---

## 42. Documentation requirements

Create and maintain:

- Root README.
- Project overview.
- Technology stack.
- Architecture diagrams.
- Database ER diagram.
- Module descriptions.
- Authentication flow.
- Multi-tenant architecture.
- API documentation.
- WebSocket event documentation.
- Queue and worker documentation.
- AI architecture documentation.
- Environment variable reference.
- Local setup guide.
- Deployment guide.
- Security documentation.
- Threat model.
- Testing guide.
- Performance testing report.
- Troubleshooting guide.
- Backup and recovery guide.
- Architecture Decision Records.

Use Mermaid diagrams where appropriate.

Document trade-offs and reasons for architectural decisions.

Include screenshots and a demo workflow once the application exists.

Do not fabricate test results, screenshots, or deployment URLs.

---

## 43. Development phases

Develop the application incrementally.

### Phase 1 — Architecture and foundation

- Requirements specification.
- Architecture decisions.
- Monorepo setup.
- NestJS setup.
- React + Vite setup.
- Shared packages.
- Native service configuration.
- PostgreSQL setup.
- MongoDB setup.
- Redis setup.
- Environment validation.
- Logging.
- Global exception handling.
- API response standards.
- Health endpoints.
- Initial CI pipeline.

### Phase 2 — Authentication and multi-tenancy

- Registration.
- Login.
- Email verification.
- Refresh tokens.
- Business onboarding.
- Workspace switching.
- Business membership.
- Roles and permissions.
- Tenant isolation.
- Authentication and authorization tests.

### Phase 3 — Core business modules

- Departments.
- Agents.
- Customers.
- Business settings.
- Ticket categories.
- Custom fields.
- Ticket management.
- Ticket activity history.

### Phase 4 — Real-time communication

- Conversations.
- Messages.
- Socket.io gateways.
- Agent inbox.
- Customer chat.
- Chat widget.
- Attachments.
- Presence.
- Read receipts.

### Phase 5 — Automation and background jobs

- BullMQ.
- Transactional outbox.
- Agent assignment.
- SLA management.
- Notifications.
- Automation rules.
- Retry and reconciliation mechanisms.

### Phase 6 — Basic AI

- AI provider abstraction.
- Gemini integration.
- Ticket classification.
- Sentiment analysis.
- Suggested replies.
- Conversation summaries.
- AI usage tracking.
- AI fallback behavior.

### Phase 7 — Knowledge base and RAG

- Knowledge articles.
- Document uploads.
- Text extraction.
- Embeddings.
- pgvector.
- Semantic retrieval.
- Chatbot.
- Source references.
- Human handoff.

### Phase 8 — Analytics and billing

- Dashboard.
- Reports.
- Agent analytics.
- SLA analytics.
- Customer satisfaction.
- Subscription plans.
- Usage limits.
- Razorpay Test Mode.

### Phase 9 — Production hardening

- Security review.
- Accessibility review.
- Integration tests.
- End-to-end tests.
- Concurrency tests.
- Load tests.
- Database optimization.
- Observability.
- Backup and recovery.

### Phase 10 — Deployment and portfolio

- Free-tier deployment.
- CI/CD.
- Documentation.
- Architecture diagrams.
- Demo data.
- Demo accounts with restricted permissions.
- Screenshots.
- Performance report.
- Resume project description.

---

## 44. Definition of done

A feature is complete only when:

- Functional requirements are implemented.
- Input validation exists.
- Authorization is enforced.
- Tenant isolation is enforced.
- Error handling exists.
- Loading, empty, and error states exist where relevant.
- Database migrations are included.
- Relevant indexes are considered.
- Automated tests pass.
- TypeScript compilation passes.
- ESLint passes.
- Security implications are reviewed.
- Documentation is updated.
- No secrets are committed.
- No fake or placeholder functionality is presented as complete.

Do not mark a phase complete without verifying its acceptance criteria.

---

## 45. AI coding assistant execution rules

Follow these rules while developing this project:

1. Do not generate the entire application in one response.
2. Begin by analyzing the requirements and identifying architectural decisions.
3. Create a detailed implementation plan.
4. Define dependencies between modules.
5. Create the database ER diagram and schema plan before implementing complex business modules.
6. Implement one phase at a time.
7. Inspect existing files before making changes.
8. Preserve existing working functionality.
9. Do not overwrite unrelated files.
10. Do not introduce breaking changes without explanation.
11. Do not delete existing data or run destructive migrations without approval.
12. Do not install unnecessary packages.
13. Use the actual project configuration instead of making assumptions.
14. Verify package compatibility.
15. Run type checking, linting, builds, and relevant tests after implementation.
16. Fix underlying causes instead of hiding errors.
17. Explain important architectural decisions.
18. Record incomplete functionality explicitly.
19. Report actual test results.
20. Never claim to have run commands that were not executed.
21. Ask for clarification only when a decision materially affects the architecture, security, cost, or business requirements.
22. Use sensible documented defaults for minor implementation decisions.
23. Do not require paid infrastructure.
24. Do not deploy, purchase services, expose secrets, or perform destructive actions without approval.
25. Maintain project documentation and development progress throughout implementation.

At the end of each phase, provide:

- Implementation summary.
- Files created.
- Files modified.
- Architectural decisions.
- Database changes.
- Commands executed.
- Test results.
- Known limitations.
- Security considerations.
- Remaining tasks.
- Next recommended phase.

Maintain these project files:

```text
docs/PROJECT_REQUIREMENTS.md
docs/ARCHITECTURE.md
docs/DATABASE_DESIGN.md
docs/SECURITY.md
docs/API_STANDARDS.md
docs/DEVELOPMENT_PLAN.md
docs/PROGRESS.md
docs/DEPLOYMENT.md
docs/adr/
```

These documents must remain consistent with the actual implementation.

---

## 46. Initial task

Start with Phase 1 only.

Before generating application code, provide:

1. Complete project requirements summary.
2. Recommended architecture.
3. Architecture diagram.
4. Technology responsibility matrix.
5. PostgreSQL and MongoDB data ownership strategy.
6. Multi-tenant isolation strategy.
7. Authentication and authorization design.
8. Initial database ER diagram.
9. Monorepo structure.
10. Backend module dependency diagram.
11. Frontend route structure.
12. API standards.
13. Security strategy.
14. Free deployment architecture.
15. Development roadmap.
16. Architecture Decision Records.
17. Phase 1 acceptance criteria.

After the architecture is reviewed, implement the Phase 1 foundation.

Do not proceed to later phases until the current phase is stable and its acceptance criteria are satisfied.

The final objective is a professional, maintainable, secure, scalable, AI-powered SaaS platform that demonstrates senior-level full-stack engineering and can be deployed as a working portfolio project within free-tier infrastructure limitations.
