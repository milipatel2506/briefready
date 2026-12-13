import { describe, expect, it } from "vitest";
import { findQuote, formatDay, resolveRelative, reviewRequest, verifyQuote, type Item, type Review } from "./engine";
import { SAMPLES } from "./lexicon";
import { buildBrief, buildChecklist, buildClientMessage, buildQuestions } from "./output";

const sample = (id: string) => SAMPLES.find((s) => s.id === id)!.text;
const quotes = (r: Review, label: Item["label"]) => r.items.filter((i) => i.label === label && i.quote).map((i) => i.quote!.text);
const keys = (r: Review, label: Item["label"]) => r.items.filter((i) => i.label === label).map((i) => i.key);

describe("quote verification", () => {
  const text = "I need a  modern\nwebsite, “fast”.";
  it("accepts a quote that is in the request, ignoring spacing and typography", () => {
    expect(verifyQuote(text, { start: 7, end: 24, text: "a modern website" })).toBe(true);
  });
  it("rejects a fabricated quote", () => {
    expect(verifyQuote(text, { start: 0, end: 10, text: "a blog and a shop" })).toBe(false);
  });
  it("rejects out-of-range or empty spans", () => {
    expect(verifyQuote(text, { start: -1, end: 4, text: "I ne" })).toBe(false);
    expect(verifyQuote(text, { start: 3, end: 3, text: "" })).toBe(false);
    expect(verifyQuote(text, undefined)).toBe(false);
  });
  it("finds a quote by its words, and returns null when the words are absent", () => {
    expect(findQuote(text, "modern website")?.text).toContain("modern");
    expect(findQuote(text, "online shop")).toBeNull();
  });
});

describe("the invariants hold on every sample", () => {
  for (const s of SAMPLES) {
    it(`${s.title}: every Confirmed and Unclear point carries a verified quote`, () => {
      const r = reviewRequest(s.text);
      expect(r.rejected).toBe(0);
      for (const i of r.items) {
        if (i.label === "Missing") expect(i.quote).toBeUndefined();
        else expect(verifyQuote(r.text, i.quote)).toBe(true);
      }
    });
    it(`${s.title}: the brief contains no wording that was only Unclear`, () => {
      const r = reviewRequest(s.text);
      const confirmedPart = buildBrief(r, true).split("OPEN POINTS")[0];
      for (const i of r.items.filter((x) => x.label === "Unclear" && x.category === "Wording")) {
        expect(confirmedPart.toLowerCase()).not.toContain(`[“${i.quote!.text.toLowerCase()}”]`);
      }
    });
  }
});

describe("one-line vague request", () => {
  const r = reviewRequest(sample("vague"));
  it("confirms the deliverable and flags the vague words", () => {
    expect(quotes(r, "Confirmed")).toEqual(["website"]);
    expect(quotes(r, "Unclear").map((q) => q.toLowerCase())).toEqual(expect.arrayContaining(["modern", "quickly"]));
  });
  it("lists the decisions the request does not settle", () => {
    expect(keys(r, "Missing")).toEqual(expect.arrayContaining(["pagelist", "content", "budget", "done", "revisions"]));
    expect(r.projectType).toBe("website");
  });
  it("asks the deadline question once, as a specific question", () => {
    const q = r.questions.filter((x) => x.key === "deadline");
    expect(q).toHaveLength(1);
    expect(q[0].text).toContain("quickly");
    expect(q[0].priority).toBe(1);
  });
});

describe("bakery example (the Round 1 worked example)", () => {
  const r = reviewRequest(sample("bakery"));
  it("matches the worked example in the plan", () => {
    expect(quotes(r, "Confirmed")).toEqual(["website for my bakery", "a menu page", "a contact form", "I'll send the photos"]);
    expect(quotes(r, "Unclear")).toEqual(["modern", "ASAP", "simple to update"]);
    expect(keys(r, "Missing")).toEqual(expect.arrayContaining(["pagelist", "content", "hosting", "budget", "done", "revisions"]));
  });
  it("does not ask about photos, which the client said they will send", () => {
    expect(keys(r, "Missing")).not.toContain("media");
  });
  it("builds the brief from Confirmed points only", () => {
    const brief = buildBrief(r, false);
    expect(brief).toContain("- Website for my bakery");
    expect(brief).toContain("- Menu");
    expect(brief).toContain("- Contact form");
    expect(brief).toContain("Deadline: To be confirmed");
    expect(brief).toContain("Complete list of pages: To be confirmed");
    expect(brief).toContain("Budget: To be confirmed");
    expect(brief.split("OPEN POINTS")[0]).not.toMatch(/ASAP|modern/);
  });
  it("produces a checklist and prioritised questions", () => {
    expect(buildChecklist(r)).toContain("- [ ] Menu page");
    expect(buildChecklist(r)).toContain("- [ ] Deadline: To be confirmed");
    const q = buildQuestions(r);
    expect(q.indexOf("Needed before work can start")).toBeLessThan(q.indexOf("Affects cost and timeline"));
    expect(buildClientMessage(r)).toContain("Before I start");
  });
});

describe("negated, optional and conditional wording is never confirmed", () => {
  it("demotes a negated feature but keeps the later one", () => {
    const r = reviewRequest("I don't need a blog. I need a menu page.");
    expect(quotes(r, "Unclear")).toContain("a blog");
    expect(quotes(r, "Confirmed")).toContain("a menu page");
  });
  it("demotes a conditional feature", () => {
    const r = reviewRequest("Add a contact form, and a blog if possible.");
    expect(quotes(r, "Confirmed")).toContain("a contact form");
    expect(quotes(r, "Unclear")).toContain("a blog");
  });
  it("handles a contrast word: wording before 'but' does not affect what follows", () => {
    const r = reviewRequest("I do not have a logo yet but I need a contact form.");
    expect(quotes(r, "Confirmed")).toContain("a contact form");
  });
  it("does not treat 'no later than' as a negation", () => {
    const r = reviewRequest("I need a website, no later than 1 March 2027.");
    expect(quotes(r, "Confirmed").join(" ")).toContain("1 March 2027");
  });
});

