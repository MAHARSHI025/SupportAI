# Phase 4 live support

## Delivery plan

1. Register the shared contracts, gateway and Redis adapter. Keep the database checks independent of chat startup.
2. Configure one origin-restricted public widget per business in PostgreSQL. Verify staff sessions and workspace permissions on connection and sensitive requests. Scope visitors to one conversation.
3. Add separate MongoDB conversations and messages with tenant-prefixed indexes. Persist before acknowledging, deduplicate client message IDs and replay missed messages after reconnect.
4. Connect the inbox, customer view, attachment flow and launcher. Test with real clients in isolated data, then check builds, migration repeatability and service health.

```mermaid
erDiagram
 businesses ||--o| chat_widgets : configures
 businesses ||--o{ conversations : receives
 business_members o|--o{ conversations : handles
 departments o|--o{ conversations : routes
 tickets o|--o{ conversations : links
 conversations ||--o{ messages : contains
 messages ||--o| attachment : embeds
```

PostgreSQL owns the widget configuration, identity, routing catalog and tickets. MongoDB owns each conversation and its messages. Cross-store references are checked by the API. Redis is transient.

## Try a conversation

1. Start the local services and development servers as described in the [README](../README.md). Use http://localhost:5173 so the browser sends the configured WEB_ORIGIN.
2. As an owner or admin, open Settings → Widget. Enable chat, choose branding and position, and allow the exact host origins. Save. The local demo needs http://localhost:5173 in this list. Other sites require HTTPS except localhost and IPv4 loopback.
3. Open the demo in a separate tab. Return the first tab to Inbox. Open the launcher, enter optional contact details and send a message. The thread enters the queue on first send. The customer can leave a message while the inbox is offline. Contact details are self-reported. Verify them before sharing sensitive information.
4. Reply in the inbox. Use Manage to assign, transfer, tag, link a ticket, close or reopen. Read receipts represent the team collectively. Internal notes and their files stay with staff. Customers can rate closed conversations. Reopening clears the previous rating.
5. For another website, copy the generated script. The host must permit the script and iframe in its content security policy. The public key selects a widget. It never grants staff access. For separate sites, serve the widget over HTTPS and proxy /socket.io with WebSocket upgrades. Use a dedicated origin for untrusted host sites.

## Protocol

The authenticated GET and PUT endpoints at /api/v1/workspaces/:id/widget require settings:manage. A new widget starts disabled. PUT omits the generated key and includes the last version. A POST to /api/v1/widgets/:key/session accepts the embedding origin and a 256-bit resume secret. The iframe learns the actual origin from the parent message event. Its only wildcard message is a readiness signal. Resize messages target one exact origin. The parent validates both the iframe window and origin. The standalone chat uses its own origin.

The visitor JWT lasts ten minutes and is scoped to the public key, embedding origin, business and one conversation. The random resume secret is kept in browser storage per key and origin, with memory fallback if storage is blocked. Treat it as sensitive. Anyone using the same browser profile can continue that chat. For a shared device, use a private session and close it afterwards. Clearing storage loses access to that history. Origins limit browser embedding and are not customer identity verification.

The Nest Socket.IO gateway accepts WebSocket transport only. Each connection carries either a staff access token and business ID or a visitor token. The server derives all room names. Each acknowledged chat request rechecks its credentials and membership or enabled widget scope. Commands are list, history, send, download, typing, read, manage and rate. Notifications carry conversation identifiers. Clients re-fetch authorized data after changes and reconnects. A periodic refresh covers lost invalidations. Redis connects lazily for adapter traffic and per-minute event limits.

History pages use an exclusive sequence cursor and return at most 40 messages. The queue shows 30 threads per page. MongoDB indexes enforce unique tenant, conversation and sequence as well as unique sender and client ID within a conversation. A transaction-scoped advisory lock serializes sends and management across instances. The message is acknowledged after its MongoDB write. An interrupted allocation can leave sequence gaps. The conversation summary and unread count derive from stored messages. Management checks version and validates ticket and roster membership in PostgreSQL.

## Local limits

Files are capped at 1 MiB. PNG, JPEG and plain text attachments use server-side filename and content checks. Bytes are embedded in the private MongoDB message and omitted from history and queue responses. A separate authorized socket command retrieves a file as a download. This local implementation avoids public URLs and orphaned uploads. Signature checks alone cannot detect malware. Private S3 storage, scanning, retention and deletion controls remain production work.

This phase provides human support. [Phase 5](AUTOMATION.md) adds routing for tickets, notifications and first-response tracking for linked conversations. The queue searches names, contact emails and tags. A visitor has one thread per browser and origin. Staff reopen closed threads. Presence indicates an open inbox connection, independent of business hours. Sent means durable server acknowledgement. Read means the receiving side opened the chat. The demo uses the same frontend host and requires no external service.
