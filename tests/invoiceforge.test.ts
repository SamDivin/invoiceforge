import { beforeAll, afterAll, it, expect } from "vitest";
import request from "supertest";
import express from "express";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { createService } from "../src/server/service.js";
import { roundEven, totalLines, canonical } from "../src/shared/money.js";
let service: Awaited<ReturnType<typeof createService>>, host: express.Express;
const base = "/apps/invoiceforge/api",
  tokens: Record<string, string> = {};
let main: string;
const get = (p: string, id = "sam") =>
  request(host)
    .get(base + "/" + p)
    .set("Authorization", "Bearer " + tokens[id]);
const post = (p: string, d: any, id = "sam") =>
  request(host)
    .post(base + "/" + p)
    .set("Authorization", "Bearer " + tokens[id])
    .send(d);
const key = () => crypto.randomUUID();
async function draft(unit = 25000, quantity = 2, bps = 1800) {
  const r = await post("documents", {
    clientId: "kivu",
    dueOn: "2023-11-15",
    idempotencyKey: key(),
    lines: [
      {
        milestoneId: "discovery",
        description: "Discovery workshop",
        quantity,
        unitRwf: unit,
        taxBps: bps,
      },
    ],
  });
  expect(r.status).toBe(201);
  return r.body.id as string;
}
async function issue(id: string, user = "sam") {
  return post(
    "documents/" + id + "/issue",
    { idempotencyKey: key(), expectedRevision: 1 },
    user,
  );
}
beforeAll(async () => {
  service = await createService(undefined, () => Date.UTC(2023, 9, 15));
  host = express();
  host.use("/apps/invoiceforge", service.app);
  for (const id of ["sam", "ines", "leo"]) {
    const r = await request(host)
      .post(base + "/session")
      .set("X-Requested-With", "progression")
      .send({ userId: id, password: "demo-progress2023", channel: "mobile" });
    tokens[id] = r.body.token;
  }
}, 30000);
afterAll(async () => service?.dispose());
it("matches 600 independent Python Fraction tax and cumulative credit-apportionment vectors", () => {
  const vectors = JSON.parse(
    execFileSync("python3", ["scripts/money_oracle.py"], { encoding: "utf8" }),
  );
  expect(vectors).toHaveLength(600);
  for (const v of vectors) {
    expect(
      totalLines([
        {
          id: "x",
          description: "oracle",
          quantity: v.qty,
          unit_rwf: v.unit,
          tax_bps: v.bps,
          milestone_id: null,
        },
      ]).taxRwf,
    ).toBe(v.tax);
    const tax = BigInt(v.tax);
    expect(
      (
        roundEven(tax * BigInt(v.credited + v.part), BigInt(v.qty)) -
        roundEven(tax * BigInt(v.credited), BigInt(v.qty))
      ).toString(),
    ).toBe(v.creditTax);
  }
  expect(roundEven(5n, 2n)).toBe(2n);
  expect(roundEven(7n, 2n)).toBe(4n);
});
it("allocates gapless transactional numbers through rollback and concurrent issue", async () => {
  await expect(
    service.db.transaction(async (tx) => {
      await tx.query("SELECT allocate_document_number('INVOICE',2099)");
      throw Error("forced rollback after allocation");
    }),
  ).rejects.toThrow("forced rollback");
  expect(
    (
      await service.db.query<any>(
        "SELECT allocate_document_number('INVOICE',2099) AS n",
      )
    ).rows[0].n,
  ).toBe("INV-2099-00001");
  main = await draft();
  const other = await draft();
  const results = await Promise.all([issue(main), issue(other, "ines")]);
  expect(results.map((r) => r.status)).toEqual([201, 201]);
  expect(results.map((r) => r.body.number).sort()).toEqual([
    "INV-2023-00001",
    "INV-2023-00002",
  ]);
});
it("freezes issued headers and every line mutation, with canonical snapshot integrity", async () => {
  const r = await get("documents/" + main);
  expect(r.body.snapshotVerified).toBe(true);
  expect(r.body.document.total_rwf.toString()).toBe("59000");
  expect(
    crypto
      .createHash("sha256")
      .update(canonical(r.body.document.snapshot))
      .digest("hex"),
  ).toBe(r.body.document.digest);
  const l = r.body.lines[0];
  const edit = await request(host)
    .patch(base + "/documents/" + main + "/lines/" + l.id)
    .set("Authorization", "Bearer " + tokens.sam)
    .send({
      milestoneId: "discovery",
      description: "Silent rewrite",
      quantity: 1,
      unitRwf: 1,
      taxBps: 0,
      expectedRevision: 2,
    });
  expect(edit.body.error).toBe("ISSUED_DOCUMENT_IMMUTABLE");
  await expect(
    service.db.query("UPDATE documents SET due_on='2024-01-01' WHERE id=$1", [
      main,
    ]),
  ).rejects.toThrow(/ISSUED_DOCUMENT_IMMUTABLE/);
  await expect(
    service.db.query("DELETE FROM document_lines WHERE document_id=$1", [main]),
  ).rejects.toThrow(/ISSUED_LINES_IMMUTABLE/);
  await expect(
    service.db.query(
      "INSERT INTO document_lines(id,document_id,description,quantity,unit_rwf,tax_bps) VALUES('late',$1,'Late insertion',1,1,0)",
      [main],
    ),
  ).rejects.toThrow(/ISSUED_LINES_IMMUTABLE/);
});
it("issues linked credit notes with original pricing, quantity caps and idempotent retries", async () => {
  const r = await get("documents/" + main),
    body = {
      reason: "Milestone scope reduced",
      idempotencyKey: key(),
      lines: [{ sourceLineId: r.body.lines[0].id, quantity: 1 }],
    };
  const c = await post("documents/" + main + "/credits", body);
  expect(c.status).toBe(201);
  expect(c.body.number).toBe("CN-2023-00001");
  expect((await post("documents/" + main + "/credits", body)).body.id).toBe(
    c.body.id,
  );
  const credit = await get("documents/" + c.body.id);
  expect(credit.body.document.parent_id).toBe(main);
  expect(credit.body.document.total_rwf.toString()).toBe("29500");
  expect(
    (
      await post("documents/" + main + "/credits", {
        ...body,
        idempotencyKey: key(),
        lines: [{ sourceLineId: r.body.lines[0].id, quantity: 2 }],
      })
    ).status,
  ).toBe(409);
});
it("serializes racing payments, never overcollects and binds retries to their payload", async () => {
  const d = {
    idempotencyKey: key(),
    amountRwf: 20000,
    reference: "BANK-TEST",
    receivedOn: "2023-10-15",
  };
  const r = await Promise.all([
    post("documents/" + main + "/payments", d),
    post(
      "documents/" + main + "/payments",
      { ...d, idempotencyKey: key() },
      "ines",
    ),
  ]);
  expect(r.map((v) => v.status).sort()).toEqual([201, 409]);
  const paid = (await get("documents/" + main)).body.payments;
  expect(paid).toHaveLength(1);
  const successful = r[0].status === 201 ? "sam" : "ines";
  if (successful === "sam") {
    expect((await post("documents/" + main + "/payments", d)).status).toBe(201);
    expect(
      (await post("documents/" + main + "/payments", { ...d, amountRwf: 1 }))
        .status,
    ).toBe(409);
  }
  await expect(service.db.query("DELETE FROM payments")).rejects.toThrow(
    /PAYMENT_IMMUTABLE/,
  );
});
it("apportions rounded credit tax cumulatively so a full series reconciles exactly", async () => {
  const id = await draft(1, 3, 2500);
  await issue(id);
  const l = (await get("documents/" + id)).body.lines[0];
  let total = 0;
  for (let i = 0; i < 3; i++) {
    const c = await post("documents/" + id + "/credits", {
      idempotencyKey: key(),
      reason: "Exact rounding test",
      lines: [{ sourceLineId: l.id, quantity: 1 }],
    });
    expect(c.status).toBe(201);
    total += Number(
      (await get("documents/" + c.body.id)).body.document.total_rwf,
    );
  }
  expect(total).toBe(4);
});
it("denies viewer writes, mismatched milestones, spoofed totals and unauthenticated reads", async () => {
  expect((await request(host).get(base + "/workspace")).status).toBe(401);
  expect(
    (
      await post(
        "documents",
        {
          clientId: "kivu",
          dueOn: "2023-11-15",
          idempotencyKey: key(),
          lines: [],
        },
        "leo",
      )
    ).status,
  ).toBe(403);
  const d = {
    clientId: "kivu",
    dueOn: "2023-11-15",
    idempotencyKey: key(),
    lines: [
      {
        milestoneId: "green-build",
        description: "Wrong client line",
        quantity: 1,
        unitRwf: 10,
        taxBps: 0,
      },
    ],
  };
  expect((await post("documents", d)).status).toBe(400);
  expect((await post("documents", { ...d, total: 0 })).status).toBe(400);
  await expect(service.db.query("DELETE FROM activity")).rejects.toThrow(
    /AUDIT_IMMUTABLE/,
  );
});
