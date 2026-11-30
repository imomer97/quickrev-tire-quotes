---
name: meta-webhook-realtime
description: Real-time communication architecture using Server-Sent Events (SSE) with globalThis singletons, Meta Cloud API webhook verification, and idempotent message ingestion.
---

# Meta Webhook & Real-Time Skill

This skill governs the webhook ingestion pipeline, Meta Cloud API normalization, and Server-Sent Events (SSE) synchronization.

## 1. Global Singletons on globalThis
- Next.js development mode (HMR) re-evaluates modules on hot reload. Attach the Prisma client (`prisma`) and the in-memory message bus (`realtimeBus`) directly to `globalThis` to prevent isolating event listeners from webhook emitters and to avoid SQLite file locking.

## 2. Server-Sent Events (SSE) Standards
- Route config: Export `dynamic = 'force-dynamic'` on the event stream endpoint.
- Headers: Set `'Content-Type': 'text/event-stream; charset=utf-8'`, `'Cache-Control': 'no-cache, no-transform'`, `'Connection': 'keep-alive'`, and `'X-Accel-Buffering': 'no'`.
- Emit a periodic `: ping\n\n` heartbeat comment every 15 seconds to prevent browser and reverse proxy idle timeouts.

## 3. Webhook Ingestion & Meta Verification
- Handle Meta `GET` verification requests (`hub.mode === 'subscribe'` returning `hub.challenge`).
- Handle Meta signature headers (`X-Hub-Signature-256`) when secrets are configured.
- Normalization: Transform disparate WhatsApp, Instagram, Messenger, and SMS payloads into the unified `Message` schema (`channel`, `senderId`, `direction`, `content`, `metadata`).
- **Idempotency Guard:** Ignore duplicate messages received for the same conversation with identical content within 5 seconds to prevent double-processing or duplicated UI bubbles.
