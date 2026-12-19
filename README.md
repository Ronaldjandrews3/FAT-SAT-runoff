# Cell Runoff — FAT & SAT Commissioning Workbench

**Offline-First Automation Cell Acceptance Testing, Safety Validation, Punch-List Tracking, Cycle-Time OEE Study & Signed Handover**

![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-8%20PWA%20%2B%20SingleFile-646CFF?logo=vite&logoColor=white)
![Tests](https://img.shields.io/badge/Vitest-39%20passing-6E9F18?logo=vitest&logoColor=white)
![Standards](https://img.shields.io/badge/Standards-NFPA%2079%20%7C%20UL%20508A%20%7C%20ISO%2013849%20%7C%20ISO%2010218-0EA5E9)

**Live Demo:** **[https://cell-runoff.vercel.app](https://cell-runoff.vercel.app)** *(zero login, offline-capable PWA, pre-loaded with 3 realistic industrial cell runoffs)*

---

## The Plant-Floor Problem Solved

Factory Acceptance Tests (**FAT**) on an integrator's assembly floor and Site Acceptance Tests (**SAT**) after plant installation still routinely run on fragile spreadsheets, clipboard binders, and disconnected phone photos. Failed safety checks get lost between FAT and SAT, cycle-time run-at-rate math (`OEE`, `p95`, throughput) is recomputed manually, and there is no network connectivity next to a newly powered robotic weld or packaging cell.

**Cell Runoff** covers the complete commissioning lifecycle on a laptop or tablet with **zero network dependency and zero cloud backend**:
- Structured **FAT & SAT protocol libraries** with automatic measured-value limit checking (`Ω`, `MΩ`, `VAC`, `ms`, `mm/s`, `mm`, `s`, `PPH`, `%`, `Cpk`).
- Enforced **A / B / C punch-list tracking** that links directly to failed test items and automatically carries open FAT punch items into the SAT.
- Live **cycle-time stopwatch, PLC log paste, run chart, downtime log, and OEE calculator** evaluated against contract targets.
- Hard **sign-off acceptance gates** with stylus/touch signatures that freeze disposition/conditions at first signature and lock the runoff once both Customer and Integrator sign.

---

## Offline-First OT Architecture & Data Flow

```mermaid
flowchart TB
    subgraph Floor["Shop-Floor Offline Boundary (Browser / Tablet — Zero External Servers)"]
        direction LR
        Lib["FAT & SAT Protocol Libraries<br/>NFPA 79 · UL 508A · ISO 13849-1<br/>ISO 10218 · ISO 13855 · ISO 13857"]
        Exec["Protocol Execution Engine<br/>Measured Limits & Auto Pass/Fail<br/>Keyboard: J/K, P/F/N"]
        OEE["Cycle Study & OEE Engine<br/>Stopwatch (Space/R) · PLC Log Paste<br/>Mean · σ · p95 · Availability · FPY · OEE"]
        Punch["A / B / C Punch Tracker<br/>Overdue Flags · FAT to SAT Carry-Over"]
        Gate["Sign-Off Gate & Lock Engine<br/>Disposition Freeze · Dual Signatures<br/>Read-Only Lock + Logged Reopen"]
    end

    subgraph State["Local State & Multi-Tab Sync"]
        Store["Zustand + Immer Store<br/>Per-Runoff Dirty Tracking"]
        Sync["BroadcastChannel Sync<br/>Optimistic Recipe Replay Across Tabs"]
        IDB["IndexedDB (idb-keyval)<br/>Per-Runoff Keys + 1600px JPEG Photos"]
    end

    subgraph Delivery["Portable Commissioning Deliverables"]
        PWA["Hosted PWA (dist/ + sw.js)<br/>Content-Hashed Offline Precache"]
        Single["Single-File HTML (dist-single/index.html)<br/>USB / Email Standalone Bundle"]
        Export["Portable Exports<br/>.runoff.json (Photos & Signatures)<br/>CSV Exports · Print/PDF Report"]
    end

    Lib --> Exec
    Exec -- "Failed Check" --> Punch
    OEE -- "Performance Metrics" --> Exec
    Exec --> Gate
    Punch --> Gate
    Gate -- "Start SAT from Signed FAT" --> Lib

    Exec --> Store
    OEE --> Store
    Punch --> Store
    Gate --> Store
    Store <--> Sync
    Store <--> IDB
    Store --> Export
    PWA -. "Caches App + Fonts Locally" .-> Floor
    Single -. "Zero-Server File:// / Embed Mode" .-> Floor
```

---

## Technical & Standards Highlights

| Area | What Is Implemented |
| --- | --- |
| **Industrial Standards Built In** | **NFPA 79 / UL 508A** (SCCR, PE continuity ≤ `0.1 Ω`, 500 VDC insulation resistance ≥ `1 MΩ`, 480 VAC ±5%), **ISO 13849-1** (safety functions, PLr, Safety PLC CRC), **ISO 12100** (risk assessment), **ISO 13855 / ISO 13857** (stop-time ≤ `250 ms` & guard reach distances), **ISO 10218** (teach speed ≤ `250 mm/s`, robot repeatability ≤ `0.1 mm`), and **ANSI Z535** labeling (`src/lib/templates.ts`). |
| **Sign-Off Gate Rules** | **Accepted** requires 100% executed items, every failure tracked on the punch list, zero open **A** (safety/shipment-blocking) punches, and all performance targets met. **Accepted with exceptions** freezes open items as written conditions. Once both Customer and Integrator sign, protocol/study/details lock read-only while punch items remain workable (`src/lib/readiness.ts`, `src/store/actions.ts`). |
| **Statistical Cycle Study & OEE** | Computes `n`, `mean`, `median`, `σ`, `p95`, good/reject counts, `PPH` throughput, `Availability`, `Performance`, `First-Pass Yield`, and `OEE = A × P × Q` from live stopwatch entries (`Space` good / `R` reject), manual inputs, or pasted PLC cycle logs (`src/lib/stats.ts`). |
| **Resilient Offline Persistence** | Stores each runoff under an isolated IndexedDB key with debounced flushes, compresses attached photos to 1600 px JPEG, and synchronizes concurrent browser tabs via `BroadcastChannel` recipe replay so two tabs never clobber edits (`src/store/store.ts`). |
| **Dual Offline Packaging** | Builds both a hosted **offline PWA** (`dist/` + content-hashed `sw.js` precaching locally bundled Barlow & IBM Plex Mono fonts) and a **self-contained single-file HTML bundle** (`dist-single/index.html`) for air-gapped shop-floor laptops. |
| **Automated Verification** | **39 tests across 9 Vitest suites** + **0 warnings / 0 errors across 51 files** under `oxlint` and strict TypeScript `tsc -b`. |

---

## Quick Start

```bash
npm install
npm run dev        # http://localhost:5173
```

Verify builds, linter, and tests:

```bash
npm run build          # Hosted PWA build -> dist/ (with generated sw.js)
npm run build:single   # Single self-contained offline HTML -> dist-single/index.html
npm run lint           # oxlint (0 warnings, 0 errors)
npm test               # Vitest suite (39 tests across 9 files)
```

---

## 2-Minute Demo Mode Walkthrough

Open **[https://cell-runoff.vercel.app](https://cell-runoff.vercel.app)** (or run `npm run dev`). First launch automatically loads **three synthetic commissioning runoffs** tagged **Example** (which can be removed in one click and restored anytime from the empty-state **Load example runoffs** button):

1. **Robotic Weld Cell 3 (`WC-03` — Active FAT):** GuardLogix 5580 safety PLC + 2× 6-axis arc welding robots.
   - Open **Protocol** to inspect NFPA 79 / UL 508A / ISO 13849 checks with recorded measured values (`0.04 Ω`, `350 MΩ`, `212 ms`) and try keyboard execution (`J`/`K` navigate, `P`/`F`/`N` record).
   - Open **Cycle study** and compare the 66.7 s mean to the 68 s target. In **Time above target**, select cycle **#42** to move the marker from **#18** to the second spike. Those two cycles account for **65.1%** of the 28.03 s of excess time across nine overruns. Use **Next** to review the smaller delays. The overview and printable report include the same summary.
   - Each bar shows a cycle’s share of all seconds above target. The total sums `max(0, cycle seconds − target seconds)` over all 64 cycles, including rejects. Faster cycles contribute zero. Use this breakdown to investigate variation. It does not estimate lost output, add downtime or affect OEE or sign-off.
   - Press `Space` to start timing or log a good cycle, `R` to log a reject and `Esc` to stop.
   - Open **Punch list** to filter A/B/C severities (note open A-severity light curtain muting and robot recovery findings blocking acceptance) and see the live gate breakdown in **Sign-off**.
2. **Case Packer Cell 1 (`CP-01` — Signed & Locked FAT):** Select **Signed off** on the dashboard to find the CompactLogix 5380 cell signed off with exceptions by both Customer and Integrator — inspect the locked read-only banner, dual signatures, and printable commissioning package in **Report**.
3. **Case Packer Cell 1 (`CP-01` — Active SAT):** Started directly from the signed FAT — inspect **Punch list** to see open FAT items automatically carried over with their `FAT P-001` / `FAT P-002` provenance tags.

---

## Project Layout

```text
src/
  lib/          Pure domain logic (no React): types, FAT/SAT protocol libraries, OEE stats,
                readiness gates, FAT->SAT factory, CSV export, .runoff.json transfer, sample cells
  store/        Zustand + Immer store, per-runoff IndexedDB storage, photo compression, tab sync
  components/   UI primitives, interactive SVG run chart, canvas signature pad, photo uploader
  views/        Dashboard, NewRunoff, Workspace (Overview, Protocol, Study, PunchList, Signoff, Report)
  styles/       Single token-driven stylesheet with light, dark, and @media print report layouts
sw/sw.js        Service worker template hydrated at build time with content-hashed asset precache
```
