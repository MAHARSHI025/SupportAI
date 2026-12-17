# HTTP contract

Phase 5 routes are relative to /api/v1/workspaces/:id. Owners and admins read and replace versioned rules via GET and PUT /automation and retry exhausted work via POST /automation/retry. Members use POST /notifications/sync for presence and feed, PUT /notifications/preferences and POST /notifications/read with an optional notice UUID. GET /tickets/:ticket/sla returns the latest cycle or null. POST /tickets/:ticket/responded records an external first response. See [automation](AUTOMATION.md).

The [chat protocol](CHAT.md) documents the HTTP widget configuration and visitor session endpoints, acknowledged Socket.IO requests and exclusive sequence pagination.

The [Phase 3 API](SUPPORT.md) uses versioned PUT for complete customer, ticket and settings edits. Lists currently return 20 rows per page and a more flag. Cursor pagination is planned.

GET /health/live returns 200 when the process responds. GET /health/ready returns 200 only when PostgreSQL with vector, MongoDB and Redis pass a bounded check. Otherwise it returns 503 with sanitized checks. Optional AI and email never gate liveness. Development Swagger UI is at /docs.

Success carries success=true, message, data and meta.requestId. Failure carries success=false, statusCode, code, message, errors and requestId. Readiness failure also includes checks. Match the generated X-Request-Id header. No raw exceptions, query strings or credentials.

Business resources start at /api/v1. Use plural nouns, GET for reads, POST for creation (201), PATCH for partial edits and DELETE for removal. Use 400 for invalid input, 401 for absent identity, 403 for insufficient permission, 404 for inaccessible objects, 409 for stale versions, 429 for throttling and 503 for outages. Validate DTO fields and reject unknown properties. Bound JSON to 100 KiB.

Future lists use allowlisted filters and sort keys, default 25 and maximum 100 items, stable opaque cursors and meta.nextCursor. Bind idempotency keys to business, actor, operation and payload digest before retrying mutations. Add compatible fields within a version. Publish a migration guide and sunset window before breaking changes.