describe("online store sample", () => {
  const r = reviewRequest(sample("store"));
  it("settles page count, budget, deadline, revisions, content and media", () => {
    const confirmed = quotes(r, "Confirmed").join(" | ");
    expect(confirmed).toContain("5 pages");
    expect(confirmed).toContain("Launch by 20 January 2027");
    expect(confirmed).toContain("₹40,000");
    expect(confirmed).toContain("Two rounds of revisions");
    const missing = keys(r, "Missing");
    for (const k of ["pagelist", "budget", "deadline", "revisions", "content", "media"]) expect(missing).not.toContain(k);
  });
  it("still lists what is not settled", () => {
    expect(keys(r, "Missing")).toEqual(expect.arrayContaining(["done", "hosting"]));
  });
});

describe("gym app sample", () => {
  const r = reviewRequest(sample("app"));
  it("detects an app and its platforms", () => {
    expect(r.projectType).toBe("app");
    expect(quotes(r, "Confirmed").join(" | ")).toMatch(/Android/);
  });
  it("keeps conditional payments out of the confirmed brief", () => {
    expect(quotes(r, "Unclear").join(" | ").toLowerCase()).toContain("payments");
    expect(buildBrief(r, false).split("OPEN POINTS")[0].toLowerCase()).not.toContain("payment");
  });
});

describe("regressions from messy real-world requests", () => {
  it("keeps a stated length out of the deliverable, so length is not reported missing", () => {
    const r = reviewRequest("We need a promo video of 30 seconds for Instagram.");
    expect(quotes(r, "Confirmed")).toContain("30 seconds");
    expect(keys(r, "Missing")).not.toContain("length");
  });
  it("treats apostrophe-less negation (“i dont want …”) as not confirmed", () => {
    const r = reviewRequest("i need an app. i dont want a web version.");
    expect(quotes(r, "Unclear")).toContain("web version");
    expect(quotes(r, "Confirmed")).not.toContain("web version");
  });
  it("reads a passive responsibility", () => {
    const r = reviewRequest("We need a promo video. Voice-over will be provided by you.");
    const resp = r.items.find((i) => i.category === "Responsibility");
    expect(resp?.role).toBe("builder");
    expect(resp?.quote?.text).toBe("Voice-over will be provided by you");
    expect(keys(r, "Missing")).not.toContain("materials");
  });
});

describe("a written list of pages", () => {
  const pages = (r: Review) => r.items.filter((i) => i.category === "Page" && i.quote).map((i) => i.quote!.text);
  it("splits “home, shop, about and contact” into separate pages, each quoted", () => {
    const r = reviewRequest("I need a website with pages: home, shop, about us and contact.");
    expect(pages(r)).toEqual(["home", "shop", "about us", "contact"]);
    for (const i of r.items.filter((x) => x.quote)) expect(verifyQuote(r.text, i.quote)).toBe(true);
  });
  it("reads the list that follows a page count", () => {
    const r = reviewRequest("We need 3 pages: home, about and FAQ.");
    expect(pages(r)).toContain("home");
    expect(pages(r)).toContain("FAQ");
  });
  it("does not turn an ordinary sentence into pages", () => {
    const r = reviewRequest("I want pages like the ones on that other big company website.");
    expect(pages(r)).toEqual([]);
  });
  it("does not use the word “and” or an article as part of a page name", () => {
    const r = reviewRequest("Pages such as a home page, the shop and a blog.");
    for (const p of pages(r)) expect(p).not.toMatch(/^(and|a|the)\b/i);
  });
});

describe("relative dates", () => {
  const sunday = new Date(2026, 11, 13); // Sunday 13 December 2026
  it("works out the likely date from the day the request was sent, and keeps it Unclear", () => {
    const r = reviewRequest("I need the website by Friday.", undefined, sunday);
    const it = r.items.find((i) => i.category === "Date")!;
    expect(it.label).toBe("Unclear");
    expect(it.reason).toContain("Friday 18 December 2026");
    expect(it.question ?? r.questions.map((q) => q.text).join(" ")).toContain("18 December 2026");
  });
  it("adds no guess when the sending day is not known", () => {
    const r = reviewRequest("I need the website by Friday.");
    expect(r.items.find((i) => i.category === "Date")!.reason).not.toContain("probably");
  });
  it("resolves common phrases", () => {
    expect(formatDay(resolveRelative("tomorrow", sunday)!)).toContain("14 December");
    expect(formatDay(resolveRelative("end of the month", sunday)!)).toContain("31 December");
    expect(formatDay(resolveRelative("next week", sunday)!)).toContain("Monday 14 December");
    expect(resolveRelative("this weekend", sunday)).toBeNull();
  });
});

describe("edge cases", () => {
  it("returns nothing for empty input", () => {
    const r = reviewRequest("   ");
    expect(r.items).toEqual([]);
    expect(buildBrief(r)).toBe("");
  });
  it("asks for the deliverable when none is named", () => {
    const r = reviewRequest("Please help me soon, I have a small budget.");
    expect(keys(r, "Missing")).toContain("deliverable");
  });
  it("respects a forced project type", () => {
    expect(reviewRequest("I need something nice", "design").projectType).toBe("design");
  });
});
