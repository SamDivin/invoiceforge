# InvoiceForge

> **Current repository status:** Public personal repository [SamDivin/invoiceforge](https://github.com/SamDivin/invoiceforge). [Publication and timeline provenance](docs/PUBLICATION.md). Earlier pending-publication notes below are retained local-handover snapshots, superseded by this record.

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

The selector lists seeded demo accounts. Default password: `demo-progress2023`, or DEMO_PASSWORD before the first seed. Password changes do not rotate existing database hashes automatically. Scrypt password hashes, opaque one-hour HttpOnly/SameSite sessions, Origin checks, required non-bearer mutation headers and role checks protect the showcase. Production mode requires explicit DEMO_AUTH_ENABLED=true, which opts into demo identity—not production readiness. No external SSO, account registration or secret vault is wired.

## Verification

```sh
npm run typecheck
npm test
ADMIN_DATABASE_URL=postgresql://admin:password@localhost:5432/postgres npm run test:postgres
npm audit --audit-level=moderate
```

**7 integration cases pass on each of PGlite and PostgreSQL 17.12.** The real-PostgreSQL runner uses random isolated databases and removes them in finally. PostgreSQL test provisioning needs CREATE DATABASE; ShiftGrid needs btree_gist installation privilege during schema bootstrap. Never run destructive tests against production.

InvoiceForge also compares 600 deterministic vectors against an independent Python Fraction oracle, including per-line rounding and cumulative credit-tax allocation.

[Architecture](docs/ARCHITECTURE.md) · [Executed evidence](docs/TEST_EVIDENCE.md) · [Dependency advisory snapshot](docs/DEPENDENCY_AUDIT.json) · [History provenance](docs/HISTORY_PROVENANCE.md)

## Deployment and boundaries

Tax rates and invoice layouts are illustrative, not Rwanda statutory guidance or invoice certification. Credit notes in this build are capped by remaining unpaid balance and original line quantities; paid-invoice refunds/overpayment liabilities, foreign currency, tax filing, client provisioning and payment reversal workflows are not implemented. Document numbers are gapless within the app's committed issue path, per kind/year; database owners can bypass controls. A serialized counter trades throughput for continuity. No distributed retry queue or high-volume issuance/load result is claimed.

Docker/Compose manifests are provided but were **not executed** in this sandbox. Rebuild the checked-in frontend export before packaging frontend changes. Provision production identity, reviewed schema migrations, a least-privilege runtime role, TLS, secret management, backup/restore drills, monitoring and independent load/security testing before using real data. The provided schema initialization is a demonstration bootstrap, not a production migration history.

**Publication:** Pending renewed authentication. Planned personal owner `SamDivin`, visibility **Public**. No organization, Q4 remote, historical commit graph, PR or Issue has been created by this batch.

### PostgreSQL / Compose

```sh
DATABASE_URL=postgresql://app:password@localhost:5432/invoiceforge npm start
DB_PASSWORD=<hex-secret> DEMO_PASSWORD=<demo-secret> docker compose up --build
```

Use URL-encoded connection credentials when necessary. The sample Compose uses a database-owner demo login; replace it with separated migrations and least-privilege grants for real deployments.
