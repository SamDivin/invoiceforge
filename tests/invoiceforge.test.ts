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
