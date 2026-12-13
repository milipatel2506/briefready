"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { reviewRequest, type Item, type Review } from "@/lib/engine";
import { PROJECT_TYPES, SAMPLES, type ProjectType } from "@/lib/lexicon";
import { buildBrief, buildChecklist, buildClientMessage, buildQuestions, counts } from "@/lib/output";

type Tab = "review" | "brief" | "checklist" | "questions";
type Filter = "All" | Item["label"];
type TextKey = "brief" | "checklist" | "questions";

const MAX_CHARS = 8000;
const DRAFT_KEY = "briefready-draft";

function todayString(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function parseDay(v: string): Date | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : undefined;
}

const TABS: { id: Tab; label: string }[] = [
  { id: "review", label: "Review" },
  { id: "brief", label: "Brief" },
  { id: "checklist", label: "Checklist" },
  { id: "questions", label: "Questions" },
];

const BADGE: Record<Item["label"], string> = {
  Confirmed: "bg-ok-bg text-ok",
  Unclear: "bg-warn-bg text-warn",
  Missing: "bg-gap-bg text-gap",
};

const RULE: Record<Item["label"], string> = {
  Confirmed: "border-l-ok-line",
  Unclear: "border-l-warn-line",
  Missing: "border-l-gap",
};

const MARK: Record<"Confirmed" | "Unclear", string> = {
  Confirmed: "bg-ok-bg shadow-[inset_0_-2px_0_var(--color-ok-line)]",
  Unclear: "bg-warn-bg shadow-[inset_0_-2px_0_var(--color-warn-line)] [text-decoration:underline_dashed_var(--color-warn-line)_1px] [text-underline-offset:4px]",
};

function Logo({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <rect width="40" height="40" rx="10" fill="#16202b" />
      <path d="M12 9h12l6 6v16a1 1 0 0 1-1 1H12a1 1 0 0 1-1-1V10a1 1 0 0 1 1-1Z" fill="#fffdf8" />
      <path d="M24 9v6h6" fill="#dcd4c4" />
      <path d="M15 20h10M15 24h6" stroke="#16202b" strokeWidth="1.8" strokeLinecap="round" />
      <path d="m20 28.5 2.2 2.2 4.3-4.6" stroke="#14573f" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  );
}

function Lock() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

const STEPS = [
  { n: "01", t: "Quote", d: "Every point is tied to the exact words the client wrote. The tool checks each quotation against the original before showing it." },
  { n: "02", t: "Label", d: "Confirmed, Unclear or Missing. Vague words like “modern” or “quick” are flagged instead of being guessed." },
  { n: "03", t: "Ask", d: "Gaps turn into prioritised questions, ready to send. The brief only states what the client actually said." },
];

const BTN_DARK = "btn rounded-lg bg-brand px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-deep disabled:cursor-not-allowed disabled:bg-[#9aa7b8] disabled:shadow-none";
const BTN_LIGHT = "btn rounded-lg border border-line bg-sheet px-4 py-2.5 text-sm font-medium text-ink hover:border-brand hover:bg-white disabled:cursor-not-allowed disabled:text-[#8a929b]";

interface Segment { s: number; e: number; cover: Item[] }

function segmentsOf(text: string, items: Item[]): Segment[] {
  const quoted = items.filter((i) => i.quote);
  const points = new Set<number>([0, text.length]);
  quoted.forEach((i) => { points.add(i.quote!.start); points.add(i.quote!.end); });
  const sorted = [...points].sort((a, b) => a - b);
  const out: Segment[] = [];
  for (let k = 0; k < sorted.length - 1; k++) {
    const s = sorted[k];
    const e = sorted[k + 1];
    if (s === e) continue;
    out.push({ s, e, cover: quoted.filter((i) => i.quote!.start <= s && i.quote!.end >= e) });
  }
  return out;
}

