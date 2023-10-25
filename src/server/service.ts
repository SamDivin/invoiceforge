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
