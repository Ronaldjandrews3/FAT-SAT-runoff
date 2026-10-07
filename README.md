# Cell Runoff

A web app for running off automation cells: **factory acceptance tests (FAT)** on the integrator's floor and **site acceptance tests (SAT)** after installation. It covers the full runoff, from the protocol checklist to the signed report.

It works offline and keeps all data on the device, so it can run on a laptop or tablet next to the cell with no network.

## What it does

| Area | What you get |
| --- | --- |
| **Protocols** | Ready-made FAT and SAT protocol libraries, each with acceptance criteria. Pick the sections that apply, then add your own sections and items. |
| **Execution** | Pass / Fail / N/A for each item, with witness initials and a timestamp. Measured values are checked against limits (Ω, MΩ, ms, mm/s, s, PPH, %) and set the result automatically. Add notes and photos to any item. Keyboard: `J`/`K` to move, `P`/`F`/`N` to record, `Enter` for details. |
| **Punch list** | A/B/C severity, category, owner, due date, status and resolution. A failed item asks to be put on the punch list. Overdue items are flagged. Export to CSV. |
| **Cycle study** | A stopwatch (`Space` logs a cycle, `R` logs a reject), manual entry, or paste a column of times from a PLC log. Shows mean, σ, p95, throughput, availability, first-pass yield and OEE against the contract targets, plus a run chart and a downtime log. |
| **Sign-off** | Gates that must be met before acceptance, three dispositions (Accepted, Accepted with exceptions, Rejected), and finger or stylus signatures for the customer and the integrator. The disposition and conditions freeze at the first signature. Once both have signed, the runoff locks: protocol, cycle study, details and team become read-only, and only reopening (with a logged reason) unlocks them. Punch items can still be worked and closed after sign-off. |
| **FAT → SAT** | Start the SAT from a signed FAT. The cell details, targets and team come with it, and every open FAT punch item is carried over, tagged with its FAT number. |
| **Report** | A printable report (or save as PDF) with the cell nameplate, results, cycle study, punch list with photos, signatures and activity log. CSV exports for the protocol, punch list and cycles. |
| **Transfer** | Export a runoff as one `.runoff.json` file (photos and signatures included) and import it on another device. |

### Severity

- **A**: must be fixed before the cell ships (FAT) or is accepted (SAT). Safety findings are A.
- **B**: fix before SAT or within the agreed period. Does not block shipment.
- **C**: minor or cosmetic.

### Sign-off rules

- **Accepted** requires every item to have a result, every failure to be on the punch list, no open A items, and all performance items passed.
- **Accepted with exceptions** requires every item to have a result and every failure to be on the punch list. The open items become written conditions of acceptance.
- **Rejected** is always available and needs a note on what must change.

## Getting started

```bash
npm install
npm run dev        # http://localhost:5173
```

The first launch loads three runoffs tagged **Example** so you can see a FAT in progress, a signed FAT, and the SAT started from it. Remove them from the dashboard when you start your own.

### Scripts

| Command | Does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Typecheck and build the hosted app into `dist/` (includes an offline service worker) |
| `npm run build:single` | Build one self-contained `dist-single/index.html` with scripts and fonts inlined. You can email or copy it and open it from disk. |
| `npm test` | Unit tests for the stats, sign-off rules, FAT→SAT carry-over, CSV and import |
| `npm run typecheck` / `npm run lint` | TypeScript and oxlint |

`dist/` is a static site that can be hosted anywhere (Vercel, Netlify, S3, an IIS share on the plant network). `vercel.json` sets long-lived caching for the hashed files in `assets/`.

### Offline

The hosted build installs a service worker generated at build time from [`sw/sw.js`](sw/sw.js). The first visit caches the app and its fonts, so later visits open with no network. Each deploy that changes the app installs a new cache. The service worker is not registered in development or in the single-file build.

## Data and storage

Runoffs and photos are stored in the browser's IndexedDB on the device you use. Nothing is sent to a server. Clearing site data deletes them, so **export a runoff file** to keep a record or to hand it to someone else. Photos are reduced to 1600 px JPEG before they are stored.

Each runoff is saved under its own key, and open tabs of the app share saved changes, so two tabs working on different runoffs never overwrite each other. If the device refuses to save (storage blocked or full), a banner says so.

## Customizing the protocol library

The FAT and SAT libraries are in [`src/lib/templates.ts`](src/lib/templates.ts). Each section is a list of items with an optional procedure, acceptance criteria, unit and limits. Limits can come from the runoff's targets, for example `max: (t) => t.cycleTime`. Edit them to match your company's standard runoff document. New runoffs use the updated library.

## Project layout

```
src/
  lib/          domain logic, no React: types, templates, stats (OEE), readiness (gates), factory, CSV, import/export
  store/        zustand store, IndexedDB persistence, actions, photo storage
  components/   UI primitives, run chart, signature pad, photos, punch item dialog
  views/        Dashboard, NewRunoff, Workspace and its tabs (Overview, Protocol, Study, PunchList, Signoff, Report)
  styles/       one stylesheet with light and dark tokens
sw/sw.js        service worker template; the build fills in the files to cache
```

Built with React 19, TypeScript, Vite, zustand + immer and lucide icons. Type is Barlow, Barlow Semi Condensed and IBM Plex Mono, bundled locally for offline use.
