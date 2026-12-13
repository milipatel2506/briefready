// Turns a Review into the three editable texts: brief, deliverables checklist and client questions.
// The brief and checklist read ONLY Confirmed points. Everything else is printed as "To be confirmed".

import { DECISIONS, SECTIONS, type Decision, type Section } from "./lexicon";
import type { Item, Review } from "./engine";

const DEFAULT_SECTION: Record<Item["category"], Section> = {
  Deliverable: "Deliverables",
  Page: "Pages",
  Feature: "Features",
  Constraint: "Constraints and technical details",
  Date: "Dates and deadline",
  Budget: "Budget",
  Responsibility: "Responsibilities and materials",
  Wording: "Constraints and technical details",
  Decision: "Constraints and technical details",
};

const sectionOf = (i: Item): Section => i.section ?? DEFAULT_SECTION[i.category];

const text = (i: Item) => (["Deliverable", "Page", "Feature"].includes(i.category) ? i.value ?? i.statement : i.statement);

function unsettled(r: Review): Decision[] {
  const confirmed = r.items.filter((i) => i.label === "Confirmed");
  const open = new Set(r.items.filter((i) => i.label !== "Confirmed" && i.key).map((i) => i.key!));
  return DECISIONS.filter((d) => d.types.includes(r.projectType) && open.has(d.key) && !confirmed.some((i) => i.settles?.includes(d.key)));
}

export function buildBrief(r: Review, withQuotes = true): string {
  if (!r.items.length) return "";
  const confirmed = r.items.filter((i) => i.label === "Confirmed");
  const open = unsettled(r);
  const out: string[] = [
    "PROJECT BRIEF (DRAFT)",
    "",
    "Built only from what the client wrote. Anything the client did not state is marked \"To be confirmed\".",
    "",
  ];
  let n = 0;
  for (const sec of SECTIONS) {
    const lines = [
      ...confirmed.filter((i) => sectionOf(i) === sec).map((i) => `- ${text(i)}${withQuotes && i.quote ? `   [“${i.quote.text}”]` : ""}`),
      ...open.filter((d) => d.section === sec).map((d) => `- ${d.title}: To be confirmed`),
    ];
    if (!lines.length) continue;
    out.push(`${++n}. ${sec.toUpperCase()}`, ...lines, "");
  }
  const unclear = r.items.filter((i) => i.label === "Unclear");
  if (unclear.length) {
    out.push(`${++n}. OPEN POINTS (wording that is not yet specific enough)`, ...unclear.map((i) => `- ${i.statement}`), "");
  }
  return out.join("\n").trimEnd() + "\n";
}

function checklistText(i: Item): string {
  if (i.category === "Page") {
    const v = i.value ?? i.statement;
    return /page/i.test(v) ? v : `${v} page`;
  }
  return text(i);
}

export function buildChecklist(r: Review): string {
  if (!r.items.length) return "";
  const confirmed = r.items.filter((i) => i.label === "Confirmed");
  const open = unsettled(r).sort((a, b) => a.priority - b.priority);
  const out: string[] = ["DELIVERABLES CHECKLIST", "", "Confirmed by the client"];
  out.push(...(confirmed.length ? confirmed.map((i) => `- [ ] ${checklistText(i)}`) : ["- (nothing confirmed yet)"]));
  out.push("", "To be confirmed before work starts");
  out.push(...(open.length ? open.map((d) => `- [ ] ${d.title}: To be confirmed`) : ["- (nothing open)"]));
  return out.join("\n") + "\n";
}

const GROUPS: { priority: 1 | 2 | 3; title: string }[] = [
  { priority: 1, title: "Needed before work can start" },
  { priority: 2, title: "Affects cost and timeline" },
  { priority: 3, title: "Good to settle" },
];

export function buildQuestions(r: Review): string {
  if (!r.items.length) return "";
  if (!r.questions.length) return "QUESTIONS FOR THE CLIENT\n\nNo open questions found.\n";
  const out: string[] = ["QUESTIONS FOR THE CLIENT"];
  let n = 0;
  for (const g of GROUPS) {
    const qs = r.questions.filter((q) => q.priority === g.priority);
    if (!qs.length) continue;
    out.push("", g.title);
    for (const q of qs) out.push(`${++n}. ${q.text}`);
  }
  return out.join("\n") + "\n";
}

/** The same questions as a short message the user can paste straight into chat or email. */
export function buildClientMessage(r: Review): string {
  if (!r.questions.length) return "";
  const lines = r.questions.map((q, i) => `${i + 1}. ${q.text}`);
  return `Hi,\n\nThank you for your request. Before I start, could you please answer these questions?\n\n${lines.join("\n")}\n\nThanks!\n`;
}

export function counts(r: Review): { Confirmed: number; Unclear: number; Missing: number } {
  const c = { Confirmed: 0, Unclear: 0, Missing: 0 };
  for (const i of r.items) c[i.label]++;
  return c;
}
