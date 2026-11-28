# AGENTS.md

Guidance for coding agents (Claude Code, Codex) working in this repo.

## What this is

A clickable prototype for Aurora Bank deal managers. They review AI-extracted loan terms against the source documents, then approve the record for the loan booking system. It exists to get feedback from deal managers, so clarity beats completeness. Everything is fictional and stubbed. There is no backend, no extraction service and no real PDFs.

## Commands

```sh
docker compose up --build -d    # build with Vite and serve on :3000 (nginx); rebuild after every change
npm test                        # model and selector tests (node --test, Node 20+)
npm run build                   # production build into dist/ (also run inside the Docker image)
```

React 18 + Vite. The only runtime libraries are React and `@radix-ui/react-dialog`. Versions are pinned exactly.

## Layout

| File | Role |
| --- | --- |
| `src/review/data.mjs` | The deal, its documents (page → clause excerpts) and the 12 extracted fields. Each field carries its sources, flag and rules (conflict `options`, `after`/`notBefore` date ordering) |
| `src/review/model.mjs` | Review rules as pure functions: `state → new state`. Validation, confirm/unconfirm, conflict resolution, approve/reopen, export, and restoring saved state |
| `src/App.jsx` | Wires it together: review actions (accept, save, approve, reopen, reset), dialogs and toasts |
| `src/hooks/useStoredReview.js` | Review state, loaded from and saved to `localStorage` |
| `src/hooks/useSelection.js` | Which term is selected, the open editor draft, which document and clause are shown |
| `src/review/selectors.js` | Pure questions about a review (open flags, bulk-acceptable terms, which clause to highlight). Tested in `tests/selectors.test.mjs` |
| `src/components/` | Presentational pieces: `TopBar`, `DocumentPane`, `TermsPane`, `TermRow`, `Editor`, `ConfirmDialog` (Radix), `Toast` |
| `src/format.js` | Display formatting: money, dates, source labels |
| `src/download.js` | Saves the exported record as a JSON file |
| `src/styles.css` | All styling. Colour tokens are on `:root`. Plain CSS, no CSS-in-JS or utility framework |
| `tests/*.test.mjs` | Tests for the model and selectors. No DOM |
| `docs/review-flow.mmd` → `.svg` | The README's process diagram. If the review flow changes, edit the `.mmd` and re-export the SVG with plain-text labels (`htmlLabels: false`, already set in the file) |

## Rules

- **Review logic belongs in `model.mjs`, never in components.** `model.mjs` and `data.mjs` must stay free of React so `node --test` can run them. If the UI needs a new transition, add a pure function to the model and a test for it. The UI must not change `state` directly.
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
- **No new dependencies without asking.** No UI kits (MUI, Ant, Chakra, Tailwind components); they bring their own look. Headless primitives like Radix are fine when they solve accessibility, and get styled with the existing CSS.
- **No `dangerouslySetInnerHTML`.** Let React escape text.

## UI conventions

- There are two panes: documents on the left, terms on the right. Don't add sidebars, KPI cards, dashboards or marketing copy.
- Use colour only for meaning: amber for flags, yellow for the highlighted clause, green for accepted, blue for actions and links. Use the tokens in `styles.css` rather than new hex values.
- Copy is short, plain and in sentence case, written for someone who already knows loan documents. Buttons say what they do ("Accept", "Approve and send").
- Every source reference must be clickable and highlight the clause. A term without a working source link is a bug.
- At 375px wide there must be no horizontal scroll. Panes stack below 900px.

## Before you finish

1. `npm test` and `npm run build` pass.
2. Rebuild the container (`docker compose up --build -d`), open http://localhost:3000 and click through the full flow:
   - resolve the facility amount (choose R 300 000 000 and give a reason)
   - correct the margin to 2.50
   - set the payment frequency to Quarterly
   - accept the unflagged terms
   - approve, then reopen
3. Check the browser console for errors and check the layout at mobile width.
4. Say what you didn't verify.
