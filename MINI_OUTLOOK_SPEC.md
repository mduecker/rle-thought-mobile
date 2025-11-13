# Mini Outlook Tool Specification

## Overview

Build a backend-only mini-outlook tool for Handshake AI's RL environment that mirrors the **Microsoft Graph Mail API v1.0** contract with highest possible fidelity.

**Critical Requirement**: Tool traces must be indistinguishable from the real API so agents transfer skills to production systems. When reading agent interaction traces, there should be no indicators the model is interacting with a mock.

**Reference Documentation:**
- [Microsoft Graph Mail API Overview](https://learn.microsoft.com/en-us/graph/api/resources/mail-api-overview?view=graph-rest-1.0)
- [Message Resource](https://learn.microsoft.com/en-us/graph/api/resources/message?view=graph-rest-1.0)
- [Graph Error Model](https://learn.microsoft.com/en-us/graph/errors)

## Goals & Scope

**In Scope:**
- Support real-world workflows: reading, triaging, and responding to email
- Operations: list/search messages, fetch message, mark read/unread, create draft, send mail, reply, reply-all, forward, delete

**Out of Scope:**
- Attachments, folder CRUD, moving messages between folders
- Calendar, contacts, tasks, meeting requests
- Rules, categories (beyond empty arrays), read/delivery receipts
- Advanced search, batching, delta queries
- Auth flows, throttling simulation, encryption/S/MIME

## Tool Surface

Implement the following tools matching Graph API endpoints exactly:

| Tool | Graph Endpoint | Required Behavior |
| --- | --- | --- |
| `listMessages` | `GET /me/messages`<br/>`GET /me/mailFolders/{id}/messages` | Default `top=10`, sorted `receivedDateTime desc`. Support `folderId`, `filter` (`isRead eq false`, `from/emailAddress/address eq 'email@example.com'`), `select`, `orderBy`, `top≤1000`, `skip`. Return `{ value: Message[], '@odata.nextLink'? }` for pagination. Status 200. |
| `getMessage` | `GET /me/messages/{id}` | Fetch message by ID, honor `select` parameter. Missing ID → 404 with `ErrorItemNotFound` error, `innerError.code=itemNotFound`. Status 200 on success. |
| `createDraftMessage` | `POST /me/messages` | Validate at least one recipient in `toRecipients` required (cc/bcc optional). Create draft in Drafts folder (`isDraft=true`, `sentDateTime=null`), generate realistic IDs/timestamps/conversationId. Status 201. |
| `sendMail` | `POST /me/sendMail` | Accept `message` payload with `toRecipients`, `ccRecipients`, `bccRecipients` (cc/bcc optional), `saveToSentItems` (default true). Respond 202 with `{status:"accepted"}`. When saving, persist to Sent Items (`isDraft=false`, `receivedDateTime=null`, `sentDateTime=now`). |
| `replyToMessage`<br/>`replyAllToMessage` | `POST /me/messages/{id}/reply`<br/>`POST /me/messages/{id}/replyAll` | Enforce mutual exclusivity: `comment` vs `message.body` (400 `BadRequest` if both). Reply inherits `conversationId`, prefix subject with `RE:` (avoid duplicates), target `replyTo` or `from`. Reply-all unions original `to`+`cc` minus current user. Status 202. |
| `forwardMessage` | `POST /me/messages/{id}/forward` | Require `toRecipients`. Create new `conversationId`, prefix subject `FW:` (deduplicate), include original body. Status 202. |
| `updateMessage` | `PATCH /me/messages/{id}` | Allow updating `isRead`, `importance`, `categories` (must stay empty array). Update `lastModifiedDateTime`. Sent messages only allow `isRead` changes. Status 200 with updated `Message`. |
| `deleteMessage` | `DELETE /me/messages/{id}` | Soft delete: move message to `deleteditems` folder, update `parentFolderId`. Return 204 No Content (no response body). Missing ID → 404 `ErrorItemNotFound`. |

## Data Model Requirements

- Implement Graph `Message`, `Recipient`, `EmailAddress`, `ItemBody` types exactly (camelCase property names, nullable fields as documented)
- Include `toRecipients`, `ccRecipients`, `bccRecipients` arrays in Message type (cc/bcc can be empty arrays)
- Set `hasAttachments=false` for all messages (attachments out of scope)
- `bodyPreview`: first ~255 characters of body content (strip HTML tags if needed)
- Maintain `parentFolderId` referencing well-known folders: `inbox`, `drafts`, `sentitems`, `deleteditems`
- Provide realistic `internetMessageId`, `webLink`, `importance`, `categories` (empty array)
- **Threading**: Replies reuse `conversationId`, forwards generate new ones
- **IDs**: Use Graph-like base64-style strings (e.g., `AAMkAG...` for messages, `AAQkAD...` for conversations)

## Error Fidelity

Use Graph `GraphError` format with `error.code`, `error.message`, `error.innerError` structure.

**Common Error Codes:**
- `BadRequest`, `ErrorInvalidRequest` - validation failures
- `ErrorItemNotFound`, `ResourceNotFound` - missing resources
- `Unauthorized`, `ErrorAccessDenied` - access errors (not simulated but structure available)
- `TooManyRequests`, `InternalServerError`, `ServiceUnavailable` - not simulated

**Validation Examples:**
- Missing recipients → 400 `ErrorInvalidRequest` with `innerError.code=invalidRecipients`
- Both `comment` and `message.body` → 400 `BadRequest`, message: "Either body or comment can be provided, but not both."
- Unknown message ID → 404 `ErrorItemNotFound`, message: "The specified object was not found in the store.", `innerError.code=itemNotFound`

## State & Configuration

- `createOutlookMockTool` accepts `OutlookMockConfig` with seeded folders/messages, user identity, deterministic ID/timestamp providers
- State maintains: `messages: Map<string, Message>`, `folders: Map<string, MailFolder>`, conversation tracking
- Framework layer entirely configurable per `TOOLS_IMPL_CHECKLIST.md`; multiple RL environments reuse it
- **Assume**: Single authenticated mailbox, no auth/rate-limit simulation

## Testing & Validation

**Unit Testing Checklist:**
1. Default list pagination (10 items, sorted `receivedDateTime desc`)
2. Filters: `isRead eq false`, `from/emailAddress/address eq 'email@example.com'`
3. `$select` projection returns only specified fields
4. Pagination via `@odata.nextLink`
5. Get message success (200) and not found (404 with correct error structure)
6. Draft creation: `isDraft=true`, `sentDateTime=null`, placed in Drafts folder, status 201
7. Send mail: saves to Sent Items when `saveToSentItems=true`, supports cc/bcc, status 202
8. Reply vs Reply-all: recipient logic (reply to `from`/`replyTo`, reply-all includes all minus sender)
9. Forward: new `conversationId`, `FW:` subject prefix
10. Update message: `isRead` toggling, `lastModifiedDateTime` updated
11. Delete message: moves to Deleted Items folder (`parentFolderId` updated), returns 204 No Content, 404 for non-existent
12. Validation errors:
    - Both `comment` and `message.body` → 400 BadRequest
    - Missing recipients in `toRecipients` → 400 ErrorInvalidRequest
    - Forward without `toRecipients` → 400

**Integration Dataset** (`src/environments/mini-outlook/`):
- At least 3 tasks covering: email triage, draft response, send/forward workflows
- LLM verifiers ensuring folder placement, conversation continuity, status codes, payload fidelity
- Seed data: finance/banking threads, 10-20 messages with realistic threading

**CI Expectations:**
- `npm run typecheck` passes
- Unit tests pass
- README in `src/framework/environment/tools/outlook-mock/` describing API contract

## Deliverables

1. **Framework Tool Package** (`src/framework/environment/tools/outlook-mock/`)
   - Types, Zod schemas, tool implementations following `TOOLS_IMPL_CHECKLIST.md`
   - README describing API contract

2. **Environment + Dataset** (`src/environments/mini-outlook/`)
   - Seed data: finance/banking email threads, 10-20 messages
   - At least 3 tasks with LLM verifiers
   - Environment README

3. **Pull Request**
   - Summary of tools, link to this spec, testing evidence
   - Reference Microsoft Graph docs, note any deviations

## Implementation Workflow

1. Review `TOOLS_IMPL_CHECKLIST.md` for framework conventions
2. Implement types/config/state in `src/framework/environment/tools/outlook-mock/`
3. Build each tool adhering to Graph API contract and error fidelity
4. Seed environment, author dataset tasks, write tests
5. Run `npm run typecheck`, verify tests pass, prepare PR

---

**Estimated Effort**: 25-35 hours for experienced TypeScript developer

**Version**: 1.0.0 | **Date**: 2025-01-13
