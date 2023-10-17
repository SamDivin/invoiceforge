"use client";
import { useEffect, useState, useRef } from "react";
import { useStudio, Header, Login, Notice, Arrow, money } from "./ui";
const people = [
  { id: "sam", name: "Sam Divin", role: "ADMIN" },
  { id: "ines", name: "Inès Keza", role: "BILLING" },
  { id: "leo", name: "Léo Mugisha", role: "VIEWER" },
];
export default function Page() {
  const s = useStudio("invoiceforge"),
    [tab, setTab] = useState("Workspace"),
    [data, setData] = useState<any>(null),
    [detail, setDetail] = useState<any>(null),
    [selected, setSelected] = useState(""),
    [client, setClient] = useState("kivu"),
    [lineId, setLineId] = useState(""),
    [desc, setDesc] = useState(""),
    [unit, setUnit] = useState(""),
    [qty, setQty] = useState("1"),
    [amount, setAmount] = useState(""),
    [reason, setReason] = useState("Scope adjustment agreed with client"),
    [creditQty, setCreditQty] = useState("1");
  const retry = useRef<{ fingerprint: string; key: string } | null>(null);
  const editable = s.user?.role !== "VIEWER";
  async function load(id = selected) {
    const w = await s.api("workspace");
    setData(w);
    const next = id || w.documents[0]?.id;
    if (next) {
      setSelected(next);
      setDetail(await s.api("documents/" + next));
    }
  }
  useEffect(() => {
    if (s.user) void s.action(() => load());
  }, [s.user]);
  useEffect(() => {
    const l =
      detail?.lines.find((l: any) => l.id === lineId) ?? detail?.lines[0];
    if (l) {
      setLineId(l.id);
      setDesc(l.description);
      setUnit(String(l.unit_rwf));
      setQty(String(l.quantity));
    }
  }, [detail, lineId]);
  async function command(path: string, body: any) {
    const fingerprint = JSON.stringify({ path, body });
    if (retry.current?.fingerprint !== fingerprint)
      retry.current = { fingerprint, key: crypto.randomUUID() };
    const r = await s.api(path, { ...body, idempotencyKey: retry.current.key });
    retry.current = null;
    return r;
  }
  const doc = detail?.document,
    totals = doc?.snapshot ?? detail?.preview,
    balance = doc?.total_rwf
      ? Number(doc.total_rwf) -
        Number(
          data?.documents.find((d: any) => d.id === selected)?.paid_rwf ?? 0,
        ) -
        Number(
          data?.documents.find((d: any) => d.id === selected)?.credited_rwf ??
            0,
        )
      : 0;
  const currentLine =
    detail?.lines.find((l: any) => l.id === lineId) ?? detail?.lines[0];
  return (
    <main className="shell">
      <Header
        name="invoice.forge"
        caption="Clarity looks good on your business"
        user={s.user}
        tabs={["Workspace", "Documents", "Activity"]}
        tab={tab}
        setTab={setTab}
        logout={s.logout}
      />
      <Notice message={s.message} dismiss={() => s.setMessage("")} />
      {!s.user ? (
        <Login
          title="Good work. Clear terms."
          subtitle="Milestone billing with a paper trail that holds its shape. Issue once, correct with a linked credit note."
          people={people}
          onLogin={s.login}
          busy={s.busy}
        />
      ) : !data ? (
        <p>Preparing your desk…</p>
      ) : (
        <>
          <section className="hero">
            <div>
              <span className="eyebrow">
                THE INDEPENDENT STUDIO / CASHFLOW DESK
              </span>
              <h1>
                Made with purpose.
                <br />
                <em>Billed with clarity.</em>
              </h1>
            </div>
            <div className="hero-copy">
              <span className="pill">● YOUR BUSINESS, IN ORDER</span>
              <p style={{ marginTop: 16 }}>
                Hello, {s.user.name.split(" ")[0]}. Turn the work you’re proud
                of into a document you can stand behind.
              </p>
              <small>RWF · half-even rounding · no silent edits</small>
            </div>
          </section>
          <section className="stats">
            <article className="stat">
              <span className="eyebrow">OUTSTANDING / RWF</span>
              <strong>
                {money(
                  data.documents
                    .filter(
                      (d: any) => d.kind === "INVOICE" && d.status === "ISSUED",
                    )
                    .reduce(
                      (a: number, d: any) =>
                        a +
                        Number(d.total_rwf) -
                        Number(d.paid_rwf) -
                        Number(d.credited_rwf),
                      0,
                    ),
                )}
              </strong>
              <small>Issued, less receipts and formal credits.</small>
            </article>
            <article className="stat">
              <span className="eyebrow">IN THE MAKING</span>
              <strong>
                {String(
                  data.documents.filter((d: any) => d.status === "DRAFT")
                    .length,
                ).padStart(2, "0")}
                <span className="spark" aria-hidden="true">
                  ✳
                </span>
              </strong>
              <small>Drafts stay flexible until you issue.</small>
            </article>
            <article className="stat">
              <span className="eyebrow">ISSUED DOCUMENTS</span>
              <strong>
                {String(
                  data.documents.filter((d: any) => d.status === "ISSUED")
                    .length,
                ).padStart(2, "0")}
              </strong>
              <small>Sequential. Frozen. Independently hashed.</small>
            </article>
          </section>
          <div className="forge-grid">
            <aside className="stack no-print">
              <section className="card dark desk-card">
                <span className="watermark">22</span>
                <span className="eyebrow">THE DOCUMENT REGISTER</span>
                <h2>
                  Every milestone.
                  <br />A clear next step.
                </h2>
                <div className="number-art">
                  <span>INV</span>
                  <b>0001</b>
                  <small>NUMBERS ALLOCATE ONLY AT ISSUE</small>
                </div>
                <p className="muted">
                  A transactional counter keeps issued numbers gapless—even if
                  an issue transaction rolls back.
                </p>
                <label className="field">
                  Client for a new draft
                  <select
                    value={client}
                    onChange={(e) => setClient(e.target.value)}
                  >
                    {data.clients.map((c: any) => (
                      <option value={c.id} key={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  className="cta light"
                  disabled={s.busy || !editable}
                  onClick={() =>
                    void s.action(async () => {
                      const milestone = data.milestones.find(
                          (m: any) => m.client_id === client,
                        ),
                        r = await command("documents", {
                          clientId: client,
                          dueOn: new Date(Date.now() + 14 * 86400000)
                            .toISOString()
                            .slice(0, 10),
                          lines: [
                            {
                              milestoneId: milestone.id,
                              description: milestone.name,
                              quantity: 1,
                              unitRwf: 150000,
                              taxBps: 1800,
                            },
                          ],
                        });
                      await load(r.id);
                      s.setMessage(
                        "Draft created. No invoice number has been consumed.",
                      );
                    })
                  }
                >
                  Start a fresh draft
                  <Arrow />
                </button>
              </section>
              <section className="card">
                <div className="card-head">
                  <h2>Your documents</h2>
                  <span className="pill">{data.documents.length}</span>
                </div>
                {data.documents.map((d: any) => (
                  <button
                    key={d.id}
                    className={
                      "doc-tile " + (selected === d.id ? "chosen" : "")
                    }
                    onClick={() =>
                      void s.action(async () => {
                        setSelected(d.id);
                        setLineId("");
                        setDetail(await s.api("documents/" + d.id));
                      })
                    }
                  >
                    <span className="row">
                      <b>{d.number ?? "Unnumbered draft"}</b>
                      <span
                        className={
                          "pill " + (d.status === "ISSUED" ? "ok" : "")
                        }
                      >
                        {d.kind === "CREDIT_NOTE" ? "CREDIT" : d.status}
                      </span>
                    </span>
                    <small>
                      {d.client_name} ·{" "}
                      {d.total_rwf
                        ? money(d.total_rwf) + " RWF"
                        : "Ready to shape"}
                    </small>
                  </button>
                ))}
              </section>
            </aside>
            <section className="card invoice-paper print-card">
              {tab === "Documents" ? (
                <>
                  <span className="eyebrow">THE COMPLETE REGISTER</span>
                  <h2>Good work, on record.</h2>
                  <p className="muted">
                    Choose a draft, issued invoice or linked correction to open
                    its exact document view.
                  </p>
                  {data.documents.map((d: any) => (
                    <button
                      className="doc-tile"
                      key={d.id}
                      onClick={() =>
                        void s.action(async () => {
                          setSelected(d.id);
                          setLineId("");
                          setDetail(await s.api("documents/" + d.id));
                          setTab("Workspace");
                        })
                      }
                    >
                      <span className="row">
                        <b>{d.number ?? "Unnumbered draft"}</b>
                        <span className="pill">
                          {d.kind.replaceAll("_", " ")} / {d.status}
                        </span>
                      </span>
                      <small>
                        {d.client_name} ·{" "}
                        {d.total_rwf
                          ? money(d.total_rwf) + " RWF"
                          : "Not issued"}
                      </small>
                    </button>
                  ))}
                </>
              ) : tab === "Activity" ? (
                <>
                  <span className="eyebrow">THE AUDIT RECEIPTS</span>
                  <h2>A record of every decision.</h2>
                  <div className="log">
                    {data.events.map((e: any) => (
                      <p key={e.id}>
                        <b>{e.event.replaceAll("_", " ")}</b>
                        <br />
                        <span className="muted">
                          {e.actor} · {new Date(e.created_at).toLocaleString()}
                        </span>
                      </p>
                    ))}
                  </div>
                </>
              ) : doc ? (
                <>
                  <div className="paper-brand">
                    <span className="mini-avatar">↗</span>
                    <b>KW / INDEPENDENT STUDIO</b>
                    <span className="paper-seal">✳</span>
                  </div>
                  <div className="row paper-title">
                    <div>
                      <span className="eyebrow">
                        {doc.kind === "CREDIT_NOTE"
                          ? "FORMAL CORRECTION"
                          : "FOR THE WORK THAT MOVES THINGS FORWARD"}
                      </span>
                      <h2>
                        {doc.kind === "CREDIT_NOTE"
                          ? "Credit note."
                          : "Invoice."}
                      </h2>
                    </div>
                    <span
                      className={
                        "pill " + (doc.status === "ISSUED" ? "ok" : "warn")
                      }
                    >
                      {doc.status === "ISSUED"
                        ? "LOCKED AT ISSUE"
                        : "DRAFT / EDITABLE"}
                    </span>
                  </div>
                  <div className="paper-meta">
                    <div>
                      <small>BILLED TO</small>
                      <b>
                        {
                          data.clients.find((c: any) => c.id === doc.client_id)
                            ?.name
                        }
                      </b>
                      <p>
                        {
                          data.clients.find((c: any) => c.id === doc.client_id)
                            ?.address
                        }
                      </p>
                    </div>
                    <div>
                      <small>DOCUMENT NUMBER</small>
                      <b>{doc.number ?? "Assigned on issue"}</b>
                      <p>Due {String(doc.due_on).slice(0, 10)}</p>
                    </div>
                  </div>
                  <div className="line-head">
                    <span>MILESTONE / DESCRIPTION</span>
                    <span>AMOUNT · RWF</span>
                  </div>
                  {totals?.lines.map((l: any) => (
                    <div className="invoice-line" key={l.id}>
                      <div>
                        <span className="eyebrow">
                          {data.milestones.find(
                            (m: any) => m.id === l.milestone_id,
                          )?.name ?? "Linked correction"}
                        </span>
                        <b>{l.description}</b>
                        <small>
                          {l.quantity} × {money(l.unit_rwf)} · {l.tax_bps / 100}
                          % tax
                        </small>
                      </div>
                      <strong>{money(l.subtotalRwf)}</strong>
                    </div>
                  ))}
                  <div className="invoice-totals">
                    <div className="row">
                      <span>Subtotal</span>
                      <b>{money(totals?.subtotalRwf ?? 0)}</b>
                    </div>
                    <div className="row">
                      <span>Tax / per-line half-even</span>
                      <b>{money(totals?.taxRwf ?? 0)}</b>
                    </div>
                    <div className="row grand">
                      <span>
                        {doc.kind === "CREDIT_NOTE"
                          ? "Credit total"
                          : "Total due"}{" "}
                        <small>RWF</small>
                      </span>
                      <strong>{money(totals?.totalRwf ?? 0)}</strong>
                    </div>
                  </div>
                  {doc.parent_id && (
                    <p className="muted">
                      Linked to invoice{" "}
                      {data.documents.find((d: any) => d.id === doc.parent_id)
                        ?.number ?? doc.parent_id}
                      . Original document remains unchanged.
                    </p>
                  )}
                  <div className="paper-note-bottom">
                    <h3>Thank you for the trust.</h3>
                    <p>
                      This document is a shared understanding of the work.
                      Questions? Let’s talk before the next milestone.
                    </p>
                  </div>
                  {doc.status === "ISSUED" && (
                    <div className="integrity-stamp">
                      <span>✓</span>
                      <div>
                        <b>
                          {detail.snapshotVerified
                            ? "Snapshot integrity verified"
                            : "Snapshot verification failed"}
                        </b>
                        <code>{doc.digest}</code>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="empty">
                  Start with a draft. Good things take shape here.
                </div>
              )}
            </section>
            <aside className="stack no-print">
              {doc && (
                <section className="card">
                  <span className="eyebrow">
                    {doc.status === "DRAFT"
                      ? "SHAPE THE DETAILS"
                      : "THE NEXT RIGHT ACTION"}
                  </span>
                  <h2>
                    {doc.status === "DRAFT"
                      ? "A little precision."
                      : "Issued means immutable."}
                  </h2>
                  {doc.status === "DRAFT" ? (
                    <>
                      <label className="field">
                        Milestone line
                        <select
                          value={lineId}
                          onChange={(e) => setLineId(e.target.value)}
                        >
                          {detail.lines.map((l: any) => (
                            <option value={l.id} key={l.id}>
                              {l.description}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="field">
                        Description
                        <input
                          value={desc}
                          onChange={(e) => setDesc(e.target.value)}
                        />
                      </label>
                      <div className="field-row">
                        <label className="field">
                          Quantity
                          <input
                            type="number"
                            min="1"
                            max="1000"
                            value={qty}
                            onChange={(e) => setQty(e.target.value)}
                          />
                        </label>
                        <label className="field">
                          Unit price · RWF
                          <input
                            type="number"
                            min="1"
                            max="1000000000"
                            value={unit}
                            onChange={(e) => setUnit(e.target.value)}
                          />
                        </label>
                      </div>
                      <button
                        className="chip"
                        disabled={s.busy || !editable}
                        onClick={() =>
                          void s.action(async () => {
                            await s.api(
                              "documents/" +
                                selected +
                                "/lines/" +
                                currentLine.id,
                              {
                                milestoneId: currentLine.milestone_id,
                                description: desc,
                                quantity: Number(qty),
                                unitRwf: Number(unit),
                                taxBps: currentLine.tax_bps,
                                expectedRevision: doc.revision,
                              },
                              "PATCH",
                            );
                            await load();
                            s.setMessage("Draft details saved.");
                          })
                        }
                      >
                        Save draft details
                      </button>
                      <button
                        className="cta"
                        disabled={s.busy || !editable}
                        onClick={() =>
                          void s.action(async () => {
                            await command("documents/" + selected + "/issue", {
                              expectedRevision: doc.revision,
                            });
                            await load();
                            s.setMessage(
                              "Invoice issued. Header, lines and snapshot are now locked.",
                            );
                          })
                        }
                      >
                        Issue & lock invoice
                        <Arrow />
                      </button>
                      <p className="disclaimer">
                        Issuing is final. Corrections use a linked credit
                        note—not a quiet edit.
                      </p>
                    </>
                  ) : (
                    <>
                      <div className="balance">
                        <span className="eyebrow">
                          {doc.kind === "INVOICE"
                            ? "UNPAID BALANCE"
                            : "CREDIT TOTAL"}{" "}
                          / RWF
                        </span>
                        <strong>
                          {money(
                            doc.kind === "INVOICE" ? balance : doc.total_rwf,
                          )}
                        </strong>
                      </div>
                      <button className="cta" onClick={() => window.print()}>
                        Print / save PDF
                        <Arrow />
                      </button>
                      {doc.kind === "INVOICE" && editable && (
                        <>
                          <label className="field">
                            Receipt amount · RWF
                            <input
                              type="number"
                              min="1"
                              max={balance}
                              value={amount}
                              onChange={(e) => setAmount(e.target.value)}
                              placeholder="Amount received"
                            />
                          </label>
                          <button
                            className="cta light"
                            disabled={s.busy || !amount || balance <= 0}
                            onClick={() =>
                              void s.action(async () => {
                                await command(
                                  "documents/" + selected + "/payments",
                                  {
                                    amountRwf: Number(amount),
                                    reference:
                                      "Studio receipt " +
                                      new Date().toISOString().slice(0, 10),
                                    receivedOn: new Date()
                                      .toISOString()
                                      .slice(0, 10),
                                  },
                                );
                                setAmount("");
                                await load();
                                s.setMessage(
                                  "Payment receipt recorded. The issued invoice is unchanged.",
                                );
                              })
                            }
                          >
                            Record a receipt
                            <Arrow />
                          </button>
                          <hr />
                          <h3>A formal correction.</h3>
                          <label className="field">
                            Credit source line
                            <select
                              value={lineId}
                              onChange={(e) => setLineId(e.target.value)}
                            >
                              {detail.lines.map((l: any) => (
                                <option value={l.id} key={l.id}>
                                  {l.description}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="field">
                            Quantity to credit
                            <input
                              type="number"
                              min="1"
                              max={currentLine?.quantity ?? 1}
                              value={creditQty}
                              onChange={(e) => setCreditQty(e.target.value)}
                            />
                          </label>
                          <label className="field">
                            Reason
                            <input
                              value={reason}
                              onChange={(e) => setReason(e.target.value)}
                            />
                          </label>
                          <button
                            className="cta"
                            disabled={s.busy || balance <= 0}
                            onClick={() =>
                              void s.action(async () => {
                                const r = await command(
                                  "documents/" + selected + "/credits",
                                  {
                                    reason,
                                    lines: [
                                      {
                                        sourceLineId: currentLine.id,
                                        quantity: Number(creditQty),
                                      },
                                    ],
                                  },
                                );
                                await load(r.id);
                                s.setMessage(
                                  "Linked credit note issued. Original pricing retained.",
                                );
                              })
                            }
                          >
                            Issue linked credit note
                            <Arrow />
                          </button>
                        </>
                      )}
                    </>
                  )}
                </section>
              )}
              <section className="card timeline-card">
                <span className="eyebrow">A CALMER WAY TO GET PAID</span>
                <div className="protocol-light">
                  <b>01</b>
                  <span>
                    Draft with intention
                    <small>Milestone-linked line items</small>
                  </span>
                </div>
                <div className="protocol-light">
                  <b>02</b>
                  <span>
                    Issue with confidence
                    <small>Gapless numbers + frozen snapshot</small>
                  </span>
                </div>
                <div className="protocol-light">
                  <b>03</b>
                  <span>
                    Reconcile openly
                    <small>Payments + linked credit notes</small>
                  </span>
                </div>
                <p className="disclaimer">
                  Illustrative tax settings. Not a statutory invoice
                  certification or payment gateway.
                </p>
              </section>
            </aside>
          </div>
          <footer className="foot">
            <span>INVOICE.FORGE / THE BUSINESS OF GOOD WORK</span>
            <span>22 / 48 · NEXT.JS + NESTJS + POSTGRESQL</span>
            <span>DEMO STUDIO · ILLUSTRATIVE TAX</span>
          </footer>
        </>
      )}
    </main>
  );
}
