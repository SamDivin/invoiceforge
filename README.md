# InvoiceForge

**Month 22 / 48 · Q4 2023 retrospective curriculum · verified local implementation**

Real **Next.js 16.4.6 App Router** static frontend, **NestJS 11** controllers and **PostgreSQL 17** integration. The historical month labels the curriculum, not the date of implementation. No Q4 remote publication is claimed yet.

## Implemented

- Client/milestone-linked drafts, revision-checked line edits, issue/freeze, payment receipts and formal linked Credit Notes.
- Exact integer RWF arithmetic in BigInt; per-line half-even tax rounding. Credit taxes use cumulative proportional apportionment so split credits reconcile exactly to the original rounded tax.
- An immutable canonical SHA-256 issue snapshot includes client identity, pricing, tax, dates, numbering and totals. Header and all line INSERT/UPDATE/DELETE operations are blocked after issue by SQL triggers. Payment receipts are append-only.
- Actor-scoped, payload-bound command keys deduplicate draft creation, issue, receipt and credit operations. Invoice row locks serialize payments/credits and prevent overcollection or excess credit quantity.
- A transactional `(kind, year)` counter allocates INV/CN numbers within the issue transaction. Ordinary PostgreSQL sequences are deliberately not used: `nextval()` is not rolled back and therefore cannot promise gaplessness. Rolled-back allocations consume no number; concurrent issues serialize safely. Prefixes expand beyond five digits without truncation.
- A printable document view supports browser print/save-PDF; an actual print PDF is retained in the workbench evidence. No email delivery, electronic tax authority integration or payment gateway is implemented.

## Run
