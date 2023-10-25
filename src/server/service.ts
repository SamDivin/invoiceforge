import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { openDatabase, type Database, type Tx } from "./database.js";
import {
  runtime,
  audit,
  uid,
  fail,
  hash,
  type Route,
  type Principal,
} from "./runtime.js";
import {
  totalLines,
  canonical,
  roundEven,
  type Line,
} from "../shared/money.js";
const ROOT = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "../..",
  ),
  Day = z.string().date(),
  Key = z.string().uuid(),
  LineInput = z
    .object({
      milestoneId: z.string().max(80),
      description: z.string().trim().min(3).max(180),
      quantity: z.number().int().min(1).max(1000),
      unitRwf: z.number().int().min(1).max(1000000000),
      taxBps: z.number().int().min(0).max(3000),
    })
    .strict();
export async function createService(
  injected?: Database,
  clock: () => number = Date.now,
) {
  const db = injected ?? (await openDatabase());
  await db.exec(fs.readFileSync(path.join(ROOT, "db/schema.sql"), "utf8"));
  for (const c of [
    ["kivu", "Kivu Studio", "Kimihurura · Kigali, Rwanda"],
    ["green", "Green Horizon", "Nyarutarama · Kigali, Rwanda"],
  ])
    await db.query(
      "INSERT INTO clients VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
      c,
    );
  for (const m of [
    ["discovery", "kivu", "01 / Discovery & strategy"],
    ["delivery", "kivu", "02 / Design handover"],
    ["green-build", "green", "01 / Platform build"],
  ])
    await db.query(
      "INSERT INTO milestones VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
      m,
    );
  await db.transaction(async (tx) => {
    const created = await tx.query(
      "INSERT INTO documents(id,kind,client_id,due_on) VALUES('draft-kivu-studio','INVOICE','kivu',$1) ON CONFLICT DO NOTHING RETURNING id",
      [new Date(clock() + 14 * 86400000).toISOString().slice(0, 10)],
    );
    if (created.rows.length)
      for (const [id, milestone, description, unit] of [
        ["seed-discovery", "discovery", "Brand discovery & strategy", 140000],
        [
          "seed-delivery",
          "delivery",
          "Identity system / design handover",
          300000,
        ],
      ])
        await tx.query(
          "INSERT INTO document_lines(id,document_id,milestone_id,description,quantity,unit_rwf,tax_bps) VALUES($1,'draft-kivu-studio',$2,$3,1,$4,1800)",
          [id, milestone, description, unit],
        );
  });
  async function command(
    user: Principal,
    key: string,
    payload: any,
    fn: (tx: Tx) => Promise<any>,
  ) {
    return db.transaction(async (tx) => {
      await tx.query("SELECT id FROM demo_users WHERE id=$1 FOR UPDATE", [
        user.id,
      ]);
      const digest = hash(canonical(payload)),
        old = (
          await tx.query<any>(
            "SELECT * FROM commands WHERE actor_id=$1 AND key=$2",
            [user.id, key],
          )
        ).rows[0];
      if (old) {
        if (old.digest !== digest) fail(409, "IDEMPOTENCY_PAYLOAD_MISMATCH");
        return old.response;
      }
      const response = await fn(tx);
      await tx.query("INSERT INTO commands VALUES($1,$2,$3,$4)", [
        user.id,
        key,
        digest,
        JSON.stringify(response),
      ]);
      return response;
    });
  }
  async function issue(tx: Tx, id: string, user: Principal) {
    const doc = (
      await tx.query<any>("SELECT * FROM documents WHERE id=$1 FOR UPDATE", [
        id,
      ])
    ).rows[0];
    if (!doc) fail(404, "DOCUMENT_NOT_FOUND");
    if (doc.status !== "DRAFT") fail(409, "ALREADY_ISSUED");
    const lines = (
      await tx.query<Line>(
        "SELECT * FROM document_lines WHERE document_id=$1 ORDER BY id",
        [id],
      )
    ).rows;
    if (!lines.length) fail(409, "EMPTY_DOCUMENT");
    const totals = totalLines(lines),
      stamp = new Date(clock()).toISOString(),
      year = new Date(clock()).getUTCFullYear(),
      number = (
        await tx.query<any>("SELECT allocate_document_number($1,$2) AS n", [
          doc.kind,
          year,
        ])
      ).rows[0].n;
    const client = (
      await tx.query<any>("SELECT * FROM clients WHERE id=$1", [doc.client_id])
    ).rows[0];
    const snapshot = {
        id,
        kind: doc.kind,
        parentId: doc.parent_id,
        number,
        client,
        issuedAt: stamp,
        dueOn:
          doc.due_on instanceof Date
            ? doc.due_on.toISOString().slice(0, 10)
            : String(doc.due_on).slice(0, 10),
        currency: "RWF",
        rounding: "HALF_EVEN_PER_LINE",
        ...totals,
      },
      digest = hash(canonical(snapshot));
    await tx.query(
      "UPDATE documents SET status='ISSUED',number=$1,issued_at=$2,revision=revision+1,subtotal_rwf=$3,tax_rwf=$4,total_rwf=$5,snapshot=$6,digest=$7 WHERE id=$8",
      [
        number,
        stamp,
        totals.subtotalRwf,
        totals.taxRwf,
        totals.totalRwf,
        JSON.stringify(snapshot),
        digest,
        id,
      ],
    );
    await audit(
      tx,
      user,
      doc.kind === "INVOICE" ? "INVOICE_ISSUED" : "CREDIT_NOTE_ISSUED",
      { id, number, digest },
    );
    return { id, number, digest };
  }
  async function balance(tx: Tx, id: string) {
    const r = (
      await tx.query<any>(
        "SELECT d.total_rwf,COALESCE((SELECT sum(amount_rwf) FROM payments WHERE document_id=d.id),0) AS paid,COALESCE((SELECT sum(total_rwf) FROM documents WHERE parent_id=d.id AND status='ISSUED'),0) AS credited FROM documents d WHERE d.id=$1",
        [id],
      )
    ).rows[0];
    return BigInt(r.total_rwf) - BigInt(r.paid) - BigInt(r.credited);
  }
  const routes: Route[] = [
    {
      method: "GET",
      path: "workspace",
      handle: async () => ({
        documents: (
          await db.query(
            "SELECT d.*,c.name AS client_name,COALESCE((SELECT sum(amount_rwf) FROM payments p WHERE p.document_id=d.id),0) AS paid_rwf,COALESCE((SELECT sum(total_rwf) FROM documents n WHERE n.parent_id=d.id AND n.status='ISSUED'),0) AS credited_rwf FROM documents d JOIN clients c ON c.id=d.client_id ORDER BY d.created_at DESC,d.id",
          )
        ).rows,
        clients: (await db.query("SELECT * FROM clients ORDER BY name")).rows,
        milestones: (await db.query("SELECT * FROM milestones ORDER BY id"))
          .rows,
        counters: (
          await db.query("SELECT * FROM number_counters ORDER BY year,kind")
        ).rows,
        events: (
          await db.query("SELECT * FROM activity ORDER BY seq DESC LIMIT 12")
        ).rows,
      }),
    },
    {
      method: "GET",
      path: "documents/:id",
      handle: async ({ req }) => {
        const document = (
          await db.query<any>("SELECT * FROM documents WHERE id=$1", [
            String(req.params.id),
          ])
        ).rows[0];
        if (!document) fail(404, "DOCUMENT_NOT_FOUND");
        const lines = (
          await db.query<Line>(
            "SELECT * FROM document_lines WHERE document_id=$1 ORDER BY id",
            [document.id],
          )
        ).rows;
        return {
          document,
          lines,
          preview: totalLines(lines),
          payments: (
            await db.query(
              "SELECT * FROM payments WHERE document_id=$1 ORDER BY created_at DESC",
              [document.id],
            )
          ).rows,
          credits: (
            await db.query(
              "SELECT id,number,total_rwf FROM documents WHERE parent_id=$1",
              [document.id],
            )
          ).rows,
          snapshotVerified: document.snapshot
            ? hash(canonical(document.snapshot)) === document.digest
            : null,
        };
      },
    },
    {
      method: "POST",
      path: "documents",
      roles: ["ADMIN", "BILLING"],
      handle: async ({ req, user }) => {
        const d = z
          .object({
            clientId: z.string(),
            dueOn: Day,
            lines: z.array(LineInput).min(1).max(30),
            idempotencyKey: Key,
          })
          .strict()
          .parse(req.body);
        return command(
          user,
          d.idempotencyKey,
          { action: "create", ...d },
          async (tx) => {
            if (
              !(
                await tx.query("SELECT id FROM clients WHERE id=$1", [
                  d.clientId,
                ])
              ).rows.length
            )
              fail(404, "CLIENT_NOT_FOUND");
            const id = uid("draft");
            await tx.query(
              "INSERT INTO documents(id,kind,client_id,due_on) VALUES($1,'INVOICE',$2,$3)",
              [id, d.clientId, d.dueOn],
            );
            for (const [i, l] of d.lines.entries()) {
              if (
                !(
                  await tx.query(
                    "SELECT id FROM milestones WHERE id=$1 AND client_id=$2",
                    [l.milestoneId, d.clientId],
                  )
                ).rows.length
              )
                fail(400, "MILESTONE_CLIENT_MISMATCH");
              await tx.query(
                "INSERT INTO document_lines(id,document_id,milestone_id,description,quantity,unit_rwf,tax_bps) VALUES($1,$2,$3,$4,$5,$6,$7)",
                [
                  id + "-line-" + String(i + 1).padStart(2, "0"),
                  id,
                  l.milestoneId,
                  l.description,
                  l.quantity,
                  l.unitRwf,
                  l.taxBps,
                ],
              );
            }
            await audit(tx, user, "DRAFT_CREATED", { id });
            return { id };
          },
        );
      },
    },
    {
      method: "PATCH",
      path: "documents/:id/lines/:lineId",
      roles: ["ADMIN", "BILLING"],
      handle: async ({ req, user }) => {
        const d = LineInput.extend({
          expectedRevision: z.number().int().positive(),
        })
          .strict()
          .parse(req.body);
        return db.transaction(async (tx) => {
          const doc = (
            await tx.query<any>(
              "SELECT * FROM documents WHERE id=$1 FOR UPDATE",
              [String(req.params.id)],
            )
          ).rows[0];
          if (!doc) fail(404, "DOCUMENT_NOT_FOUND");
          if (doc.status !== "DRAFT") fail(409, "ISSUED_DOCUMENT_IMMUTABLE");
          if (doc.revision !== d.expectedRevision)
            fail(409, "REVISION_CONFLICT");
          if (
            !(
              await tx.query(
                "SELECT id FROM milestones WHERE id=$1 AND client_id=$2",
                [d.milestoneId, doc.client_id],
              )
            ).rows.length
          )
            fail(400, "MILESTONE_CLIENT_MISMATCH");
          const r = await tx.query(
            "UPDATE document_lines SET milestone_id=$1,description=$2,quantity=$3,unit_rwf=$4,tax_bps=$5 WHERE id=$6 AND document_id=$7 RETURNING id",
            [
              d.milestoneId,
              d.description,
              d.quantity,
              d.unitRwf,
              d.taxBps,
              String(req.params.lineId),
              doc.id,
            ],
          );
          if (!r.rows.length) fail(404, "LINE_NOT_FOUND");
          await tx.query(
            "UPDATE documents SET revision=revision+1 WHERE id=$1",
            [doc.id],
          );
          await audit(tx, user, "DRAFT_EDITED", { id: doc.id });
          return { ok: true };
        });
      },
    },
    {
      method: "POST",
      path: "documents/:id/issue",
      roles: ["ADMIN", "BILLING"],
      handle: async ({ req, user }) => {
        const d = z
            .object({
              idempotencyKey: Key,
              expectedRevision: z.number().int().positive(),
            })
            .strict()
            .parse(req.body),
          id = String(req.params.id);
        return command(
          user,
          d.idempotencyKey,
          { action: "issue", id, ...d },
          async (tx) => {
            const r = (
              await tx.query<any>(
                "SELECT revision FROM documents WHERE id=$1 FOR UPDATE",
                [id],
              )
            ).rows[0];
            if (!r) fail(404, "DOCUMENT_NOT_FOUND");
            if (r.revision !== d.expectedRevision)
              fail(409, "REVISION_CONFLICT");
            return issue(tx, id, user);
          },
        );
      },
    },
    {
      method: "POST",
      path: "documents/:id/payments",
      roles: ["ADMIN", "BILLING"],
      handle: async ({ req, user }) => {
        const d = z
            .object({
              idempotencyKey: Key,
              amountRwf: z.number().int().min(1).max(100000000000000),
              reference: z.string().trim().min(3).max(100),
              receivedOn: Day,
            })
            .strict()
            .parse(req.body),
          id = String(req.params.id);
        return command(
          user,
          d.idempotencyKey,
          { action: "payment", id, ...d },
          async (tx) => {
            const doc = (
              await tx.query<any>(
                "SELECT * FROM documents WHERE id=$1 FOR UPDATE",
                [id],
              )
            ).rows[0];
            if (!doc || doc.kind !== "INVOICE" || doc.status !== "ISSUED")
              fail(409, "ISSUED_INVOICE_REQUIRED");
            if (BigInt(d.amountRwf) > (await balance(tx, id)))
              fail(409, "PAYMENT_EXCEEDS_BALANCE");
            const paymentId = uid("pay");
            await tx.query(
              "INSERT INTO payments(id,document_id,amount_rwf,reference,received_on) VALUES($1,$2,$3,$4,$5)",
              [paymentId, id, d.amountRwf, d.reference, d.receivedOn],
            );
