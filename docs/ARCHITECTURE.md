# InvoiceForge: invariants and trust boundaries

## Flow

Local Next.js export → real NestJS route/controller → session/role and strict Zod validation → bound SQL parameters → transactional domain change → audit evidence. Runtime/auth helpers live in src/server/runtime.ts; domain service in service.ts; database invariants in db/schema.sql. No browser-side total, table identity or actor assertion is trusted for authoritative writes.

