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
