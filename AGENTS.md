# AGENTS.md

Guidance for coding agents (Claude Code, Codex) working in this repo.

## What this is

A clickable prototype for Aurora Bank deal managers. They review AI-extracted loan terms against the source documents, then approve the record for the loan booking system. It exists to get feedback from deal managers, so clarity beats completeness. Everything is fictional and stubbed. There is no backend, no extraction service and no real PDFs.

## Commands

```sh
docker compose up --build -d    # serve on :3000 (nginx); rebuild after every change
node --test tests/*.test.mjs    # tests (Node 20+)
```

There is no build step, package.json or npm install. Keep it that way.

## Layout

| File | Role |
| --- | --- |
| `public/data.mjs` | The deal, its documents (page → clause excerpts) and the 12 extracted fields. Each field carries its sources, flag and rules (conflict `options`, `after`/`notBefore` date ordering) |
| `public/model.mjs` | Review rules as pure functions: `state → new state`. Validation, confirm/unconfirm, conflict resolution, approve/reopen, export, and restoring saved state |
| `public/app.mjs` | UI only. Renders from state, formats values for display, maps button `data-act` names to `ACTIONS`, saves to `localStorage` |
| `public/styles.css` | All styling. Colour tokens are on `:root` |
| `tests/review.test.mjs` | Tests for the model. No DOM |
| `docs/review-flow.mmd` → `.svg` | The README's process diagram. If the review flow changes, edit the `.mmd` and re-export the SVG with plain-text labels (`htmlLabels: false`, already set in the file) |

## Rules

- **Review logic belongs in `model.mjs`, never in `app.mjs`.** If the UI needs a new transition, add a pure function to the model and a test for it. The UI must not change `state` directly.
- **Model functions return a new state.** They clone and never mutate the input. They throw an `Error` with a message a reviewer can read, and the UI shows that message as is.
- **Deal-specific rules go in the field data, not in `if (fieldId === …)` checks.** The model reads `options`, `after` and `notBefore` generically.
- **Keep the review invariants:**
  - Nothing is accepted by default. Every field needs an explicit confirm.
  - Editing a value clears that field's confirmation. Editing a field also clears fields whose date rules depend on it.
  - A conflict needs a chosen option, that option's value and source, and a reason.
  - Approval needs all 12 fields confirmed and valid. It stores a snapshot and locks editing.
  - Reopening clears every confirmation.
  - The AI's original value (`field.initial`) is never overwritten. It stays visible and goes out in the export.
- **If the saved state's shape changes, bump `STORAGE_KEY`.** `restoreState` rejects anything it doesn't recognise, so old drafts fall back to a fresh review instead of breaking.
- **The data is South African.** Use ZAR, formatted with `en-ZA` (`R 250 000 000`); (Pty) Ltd entities; CIPC numbers like `2019/284731/07`; JIBAR/ZARONIA; and dates like `12 Jun 2026`. No EUR, GBP or USD examples.
- **Plain ES modules.** No frameworks, bundlers or new dependencies without asking. Escape all interpolated text with `esc()`.

## UI conventions

- There are two panes: documents on the left, terms on the right. Don't add sidebars, KPI cards, dashboards or marketing copy.
- Use colour only for meaning: amber for flags, yellow for the highlighted clause, green for accepted, blue for actions and links. Use the tokens in `styles.css` rather than new hex values.
- Copy is short, plain and in sentence case, written for someone who already knows loan documents. Buttons say what they do ("Accept", "Approve and send").
- Every source reference must be clickable and highlight the clause. A term without a working source link is a bug.
- At 375px wide there must be no horizontal scroll. Panes stack below 900px.

## Before you finish

1. `node --test tests/*.test.mjs` passes.
2. Rebuild the container (`docker compose up --build -d`), open http://localhost:3000 and click through the full flow:
   - resolve the facility amount (choose R 300 000 000 and give a reason)
   - correct the margin to 2.50
   - set the payment frequency to Quarterly
   - accept the unflagged terms
   - approve, then reopen
3. Check the browser console for errors and check the layout at mobile width.
4. Say what you didn't verify.
