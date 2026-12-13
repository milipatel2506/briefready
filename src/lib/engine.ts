// BriefReady review engine.
//
// Pipeline: extract candidates (rules) -> merge vague wording -> verify every quote -> demote negated or
// conditional points -> compare against the decision checklist -> prioritised questions.
// Nothing here calls the network. Every Confirmed or Unclear point carries a quote that is checked
// against the original text, so no point can be presented as a fact without the client's own words.

import {
  APP_PLATFORMS, DECISIONS, DELIVERABLES, FEATURES, LANGUAGES, TOOLS, TO_VERB_KEYS, VAGUE,
  type Section, type ProjectType,
} from "./lexicon";

export type { ProjectType } from "./lexicon";

export type Label = "Confirmed" | "Unclear" | "Missing";
export type Category =
  | "Deliverable" | "Page" | "Feature" | "Constraint" | "Date" | "Budget" | "Responsibility" | "Wording" | "Decision";

export interface Span { start: number; end: number; text: string }

export interface Item {
  id: string;
  label: Label;
  category: Category;
  /** Short plain-language description of the point. */
  statement: string;
  /** The stated value, for use in the brief (for example “Menu”). */
  value?: string;
  /** The client's own words. Present on every Confirmed and Unclear point. */
  quote?: Span;
  reason: string;
  /** Decision this point answers (Confirmed) or leaves open (Unclear, Missing). */
  key?: string;
  priority?: 1 | 2 | 3;
  /** Decisions that a Confirmed point settles. */
  settles?: string[];
  section?: Section;
  role?: "client" | "builder";
  /** Question template; {term} is replaced by the client's wording. */
  question?: string;
}

export interface Question {
  key: string;
  text: string;
  priority: 1 | 2 | 3;
  why: string;
  quotes: string[];
}

export interface Review {
  text: string;
  projectType: ProjectType;
  typeDetected: boolean;
  items: Item[];
  questions: Question[];
  /** Points whose quote failed verification and were dropped (should always be 0 for the rules engine). */
  rejected: number;
}

// ---------------------------------------------------------------- quote verification

