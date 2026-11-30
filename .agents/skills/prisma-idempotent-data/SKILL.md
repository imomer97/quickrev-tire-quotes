---
name: prisma-idempotent-data
description: Enforce idempotent Prisma data operations, upsert patterns in seed scripts, deduplication by channel/phone, and serialized JSON storage for SQLite/PostgreSQL portability.
---

# Prisma Idempotent Data Skill

This skill enforces strict rules for database seeding, migrations, and model interactions across Prisma ORM in the BusinessChat platform.

## 1. Zero Duplicate Seed Rule (Upsert Everywhere)
- In `prisma/seed.ts`, **never** use raw `prisma.<model>.create()` for root or reference data (Workspaces, Users, KnowledgeBaseItems, Contacts, Campaigns).
- Always use `prisma.<model>.upsert()` keyed on unique constraints or fixed deterministic IDs (e.g. `kb_pricing_tier`, `user_alice`, `contact_marcus_wa`).
- Re-running `npx tsx prisma/seed.ts` multiple times must produce exactly the same row counts without duplicating any records.

## 2. Inbound Contact & Conversation Deduplication
- Model `Contact` must enforce uniqueness per workspace: `@@unique([workspaceId, channelId])`.
- Inbound webhook processing must look up contacts by `(workspaceId, channelId)` or matching `phone` before creating a new `Contact`.
- Inbound messages must look for an existing `OPEN` or `SNOOZED` conversation for the contact and append the message rather than spawning duplicate conversation threads.

## 3. SQLite to PostgreSQL Portability
- Store all arrays, JSON tags, and structured metadata as serialized `String` columns (e.g. `tags String @default("[]")`).
- Parse and serialize safely using `JSON.parse()` / `JSON.stringify()`.
- Avoid database-specific JSON types or enums in SQLite development so that migrating to PostgreSQL requires only updating `provider = "postgresql"` in `schema.prisma`.
