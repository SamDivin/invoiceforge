# InvoiceForge: invariants and trust boundaries

## Flow

Local Next.js export → real NestJS route/controller → session/role and strict Zod validation → bound SQL parameters → transactional domain change → audit evidence. Runtime/auth helpers live in src/server/runtime.ts; domain service in service.ts; database invariants in db/schema.sql. No browser-side total, table identity or actor assertion is trusted for authoritative writes.

- Client/milestone-linked drafts, revision-checked line edits, issue/freeze, payment receipts and formal linked Credit Notes.
- Exact integer RWF arithmetic in BigInt; per-line half-even tax rounding. Credit taxes use cumulative proportional apportionment so split credits reconcile exactly to the original rounded tax.
- An immutable canonical SHA-256 issue snapshot includes client identity, pricing, tax, dates, numbering and totals. Header and all line INSERT/UPDATE/DELETE operations are blocked after issue by SQL triggers. Payment receipts are append-only.
- Actor-scoped, payload-bound command keys deduplicate draft creation, issue, receipt and credit operations. Invoice row locks serialize payments/credits and prevent overcollection or excess credit quantity.
- A transactional `(kind, year)` counter allocates INV/CN numbers within the issue transaction. Ordinary PostgreSQL sequences are deliberately not used: `nextval()` is not rolled back and therefore cannot promise gaplessness. Rolled-back allocations consume no number; concurrent issues serialize safely. Prefixes expand beyond five digits without truncation.
- A printable document view supports browser print/save-PDF; an actual print PDF is retained in the workbench evidence. No email delivery, electronic tax authority integration or payment gateway is implemented.

## Boundaries

Tax rates and invoice layouts are illustrative, not Rwanda statutory guidance or invoice certification. Credit notes in this build are capped by remaining unpaid balance and original line quantities; paid-invoice refunds/overpayment liabilities, foreign currency, tax filing, client provisioning and payment reversal workflows are not implemented. Document numbers are gapless within the app's committed issue path, per kind/year; database owners can bypass controls. A serialized counter trades throughput for continuity. No distributed retry queue or high-volume issuance/load result is claimed.

## Shared operational limits
