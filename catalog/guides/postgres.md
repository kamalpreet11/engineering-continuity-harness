---
title: Postgres
last_verified: 2026-11-28
status: draft
---

# Postgres

- **Local:** the current major Postgres image in `engineering/infra/local/compose.yaml`, with a named volume and a healthcheck. Pin the major version; upgrade on purpose with an ADR.
- **Migrations** are versioned files in the repo, applied by one tool (for example Drizzle Kit, node-pg-migrate or Kysely's migrator). Forward-only in production; never edit a migration after it has run anywhere shared.
- **Safe changes:** add columns as nullable or with a default, backfill in batches, then add constraints. Create indexes `CONCURRENTLY` on big tables. Split a rename into add, dual-write, backfill, switch, drop.
- **Queries:** parameterised always. Use a query builder or plain SQL; avoid ORMs that hide queries you can't read.
- **Keys and types:** `bigint` identity or UUID (v7 for time ordering) primary keys; `timestamptz` for every timestamp; `text` over `varchar(n)`; foreign keys with explicit `ON DELETE`.
- **Connections:** one pool per process, sized for the server; a statement timeout on the app role.
- **Least privilege:** the app's role owns no schemas it doesn't need and can't create roles. Migrations run as a separate role.
- **Backups:** automated daily dumps (or WAL archiving) from staging and production, and a restore tested at least once a quarter.
- **Tests** run against real Postgres, never SQLite or an in-memory imitation.
