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

Node 20.19+ / Node 22 recommended. Python 3 is needed for InvoiceForge's independent money oracle.

```sh
npm ci
npm run build
npm start
# http://localhost:4022/apps/invoiceforge/
```

Without DATABASE_URL this uses an in-memory PGlite PostgreSQL demo. DATABASE_PATH may point to a writable persistent portable data directory. The aggregate Workbench keeps only two heavy demos alive; LRU eviction resets in-memory data. That policy is not durable hosting.

Browser APIs use same-origin relative URLs; the service binds `0.0.0.0`, port `4022` or PORT. CSS, SVG and Next assets are local. Inline Next bootstrap scripts use CSP hashes derived from web-export; restart after rebuilding the export. No CDN scripts, fonts or image dependencies.

## Authentication