export default function ReviewApp() {
  const [input, setInput] = useState("");
  const [typeChoice, setTypeChoice] = useState<"auto" | ProjectType>("auto");
  const [review, setReview] = useState<Review | null>(null);
  const [editing, setEditing] = useState(true);
  const [tab, setTab] = useState<Tab>("review");
  const [filter, setFilter] = useState<Filter>("All");
  const [selected, setSelected] = useState<string | null>(null);
  const [withQuotes, setWithQuotes] = useState(true);
  const [texts, setTexts] = useState<Record<TextKey, string>>({ brief: "", checklist: "", questions: "" });
  const [edited, setEdited] = useState<Record<TextKey, boolean>>({ brief: false, checklist: false, questions: false });
  const [toast, setToast] = useState("");
  const [sentOn, setSentOn] = useState("");
  const restored = useRef(false);

  // Keep the pasted text for this browser tab only, so a refresh does not lose it. It never leaves the browser.
  useEffect(() => {
    const id = window.setTimeout(() => {
      setSentOn(todayString());
      try {
        const saved = window.sessionStorage.getItem(DRAFT_KEY);
        if (saved) setInput(saved.slice(0, MAX_CHARS));
      } catch {
        /* storage can be blocked; the tool still works */
      }
      restored.current = true;
    }, 0);
    return () => window.clearTimeout(id);
  }, []);
  useEffect(() => {
    if (!restored.current) return;
    try {
      if (input) window.sessionStorage.setItem(DRAFT_KEY, input);
      else window.sessionStorage.removeItem(DRAFT_KEY);
    } catch {
      /* ignore */
    }
  }, [input]);

  const say = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(""), 2200);
  };

  function run(text: string, type: "auto" | ProjectType, day: string = sentOn) {
    if (!text.trim()) return;
    const r = reviewRequest(text, type === "auto" ? undefined : type, parseDay(day));
    setReview(r);
    setTexts({ brief: buildBrief(r, withQuotes), checklist: buildChecklist(r), questions: buildQuestions(r) });
    setEdited({ brief: false, checklist: false, questions: false });
    setSelected(null);
    setFilter("All");
    setTab("review");
    setEditing(false);
  }

  function loadSample(id: string) {
    const s = SAMPLES.find((x) => x.id === id);
    if (!s) return;
    setInput(s.text);
    setTypeChoice("auto");
    run(s.text, "auto");
  }

  function regenerate(key: TextKey) {
    if (!review) return;
    const fresh = { brief: buildBrief(review, withQuotes), checklist: buildChecklist(review), questions: buildQuestions(review) }[key];
    setTexts((t) => ({ ...t, [key]: fresh }));
    setEdited((e) => ({ ...e, [key]: false }));
    say("Reset to the generated text");
  }

  async function copy(value: string, what: string) {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = value;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    say(`${what} copied`);
  }

  function download(value: string, name: string) {
    const url = URL.createObjectURL(new Blob([value], { type: "text/plain;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  }

  function select(item: Item) {
    setSelected(item.id);
    if (item.quote) {
      document.querySelector(`[data-items~="${item.id}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  }

  const segs = useMemo(() => (review ? segmentsOf(review.text, review.items) : []), [review]);
  const c = review ? counts(review) : null;
  const shown = review ? review.items.filter((i) => filter === "All" || i.label === filter) : [];
  const typeLabel = review ? PROJECT_TYPES.find((p) => p.id === review.projectType)?.label : "";

  return (
    <div className="min-h-screen text-ink">
      {review && tab !== "review" && (
        <div className="hidden print:block" aria-hidden="true">
          <h1 className="font-display text-2xl font-semibold">
            {tab === "brief" ? "Project brief (draft)" : tab === "checklist" ? "Deliverables checklist" : "Questions for the client"}
          </h1>
          <pre className="font-display mt-4 whitespace-pre-wrap text-[12pt] leading-relaxed">{texts[tab]}</pre>
        </div>
      )}
      <header className="border-b border-line/80 bg-sheet/70 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <Logo />
            <div className="leading-tight">
              <h1 className="font-display text-[1.35rem] font-semibold tracking-tight">BriefReady</h1>
              <p className="hidden text-xs text-muted sm:block">From a vague request to a brief you can stand behind</p>
            </div>
          </div>
          <p className="flex items-center gap-1.5 rounded-full border border-line bg-sheet px-3 py-1 text-xs text-muted">
            <Lock /> Runs in your browser. Nothing is sent to a server.
          </p>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-10 pt-8 print:hidden">
        {editing && (
          <>
            <div className="grid items-start gap-8 lg:grid-cols-[1.05fr_1fr]">
              <div className="rise pt-2">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand">Project intake, made honest</p>
                <h2 className="font-display mt-3 text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl">
                  Know what the client <em className="not-italic text-brand">actually said</em>, and what they didn&apos;t.
                </h2>
                <p className="mt-4 max-w-xl text-lg leading-relaxed text-muted">
                  Paste one project request. Get an editable draft brief that separates confirmed facts from unclear wording and missing decisions, with the client&apos;s own words as proof.
                </p>

                <figure className="rise rise-2 mt-7 max-w-xl rounded-xl border border-line bg-sheet p-5 shadow-[0_1px_0_rgb(22_32_43/0.04)]" aria-label="Example of a reviewed sentence">
                  <p className="font-display text-[1.15rem] leading-[2.1rem]">
                    “Build a <span className="hl hl-warn px-0.5">modern</span> <span className="hl hl-ok px-0.5">website for my bakery</span>, and we need it <span className="hl hl-warn px-0.5">soon</span>.”
                  </p>
                  <figcaption className="mt-3 flex flex-wrap gap-2 text-xs font-semibold">
                    <span className="rounded-full bg-ok-bg px-2.5 py-1 text-ok">Confirmed: website, bakery</span>
                    <span className="rounded-full bg-warn-bg px-2.5 py-1 text-warn">Unclear: “modern”, “soon”</span>
                    <span className="rounded-full bg-gap-bg px-2.5 py-1 text-gap">Missing: budget, pages</span>
                  </figcaption>
                </figure>
              </div>

              <section aria-labelledby="input-h" className="rise rise-2 rounded-2xl border border-line bg-sheet p-5 shadow-[0_18px_40px_-24px_rgb(22_32_43/0.45)]">
                <h2 id="input-h" className="font-display text-xl font-semibold">Paste the client&apos;s request</h2>
                <label htmlFor="request" className="mt-1 block text-sm text-muted">
                  One message from chat, email or a form. The wording is kept exactly as written.
                </label>
                <textarea
                  id="request"
                  value={input}
                  maxLength={MAX_CHARS}
                  onChange={(e) => setInput(e.target.value)}
                  rows={9}
                  placeholder="For example: Build a modern website quickly"
                  className="mt-3 w-full resize-y rounded-xl border border-line bg-white p-3.5 text-base leading-relaxed placeholder:text-[#8a929b] focus:border-brand"
                />
                <div className="mt-1 text-right text-xs tabular-nums text-muted">{input.length} / {MAX_CHARS}</div>

                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <label className="text-sm text-muted" htmlFor="ptype">Project type</label>
                  <select
                    id="ptype"
                    value={typeChoice}
                    onChange={(e) => setTypeChoice(e.target.value as "auto" | ProjectType)}
                    className="cursor-pointer rounded-lg border border-line bg-white px-2.5 py-2 text-sm"
                  >
                    <option value="auto">Detect automatically</option>
                    {PROJECT_TYPES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                  </select>
                  <span className="flex items-center gap-2">
                    <label className="text-sm text-muted" htmlFor="senton">Request sent on</label>
                    <input
                      id="senton"
                      type="date"
                      value={sentOn}
                      onChange={(e) => setSentOn(e.target.value)}
                      className="cursor-pointer rounded-lg border border-line bg-white px-2.5 py-1.5 text-sm"
                    />
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted">Used only to work out dates like “next Friday”.</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" disabled={!input.trim()} onClick={() => run(input, typeChoice)} className={`${BTN_DARK} cursor-pointer`}>
                    Review request
                  </button>
                  <button type="button" onClick={() => { setInput(""); setReview(null); }} className={`${BTN_LIGHT} cursor-pointer`}>
                    Clear
                  </button>
                </div>

                <div className="mt-5 border-t border-line pt-4">
                  <p className="text-sm font-medium text-muted">No request to hand? Try an example:</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {SAMPLES.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => loadSample(s.id)}
                        className="btn cursor-pointer rounded-full border border-line bg-paper px-3.5 py-1.5 text-sm hover:border-brand hover:bg-white"
                      >
                        {s.title}
                      </button>
                    ))}
                  </div>
                </div>
              </section>
            </div>

            <section aria-label="How it works" className="mt-12 grid gap-4 md:grid-cols-3">
              {STEPS.map((s, k) => (
                <div key={s.n} className={`rise rise-${k + 2} rounded-xl border border-line bg-sheet/80 p-5`}>
                  <p className="font-display text-3xl font-semibold text-brand/40">{s.n}</p>
                  <h3 className="mt-1 font-display text-lg font-semibold">{s.t}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted">{s.d}</p>
                </div>
              ))}
            </section>
          </>
        )}

        {!editing && review && c && (
          <div className="pop">
            <div className="mb-5 flex flex-wrap items-center gap-3">
              <button type="button" onClick={() => setEditing(true)} className={`${BTN_LIGHT} cursor-pointer`}>
                ← Edit request
              </button>
              <label htmlFor="ptype2" className="text-sm text-muted">Project type</label>
              <select
                id="ptype2"
                value={typeChoice}
                onChange={(e) => { const v = e.target.value as "auto" | ProjectType; setTypeChoice(v); run(review.text, v); }}
                className="cursor-pointer rounded-lg border border-line bg-white px-2.5 py-2 text-sm"
              >
                <option value="auto">Detected: {typeLabel}</option>
                {PROJECT_TYPES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
              </select>
              <span className="text-xs text-muted">Changing it changes which decisions are checked.</span>
              <span className="flex items-center gap-2">
                <label htmlFor="senton2" className="text-sm text-muted">Request sent on</label>
                <input
                  id="senton2"
                  type="date"
                  value={sentOn}
                  onChange={(e) => { setSentOn(e.target.value); run(review.text, typeChoice, e.target.value); }}
                  className="cursor-pointer rounded-lg border border-line bg-white px-2.5 py-1.5 text-sm"
                />
              </span>
            </div>

            <dl className="mb-5 grid grid-cols-3 gap-3" aria-label="Summary">
              {([
                ["Confirmed", c.Confirmed, "text-ok", "border-t-ok-line"],
                ["Unclear", c.Unclear, "text-warn", "border-t-warn-line"],
                ["Missing", c.Missing, "text-gap", "border-t-gap"],
              ] as const).map(([name, n, tone, rule]) => (
                <div key={name} className={`rounded-xl border border-line border-t-4 bg-sheet px-4 py-3 ${rule}`}>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-muted">{name}</dt>
                  <dd className={`font-display text-3xl font-semibold tabular-nums ${tone}`}>{n}</dd>
                </div>
              ))}
            </dl>

            <div className="grid gap-5 lg:grid-cols-2">
              {/* Original request */}
              <section aria-labelledby="orig-h" className="rounded-2xl border border-line bg-sheet p-5 lg:sticky lg:top-4 lg:self-start">
                <h2 id="orig-h" className="font-display text-xl font-semibold">Original request</h2>
                <p className="mt-1 text-xs text-muted">
                  <span className="rounded-sm bg-ok-bg px-1 shadow-[inset_0_-2px_0_var(--color-ok-line)]">Solid underline</span> = Confirmed.{" "}
                  <span className="rounded-sm bg-warn-bg px-1 shadow-[inset_0_-2px_0_var(--color-warn-line)]">Dashed underline</span> = Unclear. Click a highlight to see why.
                </p>
                <p className="mt-4 max-h-[60vh] overflow-auto whitespace-pre-wrap break-words rounded-xl bg-white p-4 font-display text-[1.05rem] leading-[1.9]" data-testid="original">
                  {segs.map((g) => {
                    const chunk = review.text.slice(g.s, g.e);
                    if (!g.cover.length) return <span key={g.s}>{chunk}</span>;
                    const top = g.cover.find((i) => i.id === selected) ?? g.cover.find((i) => i.label === "Unclear") ?? g.cover[0];
                    const isSel = g.cover.some((i) => i.id === selected);
                    return (
                      <mark
                        key={g.s}
                        data-items={g.cover.map((i) => i.id).join(" ")}
                        onClick={() => { setSelected(top.id); setTab("review"); }}
                        className={`cursor-pointer rounded-sm px-0.5 text-ink transition-colors ${MARK[top.label as "Confirmed" | "Unclear"]} ${isSel ? "outline outline-2 outline-offset-1 outline-brand" : ""}`}
                      >
                        {chunk}
                      </mark>
                    );
                  })}
                </p>
              </section>

              {/* Results */}
              <section aria-label="Results" className="rounded-2xl border border-line bg-sheet p-5">
                <div role="tablist" aria-label="Result views" className="mb-4 flex flex-wrap gap-1 border-b border-line">
                  {TABS.map((t) => (
                    <button
                      key={t.id}
                      role="tab"
                      type="button"
                      id={`tab-${t.id}`}
                      aria-selected={tab === t.id}
                      aria-controls={`panel-${t.id}`}
                      onClick={() => setTab(t.id)}
                      className={`-mb-px cursor-pointer border-b-2 px-3.5 py-2 text-sm font-semibold transition-colors ${tab === t.id ? "border-brand text-brand" : "border-transparent text-muted hover:text-ink"}`}
                    >
                      {t.label}
                      {t.id === "questions" && ` (${review.questions.length})`}
                    </button>
                  ))}
                </div>

                {tab === "review" && (
                  <div role="tabpanel" id="panel-review" aria-labelledby="tab-review">
                    <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Filter points">
                      {(["All", "Confirmed", "Unclear", "Missing"] as Filter[]).map((f) => (
                        <button
                          key={f}
                          type="button"
                          aria-pressed={filter === f}
                          onClick={() => setFilter(f)}
                          className={`btn cursor-pointer rounded-full border px-3.5 py-1 text-sm ${filter === f ? "border-brand bg-brand text-white" : "border-line bg-paper hover:border-brand hover:bg-white"}`}
                        >
                          {f}{" "}
                          <span className="tabular-nums opacity-80">{f === "All" ? review.items.length : c[f]}</span>
                        </button>
                      ))}
                    </div>
                    <ul className="space-y-2.5">
                      {shown.map((i) => (
                        <li key={i.id}>
                          <button
                            type="button"
                            onClick={() => select(i)}
                            aria-pressed={selected === i.id}
                            className={`card-lift w-full cursor-pointer rounded-lg border border-l-4 bg-white p-3.5 text-left ${RULE[i.label]} ${selected === i.id ? "border-brand ring-2 ring-brand/30" : "border-line"}`}
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${BADGE[i.label]}`}>{i.label}</span>
                              <span className="text-xs text-muted">{i.category}</span>
                            </div>
                            <p className="mt-1.5 font-semibold leading-snug">{i.statement}</p>
                            {i.quote ? (
                              <blockquote className="font-display mt-1.5 border-l-2 border-line pl-3 text-[0.95rem] italic text-[#37424e]">
                                &ldquo;{i.quote.text}&rdquo;
                              </blockquote>
                            ) : (
                              <p className="mt-1.5 text-sm italic text-muted">Not in the request.</p>
                            )}
                            <p className="mt-1.5 text-sm text-muted">{i.label === "Missing" ? "Why it matters: " : "Why: "}{i.reason}</p>
                          </button>
                        </li>
                      ))}
                      {!shown.length && <li className="text-sm text-muted">Nothing in this group.</li>}
                    </ul>
                  </div>
                )}

                {tab !== "review" && (
                  <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
                    {tab === "brief" && (
                      <label className="mb-2 flex items-center gap-2 text-sm text-muted">
                        <input
                          type="checkbox"
                          id="with-quotes"
                          name="with-quotes"
                          className="h-4 w-4 cursor-pointer accent-[#1f3a5f]"
                          checked={withQuotes}
                          onChange={(e) => {
                            setWithQuotes(e.target.checked);
                            if (!edited.brief) setTexts((t) => ({ ...t, brief: buildBrief(review, e.target.checked) }));
                          }}
                        />
                        Show the client&apos;s words next to each point
                        {edited.brief && <span className="text-xs text-muted">(applies after you reset your edits)</span>}
                      </label>
                    )}
                    <p className="mb-2 text-sm text-muted">
                      {tab === "brief" && "Built only from confirmed points. Everything else says “To be confirmed”. You can edit the text."}
                      {tab === "checklist" && "What the client confirmed, and what still needs an answer. You can edit the text."}
                      {tab === "questions" && "Most important first. You can edit the text, then copy it to the client."}
                    </p>
                    <textarea
                      aria-label={`${tab} text (editable)`}
                      value={texts[tab]}
                      onChange={(e) => { setTexts((t) => ({ ...t, [tab]: e.target.value })); setEdited((x) => ({ ...x, [tab]: true })); }}
                      rows={20}
                      className="w-full resize-y rounded-xl border border-line bg-white p-4 font-mono text-[13px] leading-relaxed focus:border-brand"
                    />
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button type="button" onClick={() => copy(texts[tab], tab === "brief" ? "Brief" : tab === "checklist" ? "Checklist" : "Questions")}
                        className={`${BTN_DARK} cursor-pointer`}>
                        {tab === "brief" ? "Copy brief" : tab === "checklist" ? "Copy checklist" : "Copy questions"}
                      </button>
                      {tab === "questions" && (
                        <button type="button" onClick={() => copy(buildClientMessage(review), "Message to client")}
                          className="btn cursor-pointer rounded-lg border border-brand bg-sheet px-4 py-2.5 text-sm font-semibold text-brand hover:bg-white">
                          Copy as message to client
                        </button>
                      )}
                      <button type="button" onClick={() => window.print()}
                        className={`${BTN_LIGHT} cursor-pointer`}>
                        Save as PDF
                      </button>
                      <button type="button" onClick={() => download(texts[tab], `${tab}.${tab === "questions" ? "txt" : "md"}`)}
                        className={`${BTN_LIGHT} cursor-pointer`}>
                        Download text
                      </button>
                      <button type="button" onClick={() => regenerate(tab)} disabled={!edited[tab]}
                        className={`${BTN_LIGHT} cursor-pointer`}>
                        Reset my edits
                      </button>
                    </div>
                  </div>
                )}
              </section>
            </div>
          </div>
        )}
      </main>

      <footer className="mx-auto max-w-6xl border-t border-line px-4 py-6 text-xs leading-relaxed text-muted print:hidden">
        BriefReady reads only the words you paste and checks every quotation against them. It can miss unusual phrasing, so read each point before you send anything. English requests work best.
      </footer>

      <div aria-live="polite" role="status" className="pointer-events-none fixed bottom-5 left-1/2 -translate-x-1/2">
        {toast && <div className="pop rounded-lg bg-ink px-4 py-2.5 text-sm font-medium text-white shadow-xl">{toast}</div>}
      </div>
    </div>
  );
}
