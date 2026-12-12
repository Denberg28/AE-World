# AE World — QA Gates & Testing Record

## 1. Automated Commands

```bash
# Install dependencies (pinned via package-lock.json)
npm ci

# Gate A — Security audit & Static Typecheck
npm audit
npm run typecheck

# Gate B & C — Unit, Integration & Regression Tests (Vitest)
npm test

# Gate A — Production Web / Electron Renderer Build
npm run build

# Gate F — Offline Portable Single-File Windows Build & Zip Package
npm run package:portable
```

## 2. QA Gate Matrix (`v0.1.0-rc.1`)

| Gate | Scope & Criteria | Verification Method | Status | Evidence Label |
| --- | --- | --- | --- | --- |
| **A — Source/build** | Strict TypeScript check (`tsc --noEmit`), Vite bundle (`dist/`), single-file portable build (`dist-portable/index.html`), `npm audit` (0 vulnerabilities across 35 packages). | `npm audit`, `npm run typecheck`, `npm run build`, `npm run build:portable` | **PASS** | build verified |
| **B — Behavior** | Hero ID validation, all 6 engineering math solvers (`aeroMath.ts`), 18 quests (Main/Sub/Mini), idempotent AeroCoin/XP rewards, perk purchase rules, corrupt-save recovery. | `npm test` (4 test files, 16/16 tests passed) | **PASS** | simulator tested |
| **C — Regression** | Save schema v1 round-trip export/import, corrupt JSON backup preservation, tampered save rejection, sector unlock/restoration calculations, template exporter safety headers. | `npm test` (`tests/storage.test.ts`, `tests/stateAndQuests.test.ts`, `tests/toolExporters.test.ts`) | **PASS** | simulator tested |
| **D — Integration** | End-to-end browser runtime verification of Character Creation & ID validation, 2.5D isometric Canvas, Wind Tunnel Lab certification, sector purification (`0% -> 17%`), Perks unlock (`140 -> 60` AeroCoins), Freeware Toolkit listing, and reload offline `localStorage` persistence. | Local Vite preview (`http://127.0.0.1:4173/`) + headless browser QA pass | **PASS** | simulator tested |
| **E — HIL** | Physical flight controller / microcontroller actuation. | **N/A** — AE World is an offline educational software RPG and does not directly command hardware. Exported UAV/Arduino templates carry explicit bench-safety checklists (`PROPS OFF`, SITL-first). | **N/A** | N/A (software-only) |
| **F — Delivery** | Versioned Windows Portable zip (`AE-World-v0.1.0-rc.1-Windows-Portable.zip`, 37.1 KiB), SHA-256 manifest, Windows `.bat` launcher, GitHub Actions CI (`ubuntu-latest` + `windows-latest` Electron), changelog & rollback docs. Physical Windows host launch pending user run. | `npm run package:portable` + zip contents inspection | **PASS (Test Candidate)** | build verified (Windows host launch NOT TESTED) |

## 3. Manual Windows Verification Checklist (User-Run on Target Windows PC)

1. Download and extract `AE-World-v0.1.0-rc.1-Windows-Portable.zip` to any local folder (no admin privileges required).
2. Verify SHA-256 against `AE-World-v0.1.0-rc.1-Windows-Portable.sha256` (`Get-FileHash .\AE-World-v0.1.0-rc.1-Windows-Portable.zip -Algorithm SHA256`).
3. Disconnect from Wi-Fi / Ethernet to confirm **100% offline** operation.
4. Double-click `Launch-AE-World.bat` (or open `AE-World.html` directly in Microsoft Edge / Chrome).
5. Create a Hero with a valid Student ID (e.g., `AE-2026-0042`), verify the 2.5D campus renders crisply, walk to **Wind Tunnel Annex**, complete the Main Quest, and confirm AeroCoins & world restoration update.
6. Close and reopen the app; confirm the saved profile and progress persist offline.
7. Optional Electron Desktop build: run `npm run electron:dist:win` on Windows (or download the CI artifact from GitHub Actions `Build Windows Desktop Executable (Electron)` job) and launch `AE-World-0.1.0-rc.1-Windows-x64-Portable.exe`.

## 4. Recorded Verification Runs

- **Version**: `v0.2.0-rc.1` (Skybound Hero Resonance, Random/ID Character Selector & Ragtag-to-Imperial Gear Forge)
- **Date**: 2026-12-12 UTC
- **Environment**: Ubuntu 24.04 Linux VM, Node.js `v22.23.5`, npm `12.2.2`, Vitest `5.1.2`, Vite `6.4.6`, TypeScript `5.9.3`
- **Results**:
  - `npm audit`: **PASS** (`found 0 vulnerabilities`, 35 packages)
  - `npm run typecheck`: **PASS** (`tsc --noEmit`, 0 errors)
  - `npm test`: **PASS** (5 test files, 19/19 tests passed in 1.45s — including Hero Archetype ID/random summoning, 2-piece Academy & 4-piece Imperial ascension, and backward-compatible `v0.1.0-rc.1` save hydration)
  - `npm run build`: **PASS** (`dist/assets/index-*.js` 128.69 kB / 40.09 kB gzip; CSS 11.54 kB / 2.78 kB gzip)
  - `npm run package:portable`: **PASS** (`AE-World-v0.2.0-rc.1-Windows-Portable.zip`, 46.3 KiB, SHA-256 `9bc0fcdc0701667f277912411eb88cf82ce08a147c9f86dd0fd290c6246ddf09`)
  - Browser Integration QA (`http://127.0.0.1:4173/`): **PASS** (zero console/404 errors; verified Student ID auto-summon, Roll Random Hero, skybound 2.5D archipelago, Preview Full Imperial Build ★★★★★ Power 400, Wind Tunnel calibration preserving sliders, and Academy gear forge/equip; Academy build-tier threshold adjusted from 80 to 70 so 2-piece Academy builds ascend immediately, verified by regression test).
  - Windows native `.exe` execution on physical Windows hardware: **NOT TESTED** (Linux build environment; release tier is **Test Candidate `v0.2.0-rc.1`**).

- **Previous Baseline (`v0.1.0-rc.1`)**: Commit `963bfa0`, GitHub Actions Run #48911586612 (both portable zip and Windows Electron `.exe` passed).
