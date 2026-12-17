# Trust boundaries

Phase 5 permits owners and admins to configure validated rules without executable code. Worker jobs carry identifiers. Every operation opens a transaction-local tenant scope and checks active business status. Notifications are member-scoped and email is opt-in. Keep Redis private and use a dedicated non-evicting instance for production BullMQ. See [automation](AUTOMATION.md).

## Foundation

Validate server configuration before binding. Keep credentials in ignored environment files, bind local services to loopback and restrict access to remote databases. Expose only probe states and generated request IDs. Apply body limits, DTO allowlists, explicit CORS origin, Helmet, throttling and sanitized failures. Log selected metadata only. Disable interactive API docs in production. Health probes convey availability, so restrict access at ingress before public deployment. Local development credentials are unsuitable for production.

## Authentication and isolation design for Phase 2

1. Hash with Argon2id. Verify email with expiring single-use token hashes. Rate-limit login, reset and registration with uniform public responses.
2. Issue a short-lived Passport JWT checked for issuer, audience, expiry and session. Keep access tokens in memory. Store a rotating refresh secret in an HttpOnly, Secure, SameSite cookie. Check origin and CSRF tokens for cookie writes. Serialize browser refreshes. Lock the hashed session row, rotate once and revoke the family on reuse. Support device listing, individual and global logout. Revoke after credential changes.
3. Resolve a selected UUID only after verifying identity, active membership and business status. A Nest guard checks permission decorators against membership roles. Deny by default. Check object ownership and agent scope in the service. Separate platform routes and audit elevated actions.
4. Require server-derived business_id in repositories. Set transaction-local PostgreSQL context on the same pooled connection with parameterized set_config. Apply USING and WITH CHECK policies, FORCE RLS and a runtime role without ownership or bypass. Test missing context, pooled reuse, forged IDs and cross-business updates.
5. Scope every Mongo filter, Redis key, queue job, vector lookup, file path, report and socket join. Reauthorize jobs, room events and downloads. Validate widget origin, short-lived capabilities and participant identity.

## Phase 3 support access

All active workspace members can read and edit the shared customer and ticket queue, including internal notes. Departments filter assignment eligibility. They do not restrict visibility. Managers, admins and owners can configure rosters and categories. Only admins and owners can change preferences or field definitions. Customer email is unique within one business. Every support table forces row security. Composite keys prevent cross-tenant references. Audit and outbox entries exclude contact details and free text. Tenant databases and backups still contain personal data and require protection.

## Subsequent threats

See [chat security and local limits](CHAT.md) for the Phase 4 visitor identity, private attachment rules and WebSocket authorization. The allowed host list is an embedding control. Never trust an unverified visitor email for customer identity. Protect the chat origin and the local resume secret. Use staff-only access for internal notes. A team read receipt does not identify an individual employee.

- Prevent stored script injection with output encoding, restrictive CSP and sanitized rich text. Verify private uploads by size, type, signature and scan before release. Use short-lived signed URLs.
- Validate webhook signatures over raw bodies, timestamps and event uniqueness. Restrict outbound destinations, private address resolution and redirects. Keep secrets out of logs and clients.
- Treat prompts and retrieved text as hostile. Minimize personal data, constrain output schemas, budgets and tools, and require human approval for agent replies. Use synthetic data in demos.
- Test authorization failures, replay, rate limits, recovery, malformed payloads and tenant separation before exposing business features. Review dependency and secret scans, transport security and backups before release.