/** Normalise spaces, case and curly quotation marks so line breaks and typography do not break a match. */
export function norm(s: string): string {
  return s
    .replace(/[‘’‛′]/g, "'")
    .replace(/[“”„″]/g, '"')
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** True only if the span lies inside the text and its words match the original at that position. */
export function verifyQuote(text: string, q: Span | undefined): boolean {
  if (!q) return false;
  if (!Number.isInteger(q.start) || !Number.isInteger(q.end)) return false;
  if (q.start < 0 || q.end > text.length || q.start >= q.end) return false;
  const original = norm(text.slice(q.start, q.end));
  return original.length > 0 && original === norm(q.text);
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Find a quotation in the text (for suggestions that arrive without a position). Returns null if absent. */
export function findQuote(text: string, quote: string): Span | null {
  const q = quote.trim();
  if (!q) return null;
  const pattern = esc(q)
    .replace(/\s+/g, "\\s+")
    .replace(/['‘’]/g, "['‘’]")
    .replace(/["“”]/g, '["“”]');
  const m = new RegExp(pattern, "i").exec(text);
  if (!m) return null;
  const span = { start: m.index, end: m.index + m[0].length, text: m[0] };
  return verifyQuote(text, span) ? span : null;
}

// ---------------------------------------------------------------- small helpers

const NUMW = "\\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty";
const MONTHS =
  "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
const WORD = "[\\w'’&-]+";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const alt = (parts: string[]) => [...parts].sort((a, b) => b.length - a.length).join("|");
const termToRe = (t: string) => esc(t).replace(/ /g, "[\\s-]+");

function tighten(text: string, s: number, e: number): [number, number] {
  while (e > s && /[\s,.;:!?)\]"'”’]/.test(text[e - 1])) e--;
  while (s < e && /\s/.test(text[s])) s++;
  return [s, e];
}

const CLAUSE_CUT =
  /,\s*(?:but|so|because|while|although|though)\b|\s+(?:and|but|so|while|because)\s+(?:I|we|you|they|it|he|she)\b|,\s*(?:I|we|you|they)\b/i;

/** End of a clause that starts at `start` and would run to `end`, cut before a new subject. */
function clauseEnd(text: string, start: number, end: number): number {
  const seg = text.slice(start, end);
  const m = CLAUSE_CUT.exec(seg);
  return m && m.index > 3 ? start + m.index : end;
}

function sentenceStart(text: string, idx: number): number {
  let s = 0;
  const re = /[.!?]\s|\n/g;
  let m: RegExpExecArray | null;
  const head = text.slice(0, idx);
  while ((m = re.exec(head)) !== null) s = m.index + m[0].length;
  return s;
}

const CUE_BEFORE =
  /\b(?:not|never|without|maybe|might|perhaps|possibly|if|optional|optionally|unless|instead of|rather than|ideally|preferably|hopefully|nice to have|would be nice|no need(?: for| to)?|do not|don['’]?t|doesn['’]?t|won['’]?t|wouldn['’]?t|can['’]?t|cannot|isn['’]?t|aren['’]?t|shouldn['’]?t|needn['’]?t|didn['’]?t|no|none|neither|nor)\b/i;
const CUE_AFTER =
  /^\s*(?:,\s*)?(?:but\s+)?(?:only\s+)?(?:if\s+(?:possible|needed|budget|time|there)|optional|not\s+(?:required|needed|necessary|a\s+priority)|maybe|later|eventually|in\s+the\s+future|in\s+phase\s+2)/i;

function cueAround(text: string, q: Span): string | null {
  const s = sentenceStart(text, q.start);
  let win = text.slice(s, q.start);
  const contrast = [...win.matchAll(/\b(?:but|however|although|though|except|apart from|aside from|whereas)\b/gi)];
  if (contrast.length) {
    const last = contrast[contrast.length - 1];
    win = win.slice(last.index! + last[0].length);
  }
  win = win
    .replace(/\bno\s+(?:later|more|less|earlier|sooner)\s+than\b/gi, " ")
    .replace(/\bnot\s+(?:only|just)\b/gi, " ");
  const before = CUE_BEFORE.exec(win);
  if (before) return before[0];
  const after = CUE_AFTER.exec(text.slice(q.end, q.end + 40));
  if (after) return after[0].replace(/^[\s,]+/, "").trim();
  return null;
}

function settlesFromAct(act: string): string[] {
  const out: string[] = [];
  if (/\b(text|copy|content|write|writing|wording|descriptions?|articles?|captions?)\b/i.test(act)) out.push("content");
  if (/\b(photos?|images?|pictures?|logos?|graphics|icons|assets|brand|footage|videos?|artwork)\b/i.test(act)) out.push("media");
  if (/\b(script|footage|voice|voice-?over|music|audio)\b/i.test(act)) out.push("materials");
  if (/\b(domain|hosting|server)\b/i.test(act)) out.push("hosting");
  if (/\b(update|maintain|maintenance|manage)\b/i.test(act)) out.push("maintenance");
  if (/\b(logo|colou?rs?|branding|brand)\b/i.test(act)) out.push("design");
  return out;
}

// ---------------------------------------------------------------- the review

type Cand = Omit<Item, "id"> & { force?: boolean };

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

export function formatDay(d: Date): string {
  return d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).replace(",", "");
}

/** Works out what a relative phrase probably means, given the day the request was sent. */
export function resolveRelative(phrase: string, base: Date): Date | null {
  const p = phrase.toLowerCase().replace(/^by\s+/, "").replace(/\s+/g, " ").trim();
  const at = (n: number) => new Date(base.getFullYear(), base.getMonth(), base.getDate() + n);
  if (p === "tomorrow") return at(1);
  if (p === "tonight") return at(0);
  const wd = /^(?:next )?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)$/.exec(p);
  if (wd) {
    const diff = (WEEKDAYS.indexOf(wd[1]) - base.getDay() + 7) % 7;
    return at(diff === 0 ? 7 : diff);
  }
  if (p === "next week") return at((8 - base.getDay()) % 7 || 7);
  if (/^end of (?:the )?week$/.test(p)) return at((5 - base.getDay() + 7) % 7);
  if (/^end of (?:the )?month$/.test(p)) return new Date(base.getFullYear(), base.getMonth() + 1, 0);
  if (/^end of (?:the )?year$/.test(p)) return new Date(base.getFullYear(), 11, 31);
  if (p === "next month") return new Date(base.getFullYear(), base.getMonth() + 1, 1);
  return null;
}

export function reviewRequest(rawText: string, forcedType?: ProjectType, sentOn?: Date): Review {
  const text = rawText;
  const empty: Review = { text, projectType: forcedType ?? "other", typeDetected: !forcedType, items: [], questions: [], rejected: 0 };
  if (!text.trim()) return empty;

  const cands: Cand[] = [];
  const span = (s: number, e: number): Span => ({ start: s, end: e, text: text.slice(s, e) });
  const free = (s: number, e: number) => !cands.some((c) => c.quote && c.quote.start < e && s < c.quote.end);
  const push = (c: Cand): boolean => {
    if (c.quote && !c.force && !free(c.quote.start, c.quote.end)) return false;
    cands.push(c);
    return true;
  };
  const votes: Record<ProjectType, number> = { website: 0, app: 0, design: 0, writing: 0, video: 0, other: 0 };

  // 1. responsibilities -------------------------------------------------------------
  const VERBS_C =
    "send|provide|supply|give|share|write|prepare|handle|take\\s+care\\s+of|upload|collect|arrange|buy|pay\\s+for|purchase|manage|host|record|shoot|create|get|bring|deliver|review|approve|update|maintain";
  const VERBS_B =
    "design|build|create|develop|make|write|set\\s+up|host|maintain|handle|take\\s+care\\s+of|provide|deliver|code|test|deploy|manage|source|find|choose|select|prepare|record|edit|buy|purchase|arrange|register";
  const OBJ =
    "domain|hosting|server|logo|photos?|images?|pictures?|content|text|copy|descriptions|brand|branding|designs?|mockups?|wireframes?|script|footage|videos?|data|api|source\\s+code|colou?rs?";

  const respRes: { re: RegExp; role: "client" | "builder"; prefix: string }[] = [
    {
      re: new RegExp(
        `(?<![\\w])(?:I|we)(?:\\s+will|\\s+shall|[’']ll|\\s+can|\\s+would|\\s+am\\s+going\\s+to|\\s+are\\s+going\\s+to)\\s+(?:also\\s+|already\\s+)?(?<act>(?:${VERBS_C})\\b[^.;!?\\n]*)`,
        "gi",
      ),
      role: "client", prefix: "Client will ",
    },
    {
      re: new RegExp(
        `(?<![\\w])(?:I|we)(?:\\s+already)?\\s+(?:have|own|got)\\s+(?<act>(?:(?:a|an|the|our|my|some|all)\\s+)?(?:[\\w-]+\\s+){0,2}?(?:${OBJ})\\b[^.;!?\\n]*)`,
        "gi",
      ),
      role: "client", prefix: "Client already has ",
    },
    {
      re: new RegExp(
        `(?<![\\w])you(?:\\s+will|\\s+would|\\s+should|\\s+must|[’']ll|\\s+need\\s+to|\\s+have\\s+to|\\s+are\\s+to)\\s+(?:also\\s+)?(?<act>(?:${VERBS_B})\\b[^.;!?\\n]*)`,
        "gi",
      ),
      role: "builder", prefix: "Builder will ",
    },
  ];
  for (const { re, role, prefix } of respRes) {
    for (const m of text.matchAll(re)) {
      const start = m.index!;
      const actStart = start + m[0].length - m.groups!.act.length;
      let end = clauseEnd(text, start, start + m[0].length);
      [, end] = tighten(text, start, end);
      const act = text.slice(actStart, Math.max(actStart, end)).trim();
      if (!act || end <= actStart) continue;
      push({
        label: "Confirmed", category: "Responsibility", role, value: act, quote: span(start, end),
        statement: prefix + act, reason: "Stated directly by the client.", settles: settlesFromAct(act),
      });
    }
  }

  // 1b. passive responsibilities: “the voice-over will be provided by you”
  const passiveRe = new RegExp(
    "(?<![\\w])(?<subj>[A-Za-z][\\w'’-]*(?:\\s+[\\w'’-]+){0,4})\\s+(?:will|shall|should|must)\\s+be\\s+(?<v>provided|supplied|sent|given|shared|written|prepared|handled|recorded|created|arranged|paid|hosted|managed)\\s+by\\s+(?<who>me|us|the\\s+client|the\\s+customer|you|the\\s+developer|the\\s+designer|the\\s+team|the\\s+agency)\\b",
    "gi",
  );
  for (const m of text.matchAll(passiveRe)) {
    // keep only the last few words of the subject, and nothing before a conjunction
    const toks = [...m.groups!.subj.matchAll(/\S+/g)].map((t) => ({ w: t[0], at: m.index! + t.index! }));
    let from = 0;
    toks.forEach((t, i) => { if (/^(?:and|but|so|that|because|while|or|also|then)$/i.test(t.w)) from = i + 1; });
    const kept = toks.slice(Math.max(from, toks.length - 4));
    if (!kept.length) continue;
    const start = kept[0].at;
    const [s, e] = tighten(text, start, m.index! + m[0].length);
    const subject = text.slice(start, kept[kept.length - 1].at + kept[kept.length - 1].w.length);
    const client = /^(?:me|us|the\s+client|the\s+customer)$/i.test(m.groups!.who);
    push({
      label: "Confirmed", category: "Responsibility", role: client ? "client" : "builder", value: subject, quote: span(s, e),
      statement: `${client ? "Client" : "Builder"} provides: ${subject}`, reason: "Stated directly by the client.",
      settles: settlesFromAct(subject),
    });
  }

  // 2. page count -------------------------------------------------------------------
  for (const m of text.matchAll(new RegExp(`(?<![\\w-])((?:${NUMW})(?:\\s*-\\s*|\\s+)(?:static\\s+|separate\\s+)?pages?)\\b`, "gi"))) {
    const [s, e] = tighten(text, m.index!, m.index! + m[0].length);
    push({
      label: "Confirmed", category: "Page", value: m[1], quote: span(s, e), statement: `Page count: ${m[1]}`,
      reason: "A number of pages is stated.", settles: ["pagelist"], key: "pagelist",
    });
  }
  for (const m of text.matchAll(/(?<![\w-])(?:single|one)[- ]page\b|(?<![\w-])one[- ]pager\b/gi)) {
    const [s, e] = tighten(text, m.index!, m.index! + m[0].length);
    push({
      label: "Confirmed", category: "Page", value: "Single page", quote: span(s, e), statement: "Page count: single page",
      reason: "A single page is stated.", settles: ["pagelist"], key: "pagelist",
    });
  }

  // 3. deliverables -----------------------------------------------------------------
  const STOP_TAIL = new Set([
    "and", "with", "that", "which", "where", "who", "so", "but", "in", "on", "by", "from", "using", "as", "it", "is", "are",
    "should", "must", "will", "needs", "need", "to", "for", "about", "of", "asap", "quickly", "soon", "please", "too", "also",
    "then", "when", "because", "if",
  ]);
  for (const [type, terms] of Object.entries(DELIVERABLES) as [Exclude<ProjectType, "other">, string[]][]) {
    const re = new RegExp(`(?<![\\w-])(?:${alt(terms.map(termToRe))})s?(?![\\w-])`, "gi");
    for (const m of text.matchAll(re)) {
      const start = m.index!;
      let end = start + m[0].length;
      const tail = /^\s+(?:for|about)\s+(?:(?:my|our|the|a|an|your|his|her|their)\s+)?/i.exec(text.slice(end));
      if (tail) {
        const wordsStart = end + tail[0].length;
        let last = -1;
        let count = 0;
        for (const w of text.slice(wordsStart, wordsStart + 60).matchAll(new RegExp(`\\s*(${WORD})`, "g"))) {
          // words must be contiguous: stop at punctuation that is not part of a word
          const gap = text.slice(wordsStart + (last < 0 ? 0 : last), wordsStart + w.index!);
          if (last >= 0 && gap.trim() !== "") break;
          if (STOP_TAIL.has(w[1].toLowerCase()) || count >= 3) break;
          last = w.index! + w[0].length;
          count++;
        }
        if (last > 0) end = wordsStart + last;
      }
      const [s, e] = tighten(text, start, end);
      const value = cap(text.slice(s, e));
      if (push({
        label: "Confirmed", category: "Deliverable", value, quote: span(s, e), statement: `Deliverable: ${text.slice(s, e)}`,
        reason: "Named by the client as the thing to be delivered.", settles: ["deliverable"], key: "deliverable",
      })) votes[type]++;
    }
  }

  // 4. named pages ------------------------------------------------------------------
  const PAGE_FORBID = new Set([
    "and", "or", "with", "for", "to", "of", "that", "which", "is", "are", "be", "need", "needs", "want", "wants", "have", "has",
    "make", "build", "create", "add", "include", "plus", "also", "few", "several", "many", "some", "more", "new", "other", "extra",
    "additional", "separate", "each", "every", "all", "this", "these", "those", "one", "single", "two", "three", "four", "five",
    "six", "seven", "eight", "nine", "ten", "web", "landing", "same", "next", "last", "whole", "entire", "full", "long", "short",
    "blank", "in", "on", "at", "it", "its", "your", "their", "his", "her", "any", "no", "per", "another", "website", "site", "app",
    "mobile", "the", "a", "an", "my", "our",
  ]);
  // 4a. a written list of pages: “5 pages: home, shop, about, contact and FAQ”
  const listRe = /(?<![\w'’-])pages?\s*(?::|\s+like|\s+such\s+as|\s+including|\s+includes?|\s+are)\s*(?<list>[^.;!?\n]+)/gi;
  for (const m of text.matchAll(listRe)) {
    const list = m.groups!.list;
    const listStart = m.index! + m[0].length - list.length;
    const found: { s: number; e: number; name: string }[] = [];
    let valid = true;
    for (const part of list.matchAll(/[^,&/]+/g)) {
      let at = listStart + part.index!;
      for (const piece of part[0].split(/(\s+and\s+)/i)) {
        const here = at;
        at += piece.length;
        if (/^\s+and\s+$/i.test(piece)) continue;
        const lead = /^\s*(?:(?:a|an|the|our|my)\s+)?/i.exec(piece)![0].length;
        const name = piece.slice(lead).trim();
        if (!name) continue;
        const words = name.split(/\s+/);
        if (words.length > 3 || !/^[A-Za-z][A-Za-z' -]*$/.test(name) || PAGE_FORBID.has(words[0].toLowerCase()) || /^etc$/i.test(name)) {
          valid = false;
          break;
        }
        const s = here + lead + (piece.slice(lead).length - piece.slice(lead).trimStart().length);
        found.push({ s, e: s + name.length, name });
      }
      if (!valid) break;
    }
    if (!valid || found.length < 2 || found.length > 12) continue;
    for (const f of found) {
      push({
        label: "Confirmed", category: "Page", value: cap(f.name), quote: span(f.s, f.e), statement: `Page: ${cap(f.name)}`,
        reason: "A page is named by the client.",
      });
    }
  }

  const pageRe = new RegExp(`(?<![\\w'’-])((?:(?:a|an|the|our|my)\\s+)?(?:${WORD}\\s+)?${WORD})\\s+pages?\\b`, "gi");
  for (const m of text.matchAll(pageRe)) {
    const full = m[1];
    const base = m.index!;
    const toks = [...full.matchAll(/\S+/g)].map((t) => ({ w: t[0], at: base + t.index! }));
    let i = 0;
    if (/^(?:a|an|the|our|my)$/i.test(toks[0].w)) i = 1;
    let names = toks.slice(i);
    if (names.length === 2 && PAGE_FORBID.has(names[0].w.toLowerCase())) names = names.slice(1);
    if (!names.length || names.some((n) => PAGE_FORBID.has(n.w.toLowerCase()))) continue;
    const keepArticle = i === 1 && names[0].at === toks[1].at;
    const start = keepArticle ? toks[0].at : names[0].at;
    const [s, e] = tighten(text, start, m.index! + m[0].length);
    const name = names.map((n) => n.w).join(" ");
    push({
      label: "Confirmed", category: "Page", value: cap(name), quote: span(s, e), statement: `Page: ${cap(name)}`,
      reason: "A page is named by the client.",
    });
  }

  // 5. features ---------------------------------------------------------------------
  for (const f of FEATURES) {
    const re = new RegExp(`(?<![\\w-])(?:(?:a|an|the|some)\\s+)?(?:${f.re})(?![\\w-])`, "gi");
    for (const m of text.matchAll(re)) {
      const [s, e] = tighten(text, m.index!, m.index! + m[0].length);
      push({
        label: "Confirmed", category: "Feature", value: f.name, quote: span(s, e), statement: `Feature: ${f.name}`,
        reason: "A feature is named by the client.", settles: f.settles,
      });
    }
  }
  for (const m of text.matchAll(
    /(?<![\w-])(?:users?|members?|customers?|visitors?|clients?|people|students|staff|admins?|patients|employees|they)\s+(?:can|should\s+be\s+able\s+to|must\s+be\s+able\s+to|will\s+be\s+able\s+to)\s+[^.;!?\n]*/gi,
  )) {
    const [s, end] = tighten(text, m.index!, clauseEnd(text, m.index!, m.index! + m[0].length));
    const q = text.slice(s, end);
    push({
      label: "Confirmed", category: "Feature", value: q, quote: span(s, end), statement: `Feature: ${q}`,
      reason: "Describes what users must be able to do.",
      settles: /\b(log\s?in|sign\s?up|register|account)\b/i.test(q) ? ["accounts"] : undefined,
    });
  }

  // 6. dates ------------------------------------------------------------------------
  const DEADLINE_PREFIX =
    "(?:by|before|until|till|due(?:\\s+on)?|no\\s+later\\s+than|deadline(?:\\s+is|\\s+of)?|launch(?:ing)?(?:\\s+on|\\s+by)?|ready\\s+by|live\\s+by|deliver(?:ed)?\\s+by|finish(?:ed)?\\s+by|complete(?:d)?\\s+by)";
  const dateRe = new RegExp(
    `(?<![\\w-])(?<pre>${DEADLINE_PREFIX}\\s+|on\\s+)?(?<d>(?:\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?(?:${MONTHS})\\b(?:,?\\s+\\d{4})?)|(?:(?:${MONTHS})\\b\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?\\b(?:,?\\s+\\d{4})?)|\\d{4}-\\d{2}-\\d{2}|\\d{1,2}[/.-]\\d{1,2}[/.-]\\d{2,4})`,
    "gi",
  );
  for (const m of text.matchAll(dateRe)) {
    const [s, e] = tighten(text, m.index!, m.index! + m[0].length);
    const q = text.slice(s, e);
    const deadline = !!m.groups!.pre && !/^on\s+$/i.test(m.groups!.pre);
    if (deadline) {
      push({
        label: "Confirmed", category: "Date", value: q, quote: span(s, e), statement: `Deadline: ${q}`,
        reason: "A deadline date is stated.", settles: ["deadline"], key: "deadline",
      });
    } else {
      push({
        label: "Unclear", category: "Date", quote: span(s, e), statement: `A date appears: “${q}”`,
        reason: "A date is mentioned, but the request does not say what it is for.", key: "deadline", priority: 1,
        question: "What is {term} for: is it the deadline, a launch date or something else?",
      });
    }
  }
  const durRe = new RegExp(
    `(?<![\\w-])(?<pre>(?:within|in|inside|under|over|for|takes?|taking|of)\\s+)?(?<n>(?:${NUMW})(?:\\s*(?:-|to)\\s*(?:${NUMW}))?)\\s*(?<u>day|week|month)s?\\b`,
    "gi",
  );
  for (const m of text.matchAll(durRe)) {
    const [s, e] = tighten(text, m.index!, m.index! + m[0].length);
    const q = text.slice(s, e);
    const pre = (m.groups!.pre ?? "").trim().toLowerCase();
    if (["within", "in", "inside", "under"].includes(pre)) {
      push({
        label: "Confirmed", category: "Date", value: q, quote: span(s, e), statement: `Time allowed: ${q}`,
        reason: "A time limit is stated. The start date is not given.", settles: ["deadline"], key: "deadline",
      });
    } else {
      push({
        label: "Unclear", category: "Date", quote: span(s, e), statement: `A duration appears: “${q}”`,
        reason: "A duration is mentioned, but the request does not say what it refers to.", key: "deadline", priority: 1,
        question: "What does {term} refer to: the whole project, or something else?",
      });
    }
  }
  const relRe =
    /(?<![\w-])(?:tomorrow|tonight|this\s+(?:week|weekend|month)|next\s+(?:week|month|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|end\s+of\s+(?:the\s+)?(?:week|month|year)|(?:by\s+)?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday))\b/gi;
  for (const m of text.matchAll(relRe)) {
    const [s, e] = tighten(text, m.index!, m.index! + m[0].length);
    const phrase = text.slice(s, e);
    const guess = sentOn && !Number.isNaN(sentOn.getTime()) ? resolveRelative(phrase, sentOn) : null;
    const nextNote = /^next\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)$/i.test(phrase.trim())
      ? " “Next” can also mean the one after that, so this needs a check."
      : "";
    push({
      label: "Unclear", category: "Date", quote: span(s, e), statement: `Relative date: “${phrase}”`,
      reason: guess
        ? `A relative date depends on when the request was written. If it was sent on ${formatDay(sentOn!)}, this probably means ${formatDay(guess)}.${nextNote} It stays unclear until the client confirms it.`
        : "A relative date depends on when the request was written, so the exact date is not known.",
      key: "deadline", priority: 1,
      question: guess
        ? `By what exact date must it be finished? You wrote {term}. If it was sent on ${formatDay(sentOn!)}, we read that as ${formatDay(guess)}. Is that right?`
        : "By what exact date must it be finished? You wrote {term}.",
    });
  }

  // 7. budget -----------------------------------------------------------------------
  const CUR = "(?:₹|rs\\.?|inr|\\$|usd|€|eur|£|gbp)";
  const AMT = "\\d[\\d,]*(?:\\.\\d+)?\\s*(?:k|lakhs?|lacs?|crore|cr|million)?";
  const budgetRe = new RegExp(
    `(?<![\\w.])(?<q>(?:around|about|approximately|approx\\.?|roughly|nearly|almost|up\\s+to|max(?:imum)?(?:\\s+of)?|under|below|at\\s+least|min(?:imum)?(?:\\s+of)?|~)\\s*)?(?<a>${CUR}\\s?${AMT}|${AMT}\\s?(?:${CUR}|dollars?|euros?|rupees?|pounds?))(?![a-z])`,
    "gi",
  );
  for (const m of text.matchAll(budgetRe)) {
    const [s, e] = tighten(text, m.index!, m.index! + m[0].length);
    const q = text.slice(s, e);
    const amount = m.groups!.a.trim();
    const qual = (m.groups!.q ?? "").trim().toLowerCase();
    const sent = text.slice(sentenceStart(text, s), (() => { const r = /[.!?]\s|\n/.exec(text.slice(e)); return r ? e + r.index : text.length; })());
    const hasCue = /\b(budget|pay|paying|spend|afford|offer|price|cost|costs|fee|fees|rate|charge|quote|salary|invest|worth)\b/i.test(sent) || /^(up to|max|maximum|under|below)/.test(qual);
    const approx = /^(around|about|approximately|approx|roughly|nearly|almost|~|at least|min)/.test(qual);
    if (hasCue && !approx) {
      push({
        label: "Confirmed", category: "Budget", value: amount, quote: span(s, e),
        statement: /^(up to|max|maximum|under|below)/.test(qual) ? `Budget ceiling: ${amount}` : `Budget: ${amount}`,
        reason: "An amount is stated as the budget.", settles: ["budget"], key: "budget",
      });
    } else {
      push({
        label: "Unclear", category: "Budget", quote: span(s, e), statement: `Amount mentioned: “${q}”`,
        reason: approx ? "The amount is approximate or open-ended." : "An amount appears, but the request does not say it is the budget.",
        key: "budget", priority: 2, question: "Is {term} the total budget, and is it a fixed amount or an estimate?",
      });
    }
  }

  // 8. platforms, tools, languages --------------------------------------------------
  const detect = (
    re: RegExp, make: (m: RegExpMatchArray, q: string) => Omit<Cand, "quote" | "label" | "reason"> & { reason?: string },
  ) => {
    for (const m of text.matchAll(re)) {
      const [s, e] = tighten(text, m.index!, m.index! + m[0].length);
      const q = text.slice(s, e);
      const c = make(m, q);
      push({ label: "Confirmed", reason: "Stated by the client.", ...c, quote: span(s, e) } as Cand);
    }
  };
  detect(new RegExp(`(?<![\\w-])(?:${alt(APP_PLATFORMS)})(?![\\w-])`, "gi"), (_m, q) => ({
    category: "Constraint", value: q, statement: `Target platform: ${q}`, settles: ["appplatform"], key: "appplatform",
  }));
  detect(new RegExp(`(?<![\\w-])(?:${alt(TOOLS)})(?![\\w.-])`, "gi"), (_m, q) => ({
    category: "Constraint", value: q, statement: `Platform or tool: ${q}`, settles: ["platform"], key: "platform",
  }));
  detect(new RegExp(`(?<![\\w-])(?:(?:in|into)\\s+)?(?:${alt(LANGUAGES)})(?![\\w-])(?=\\s+(?:language|version|text|content)|\\s*[.,;]|\\s*$|\\s+and\\b)`, "gi"), (_m, q) => ({
    category: "Constraint", value: q, statement: `Language: ${q}`,
  }));

  // 9. revisions, acceptance, design input, formats, length, tone, publishing ----------
  detect(
    new RegExp(`(?<![\\w-])(?:${NUMW}|unlimited)\\s+(?:(?:rounds?|sets?)\\s+of\\s+)?(?:revisions?|changes|edits|iterations|amendments|feedback\\s+rounds?)\\b`, "gi"),
    (_m, q) => ({
      category: "Constraint", value: q, statement: `Revisions: ${q}`, settles: ["revisions"], key: "revisions", section: "Acceptance and changes",
    }),
  );
  for (const m of text.matchAll(/(?<![\w-])(?:revisions?|iterations|rounds?\s+of\s+(?:changes|edits|feedback))\b/gi)) {
    const [s, e] = tighten(text, m.index!, m.index! + m[0].length);
    push({
      label: "Unclear", category: "Constraint", quote: span(s, e), statement: `Revisions mentioned: “${text.slice(s, e)}”`,
      reason: "Revisions are mentioned, but not how many.", key: "revisions", priority: 2,
      question: "How many rounds of changes are included? You mentioned {term}.", section: "Acceptance and changes",
    });
  }
  detect(
    /(?<![\w-])(?:definition\s+of\s+done|acceptance\s+criteria|sign[- ]?off|signed[- ]off|final\s+approval|hand[- ]?over|(?:considered|counts\s+as)\s+(?:done|complete|finished))\b[^.;!?\n]*/gi,
    (_m, q) => ({
      category: "Constraint", value: q, statement: `Done when: ${q}`, settles: ["done"], key: "done", section: "Acceptance and changes",
    }),
  );
  detect(
    /(?<![\w-])(?:brand(?:ing)?\s+(?:colou?rs?|guidelines?|kit|assets?)|colou?r\s+(?:scheme|palette)|style\s+guide|mood\s?board|references?|inspiration|logo|wireframes?|mockups?|figma\s+(?:file|design)s?)(?![\w-])/gi,
    (_m, q) => ({
      category: "Constraint", value: q, statement: `Design input mentioned: ${q}`, settles: ["design"], key: "design", section: "Look and feel",
    }),
  );
  detect(
    new RegExp(`(?<![\\w-])(?:png|jpe?g|svg|pdf|eps|psd|vector|a[0-6]|\\d{2,4}\\s?[x×]\\s?\\d{2,4}(?:\\s?px)?|print|high[- ]res(?:olution)?)(?![\\w-])`, "gi"),
    (_m, q) => ({ category: "Constraint", value: q, statement: `Format or size: ${q}`, settles: ["formats"], key: "formats" }),
  );
  detect(
    new RegExp(`(?<![\\w-])(?:${NUMW})\\s+(?:initial\\s+)?(?:concepts?|options?|variations?|versions?|drafts?|designs?|proposals?|ideas?)\\b`, "gi"),
    (_m, q) => ({ category: "Constraint", value: q, statement: `Concepts: ${q}`, settles: ["concepts"], key: "concepts", section: "Acceptance and changes" }),
  );
  for (const m of text.matchAll(
    /(?<![\w-])(?<q>(?:around|about|approximately|approx\.?|roughly|~|up\s+to|at\s+least)\s+)?\d[\d,]*(?:\s*-\s*\d[\d,]*)?\s*-?\s*(?:words?|characters?|slides?|minutes?|mins?|seconds?|secs?)\b/gi,
  )) {
    const [s, e] = tighten(text, m.index!, m.index! + m[0].length);
    const q = text.slice(s, e);
    if (m.groups!.q && /^(around|about|approximately|approx|roughly|~)/i.test(m.groups!.q.trim())) {
      push({
        label: "Unclear", category: "Constraint", quote: span(s, e), statement: `Approximate length: “${q}”`,
        reason: "The length is approximate.", key: "length", priority: 1,
        question: "Is {term} a target or a limit, and how much can it vary?",
      });
    } else {
      push({
        label: "Confirmed", category: "Constraint", value: q, quote: span(s, e), statement: `Length: ${q}`,
        reason: "A length is stated.", settles: ["length"], key: "length",
      });
    }
  }
  detect(
    /(?<![\w-])(?:(?:formal|informal|casual|friendly|conversational|humou?rous|serious|authoritative|playful|technical)\s+(?:tone|style|voice|language)|tone\s+(?:of\s+voice\s+)?(?:should\s+be|is|:)?\s*\w+)/gi,
    (_m, q) => ({ category: "Constraint", value: q, statement: `Tone: ${q}`, settles: ["tone"], key: "tone" }),
  );
  detect(
    /(?<![\w-])(?:youtube|instagram|reels?|tiktok|shorts|linkedin|facebook|television|tv|16:9|9:16|1:1|1080p|720p|4k|vertical|horizontal)(?![\w-])/gi,
    (_m, q) => ({ category: "Constraint", value: q, statement: `Platform or format: ${q}`, settles: ["vplatform"], key: "vplatform" }),
  );

  // 10. mentions that do not settle anything (domain, hosting, maintenance) -----------------
  for (const [re, key, label, question] of [
    [/(?<![\w-])(?:domain(?:\s+name)?|hosting|web\s?host|server)(?![\w-])/gi, "hosting", "Domain or hosting", "Who will provide and pay for the domain and hosting? You mentioned {term}."],
    [/(?<![\w-])(?:maintenance|maintain|ongoing\s+support|support\s+after\s+(?:launch|delivery))(?![\w-])/gi, "maintenance", "Maintenance", "Who will maintain it after launch, and for how long? You mentioned {term}."],
  ] as [RegExp, string, string, string][]) {
    for (const m of text.matchAll(re)) {
      const [s, e] = tighten(text, m.index!, m.index! + m[0].length);
      push({
        label: "Unclear", category: "Constraint", quote: span(s, e), statement: `${label} mentioned: “${text.slice(s, e)}”`,
        reason: `${label} is mentioned, but not who provides or pays for it.`, key, priority: 2, question,
        section: "Responsibilities and materials",
      });
    }
  }

  // 11. vague wording ---------------------------------------------------------------
  interface Hit { start: number; end: number; term: string; key: string; priority: 1 | 2 | 3; reason: string; question: string }
  const hits: Hit[] = [];
  for (const m of text.matchAll(/(?<![\w-])(simple|easy|easily|quick|quickly|straightforward|fast)\s+to\s+(\w+)/gi)) {
    const verb = TO_VERB_KEYS.find((g) => g.verbs.test(m[2]));
    const term = m[0];
    hits.push({
      start: m.index!, end: m.index! + m[0].length, term,
      key: verb?.key ?? "quality", priority: verb?.priority ?? 2,
      reason: `“${term}” is not measurable on its own.`,
      question: verb?.question ?? "You wrote {term}. What do you expect in practice (for example how fast, or for how many users)?",
    });
  }
  for (const g of VAGUE) {
    const re = new RegExp(`(?<![\\w-])(?:${alt(g.words)})(?![\\w-])`, "gi");
    for (const m of text.matchAll(re)) {
      const start = m.index!;
      const end = start + m[0].length;
      if (hits.some((h) => h.start < end && start < h.end)) continue;
      hits.push({
        start, end, term: m[0], key: g.key, priority: g.priority,
        reason: g.reason.replace("{term}", m[0]), question: g.question,
      });
    }
  }
  hits.sort((a, b) => a.start - b.start || b.end - b.start - (a.end - a.start));
  for (const h of hits) {
    const overlapped = cands.filter((c) => c.quote && c.label === "Confirmed" && c.quote.start < h.end && h.start < c.quote.end);
    if (overlapped.length) {
      for (const c of overlapped) {
        c.label = "Unclear";
        c.statement = `Not yet confirmed: ${c.statement}`;
        c.reason = h.reason;
        c.key = h.key;
        c.priority = h.priority;
        c.question = h.question;
        c.settles = undefined;
      }
      continue;
    }
    if (cands.some((c) => c.quote && c.label === "Unclear" && c.quote.start < h.end && h.start < c.quote.end)) continue;
    cands.push({
      label: "Unclear", category: "Wording", quote: span(h.start, h.end), statement: `“${text.slice(h.start, h.end)}” is vague`,
      reason: h.reason, key: h.key, priority: h.priority, question: h.question,
    });
  }

  // 12. verify every quote ----------------------------------------------------------
  let rejected = 0;
  const verified = cands.filter((c) => {
    if (c.label === "Missing") return true;
    if (verifyQuote(text, c.quote)) return true;
    rejected++;
    return false;
  });

  // 13. demote negated, optional or conditional points ------------------------------
  for (const c of verified) {
    if (c.label !== "Confirmed" || !c.quote) continue;
    const cue = cueAround(text, c.quote);
    if (!cue) continue;
    c.label = "Unclear";
    c.statement = `Not yet confirmed: ${c.statement}`;
    c.reason = `The wording “${cue}” makes this optional, negated or conditional.`;
    c.key = `confirm:${c.quote.start}`;
    c.priority = 2;
    c.question = `Is {term} definitely required? You wrote “${cue}”, which makes it sound optional or conditional.`;
    c.settles = undefined;
  }

  // 14. project type ----------------------------------------------------------------
  let projectType: ProjectType = forcedType ?? "other";
  const typeDetected = !forcedType;
  if (!forcedType) {
    const ranked = (Object.entries(votes) as [ProjectType, number][]).filter(([t, n]) => t !== "other" && n > 0).sort((a, b) => b[1] - a[1]);
    if (ranked.length) projectType = ranked[0][0];
    else {
      const score: [ProjectType, number][] = [
        ["website", (text.match(/\b(website|web site|site|webpage|landing|wordpress|shopify|domain|hosting|pages?)\b/gi) ?? []).length],
        ["app", (text.match(/\b(app|android|ios|iphone|mobile|software)\b/gi) ?? []).length],
        ["design", (text.match(/\b(logo|poster|flyer|brochure|banner|branding|illustration|design)\b/gi) ?? []).length],
        ["writing", (text.match(/\b(article|blog post|write|writing|copy|essay|ebook)\b/gi) ?? []).length],
        ["video", (text.match(/\b(video|reel|animation|footage|editing)\b/gi) ?? []).length],
      ];
      score.sort((a, b) => b[1] - a[1]);
      if (score[0][1] > 0) projectType = score[0][0];
    }
  }

  // 15. build items with ids and sort -------------------------------------------------
  const placed = verified.filter((c) => c.quote).sort((a, b) => a.quote!.start - b.quote!.start);
  const items: Item[] = placed.map((c, i) => {
    const { force: _force, ...rest } = c;
    void _force;
    return { ...rest, id: `p${i + 1}` };
  });

  // 16. compare with the decision checklist ---------------------------------------------
  const confirmed = items.filter((i) => i.label === "Confirmed");
  const unclearKeys = new Set(items.filter((i) => i.label === "Unclear" && i.key).map((i) => i.key!));
  const settled = (key: string) =>
    confirmed.some((i) => i.settles?.includes(key)) ||
    (key === "featurelist" && confirmed.filter((i) => i.category === "Feature").length >= 3);
  let n = 0;
  for (const d of DECISIONS.filter((d) => d.types.includes(projectType))) {
    if (settled(d.key) || unclearKeys.has(d.key)) continue;
    const onlyNamed = d.key === "pagelist" && confirmed.some((i) => i.category === "Page");
    items.push({
      id: `m${++n}`, label: "Missing", category: "Decision", statement: d.title,
      reason: onlyNamed ? "Only the pages named in the request are confirmed. " + d.why : d.why,
      key: d.key, priority: d.priority, question: d.question, section: d.section as Section,
    });
  }

  return { text, projectType, typeDetected, items, questions: buildQuestions(items), rejected };
}

// ---------------------------------------------------------------- questions

function joinTerms(terms: string[]): string {
  const uniq = terms.filter((t, i) => terms.findIndex((u) => u.toLowerCase() === t.toLowerCase()) === i).map((t) => `“${t}”`);
  if (uniq.length <= 1) return uniq[0] ?? "";
  return uniq.slice(0, -1).join(", ") + " and " + uniq[uniq.length - 1];
}

function buildQuestions(items: Item[]): Question[] {
  const groups = new Map<string, { items: Item[]; order: number }>();
  items.forEach((it, idx) => {
    if (it.label === "Confirmed" || !it.key || !it.question) return;
    const g = groups.get(it.key) ?? { items: [], order: idx };
    g.items.push(it);
    groups.set(it.key, g);
  });
  const out: (Question & { order: number })[] = [];
  for (const [key, g] of groups) {
    const first = g.items[0];
    const quotes = g.items.filter((i) => i.quote).map((i) => i.quote!.text);
    const text = first.question!.replace("{term}", joinTerms(quotes));
    out.push({
      key, text, quotes, why: first.reason,
      priority: Math.min(...g.items.map((i) => i.priority ?? 2)) as 1 | 2 | 3,
      order: g.order,
    });
  }
  return out
    .sort((a, b) => a.priority - b.priority || a.order - b.order)
    .map(({ order: _order, ...q }) => { void _order; return q; });
}
