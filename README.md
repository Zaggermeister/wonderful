# Aurora Bank — loan extraction review

A prototype of the screen a deal manager uses to check AI-extracted loan terms against the deal documents and approve them for the loan booking system. It uses one fictional South African deal (Northstar Renewables, four documents, 12 terms) with stubbed extraction results. No PDFs are parsed and no API keys are needed.

## How the review works

![Review process flow: AI extraction, review of flagged and unflagged terms, then approval](docs/review-flow.svg)

Editing an accepted term clears its acceptance, so it has to be accepted again. The AI's original value is kept and shown next to any correction.

## Run it

```sh
docker compose up --build -d
```

Then open **http://localhost:3000**. To use another port with Docker, set `PORT=3001` in a `.env` file next to `docker-compose.yml`.

Tests and local development (Node.js 20+):

```sh
npm install
npm test        # review-rule tests
npm run dev     # Vite dev server on http://localhost:3000
```

Built with React 18 and Vite. Radix provides the accessible confirmation dialog; everything else is plain CSS.

## Assumptions

- The deal manager knows the documents and terminology. What slows them down is finding where a value came from and knowing what still needs their attention, not understanding the terms.
- The extraction service returns, for each term, a value, its source location (document, page, clause) and a flag when it is unsure, missing a value, or sees documents that disagree.
- A newer document doesn't automatically win. An amendment only changes a term if its own wording says so, so the person decides and records why.
- One reviewer approves each deal, and approval sends one record downstream.
- The setting is South African: a ZAR facility to a (Pty) Ltd borrower with a CIPC registration number, priced off 3-month JIBAR.

## Key decisions

- **Document and terms side by side.** Checking a value against its clause is the whole job, so the source is always visible next to the term. Clicking a term or its source opens the right document and highlights the clause, and clicking a highlighted clause selects the term.
- **Flagged items first.** The items the AI was unsure about sit at the top under "Needs your attention". Each has its own fix: choose between two amounts and give a reason, correct a value, or enter a missing one.
- **Accepting is explicit, but cheap.** Every term needs a human "Accept". Unflagged terms can be accepted in one batch after a confirmation that lists them. Whether that's acceptable is a question to put to deal managers.
- **The approval step shows what changed.** Before sending, the reviewer sees every value they changed from the AI's extraction, with their notes. Approval locks the record, and reopening means accepting every term again.
- **A plain, quiet interface.** System fonts and thin borders, with colour used only for flags and the highlighted clause. It's an internal tool people use all day, not a dashboard.

## With more time

1. Put it in front of deal managers. Can they find the evidence without help? Do they trust bulk-accept? What would stop them from approving?
2. Use a real PDF viewer with highlighted regions and the extraction's confidence scores in place of the text excerpts.
3. Add a deal queue, assignment, a second approver for large or changed deals, and a shared audit history (it's currently stored in the browser only).
4. Cover more of the real field schema and cross-checks (currency against the amount, dates in order, covenants), plus terms that come from more than one document.
5. Define the downstream contract: versioning, failed delivery, and re-sending after a reopen.

## Implementation notes

Things that aren't obvious from reading the code:

- **The review rules live outside React.** `src/review/model.mjs` holds the rules (validation, accept, approve, reopen) as pure functions: each takes a state and returns a new one. `src/review/data.mjs` holds the deal. Neither imports React, so the tests run with plain `node --test`.
- **Deal-specific rules are data.** A conflict lists its competing values in `options`, and date ordering uses `after` / `notBefore` on the field. The model reads these generically, so it has no `if (field === 'amount')` checks.
- **Editing one date can un-accept another.** Changing the agreement date clears the acceptance of maturity and the effective date, because their validity depends on it.
- **A saved approval has to prove itself.** Drafts are saved in `localStorage`. On load, an "approved" review is only trusted if its snapshot still matches and every field is still valid, otherwise a fresh review starts. Bump `STORAGE_KEY` whenever the saved shape changes.
- **The highlighted clause follows what you're considering.** While resolving the conflict, the document shows the option you've picked, before you save it.
- **Scrolling is triggered by counters.** `revealTick` and `rowRevealTick` in `useSelection` are bumped when the document or term list should scroll. That's how selecting a term scrolls the document, but clicking a clause in the document doesn't.
- **Enter saves, except in the reason box.** Enter accepts from single-line inputs. The conflict reason is a textarea, so Enter adds a new line there.
- **Dialogs use Radix.** It handles Escape, focus trapping and returning focus. The plain-JS version used a native `<dialog>`, whose leftover `returnValue` let Escape count as "OK".
- **Dates are formatted at midday UTC,** so a date like 12 Jun 2026 doesn't shift by a day in other timezones.
- **Caching:** nginx serves `index.html` with `no-cache` and the hashed files in `/assets/` with a one-year cache. A rebuild changes the asset filenames, so browsers never run stale code.
- **The diagram** in `docs/` is exported from `review-flow.mmd` with plain-text labels (`htmlLabels: false`), because some Markdown viewers drop HTML labels inside an SVG image.

## Prototype boundaries

Review progress is saved in the browser only. There is no authentication, shared storage, real PDF rendering, AI extraction or live downstream integration. "Approve and send" simulates the handoff, and the approved record can be downloaded as JSON. All names, documents and figures are fictional.
