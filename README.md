# BriefReady

Paste a project request and get an editable brief that separates what the client **confirmed** from what is **unclear** and what is **missing**. Built by Team Binary for the TryHackingMe Hackathon (BuildX), Round 2.

Freelancers and small teams usually receive requests such as "Build a modern website quickly". That sentence does not say how many pages, who supplies the content, or what "quickly" means. BriefReady makes those gaps visible before work starts, and it never fills them in with guesses.

## Try it

1. Open the app and paste a request, or press one of the four example buttons.
2. Read the **Review** tab. The original request is on the left with highlighted phrases. Each point on the right is labelled **Confirmed**, **Unclear** or **Missing**. Confirmed and Unclear points show the client's own words.
3. Open **Brief**, **Checklist** and **Questions**. Each is editable. Use **Copy** (or **Copy as message to client**) to send it.

Run it locally:

```bash
npm install
npm run dev      # http://localhost:3000
npm test         # 40 engine tests
npm run build    # production build
```

## How it works

The whole review runs in the browser. Nothing is sent to a server. The pasted text is kept in the browser tab only, so a refresh does not lose it, and it is gone when the tab closes.

| Stage | What it does | Code |
|---|---|---|
| 1. Extract | Rules and word lists find deliverables, pages, features, dates, budget, responsibilities, tools, revisions and more. Every match records its exact position in the request. | `src/lib/engine.ts` |
| 2. Merge vague wording | Words such as "modern", "ASAP" or "simple to update" are flagged, each tied to the decision it leaves open. | `src/lib/lexicon.ts` |
| 3. Verify | Every Confirmed or Unclear point must carry a quote. Code checks that the quote appears in the request at that position (ignoring spacing, case and curly quotes). A point that fails is dropped. | `verifyQuote` |
| 4. Demote | Negated, optional or conditional wording ("not", "maybe", "if possible", "later") turns a Confirmed point into Unclear. | `cueAround` |
| 5. Compare | The request is compared with a checklist of decisions for the project type (website, app, design, writing, video, other). Unsettled decisions become Missing points. | `DECISIONS` |
| 6. Generate | The brief and checklist are built from **Confirmed points only**. Everything else reads "To be confirmed". Questions are merged by topic and sorted by priority. | `src/lib/output.ts` |

The guarantee that matters: nothing appears as confirmed unless it has a quote that exists in the original request. This is covered by tests that run on every sample.

## Technology

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Vitest. No database, no accounts, no external APIs.

## Disclosure (event rules)

- **AI assistance:** this project was built with the help of an AI coding assistant (Claude Code). It helped write and test the code and the documentation. The team reviewed and is responsible for the result.
- **AI inside the product:** none in Round 2. The review engine is rules-based and deterministic.
- **Libraries:** Next.js, React, Tailwind CSS, Vitest and their dependencies, all open source. The project was started from the `create-next-app` template.

## Known limits

- English requests work best. The rules do not understand every phrasing, so each point should be read before it is sent to a client.
- The quote check proves the words are in the request, not that the meaning was read correctly. Negation and conditional cues reduce this risk but do not remove it.
- Pages are found when written as "a menu page" or as a list after the word "pages", such as "pages: home, shop, about and contact". A list written some other way is not split.
- A relative date such as "next Friday" is worked out from the "Request sent on" date, but it stays Unclear until the client confirms it, because "next" can mean two different days.
- "Save as PDF" uses the browser's print dialog, so the result depends on the browser.

## Team

Team Binary, Pandit Deendayal Energy University: Mili Patel (frontend, interface and testing) and Krishna Gajera (engine, backend and deployment).
