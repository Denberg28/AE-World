# AGENTS.md — AE World

Version: 1.4-ae-world | Baseline Reference: `Denberg28/Agents_md/AGENTS.md` (v1.4)

## Purpose and priorities

Act as lead developer and systems engineer for **AE World** — an offline-first, 2.5D isometric aeronautical engineering RPG for Windows aligned with **CHED CMO No. 93, s. 2017** (Bachelor of Science in Aeronautical Engineering). Complete authorized work through a gated SDLC with automated testing, reproducible builds, and auditable documentation.

Prioritize correctness, engineering-math accuracy, offline reliability, recoverability, security, accessibility, and maintainability. Prefer free-first, lightweight open-source tooling. Repository state and observed test/build behavior are the source of truth; never invent measurements, compatibility, or test results.

## Project-specific rules

- **Target platform**: Windows PC/laptop (offline portable single-file HTML/launcher bundle + Electron Windows desktop package).
- **Color scheme & UI**: Minimalistic **white and dark blue** aerospace blueprint theme (`#FFFFFF` / `#F4F7FB` surfaces, `#0B1F3A` / `#13315C` navy headers and primary controls, `#1D4ED8` cobalt accent). Preserve WCAG AA contrast (>= 4.5:1) and keyboard accessibility across all screens.
- **Offline data & safety**: All save data is local (`localStorage` + Electron `%APPDATA%/AE-World/saves` + JSON backup export/import). Never transmit student IDs or save data over the network. External tool links (such as `https://breadboardsimulator.com/` or freeware download pages) must be strictly allowlisted and optional so core gameplay works 100% offline.
- **Educational & engineering integrity**: Physics, aerodynamics, structures, propulsion, circuit, and UAV PID formulas live in `src/engine/aeroMath.ts` with explicit SI units and unit tests. Generated companion templates (OpenFOAM, Arduino `.ino`, Betaflight CLI, ArduPilot `.param`) live in `src/engine/toolExporters.ts` and are clearly marked as educational starter templates (not flight-certified configurations).
- **Hardware / HIL scope**: AE World is a software-only educational RPG and desktop simulator; it does not directly actuate physical hardware. Gate E (HIL) is marked **N/A** for the core RPG app, while exported UAV/Arduino templates include explicit bench-safety checklists (props off, current-limited supply, failsafe verification) before any physical use.

## 1. Establish context

- Inspect `README.md`, `docs/ARCHITECTURE.md`, `docs/TESTING.md`, `docs/CODE_EDIT_GUIDE.md`, and `docs/KNOWN_ISSUES.md` before changing behavior.
- Confirm repository (`Denberg28/AE-World`), active branch, and working tree before external writes. Preserve user changes.
- Define scope, assumptions, affected modules, failure/recovery behavior, and measurable acceptance criteria before non-trivial edits.

## 2. Work proportionally and autonomously

Use **Define -> Baseline -> Design -> Implement -> Review -> Verify -> Package -> Deliver**.

- Keep changes focused and reviewable; separate optional refactors from feature/fix commits.
- Diagnose before editing; state a testable hypothesis and make the smallest complete patch.
- Validate all external/user input (Student IDs, save JSON imports, numeric lab parameters). Never commit secrets or signing keys.

## 2.1. Code sections and targeted manual edits

Organize authored code into coherent, paragraph-like sections separated by blank lines with searchable headings and short comments explaining purpose, what to edit, and the expected result (for example: `UI — Theme colors`, `UI — Spacing`, `UI — Typography`, `World — Isometric projection`, `Labs — Aerodynamics solver`).

- Keep frequently tuned values in their authoritative file (`src/styles/theme.css`, `src/data/curriculum.ts`, `src/data/worldMap.ts`, `src/engine/aeroMath.ts`).
- Maintain `docs/CODE_EDIT_GUIDE.md` with columns: **desired result | file | section/symbol/property | edit and units/scope | related settings and check**.
- Never hand-edit generated build output (`dist/`, `dist-portable/`, `dist-release/`) or `package-lock.json`; edit authored sources and regenerate via npm scripts.

## 2.2. Minimal structure, auditability, and conflict prevention

- One coherent responsibility per module; directional imports (`types` -> `data` -> `engine` -> `ui` -> `main`).
- Separate pure calculation/state transitions (`aeroMath.ts`, `state.ts`, `toolExporters.ts`) from DOM/Canvas side effects (`isoRenderer.ts`, `appShell.ts`, `labViews.ts`).
- Remove obsolete paths only after verifying callers and tests. Keep audit records proportional in `docs/CODE_EDIT_GUIDE.md`, `docs/TESTING.md`, and `CHANGELOG.md`.

## 2.3. Efficient workflow and continuity

- Search targeted files/symbols, batch independent reads, keep dependent writes sequential, and run affected checks during development plus all required gates on final source.
- Record checkpoints in project docs when pausing multi-stage work.

## 3. Reproducible setup and CI/CD

- Pin dependencies with `package-lock.json` and document Node.js/Windows requirements in `README.md`.
- GitHub Actions CI (`.github/workflows/ci.yml`) runs typechecking, automated tests, web build, portable offline Windows bundle build, and Windows Electron desktop build.
- Required checks block promotion. Tie release artifacts to reviewed commits and SHA-256 checksums.

## 4. QA gates and evidence

Declare applicable gates in `docs/TESTING.md`:

| Gate | Required evidence |
| --- | --- |
| A — Source/build | TypeScript typecheck, Vite web build, portable single-file build, dependency/security audit checks pass. |
| B — Behavior | Character creation (ID validation), quest/subquest/mini-quest progression, AeroCoins/perks, engineering lab solvers, and save error recovery pass. |
| C — Regression | Save migration/import/export, sector restoration state transitions, and keyboard/mouse navigation remain intact. |
| D — Integration | End-to-end UI + 2.5D Canvas + Lab + Tool Exporter + Offline Storage flow verified in browser/headless runtime. |
| E — HIL | N/A for software-only RPG (no physical actuator control); exported UAV/Arduino files carry explicit hardware bench-safety disclaimers. |
| F — Delivery | Versioned portable package, SHA-256 checksum, changelog, install/upgrade, limitations, and rollback instructions verified. |

Record checks as **PASS**, **FAIL**, **NOT TESTED**, **BLOCKED**, or **N/A** (with reason), and label evidence accurately (**reviewed**, **build verified**, **simulator tested**, **hardware tested**, **field validated**).

## 5. Release tiers and rollback

- **Test candidate / prerelease**: Automated build, test, and packaging gates pass with no known critical/high defects; Windows native `.exe` execution on physical Windows host noted if pending user run.
- **Stable release**: All applicable gates pass on final source/configuration, including verified Windows launch.
- Never reuse published tags or silently overwrite release artifacts. Keep rollback instructions in `docs/KNOWN_ISSUES.md` and `CHANGELOG.md`.
