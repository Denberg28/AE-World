# AE World — Aeronautical Engineering 2.5D RPG

**AE World** is an offline-first, minimalistic **2.5D isometric RPG** built for Windows PCs and laptops to help **Bachelor of Science in Aeronautical Engineering (BSAeE)** students learn by doing across **CHED Memorandum Order (CMO) No. 93, s. 2017**.

In *Aethelgard Airspace*, a planetary anomaly called **The Static Drift** corrupted six aeronautical engineering hubs and grounded flight. Register with your **Student ID Number**, explore the 2.5D campus, solve hands-on engineering labs across aerodynamics, electronics, structures, propulsion, UAV control, and aircraft design, earn **AeroCoins** and **Perks**, export real starter templates for freeware engineering tools, and launch the **Aether-1 Recovery UAV** to restore the sky.

---

## Core Features

- **Skybound Hero Resonance & Random Student-ID Selector**: Register with your validated Student ID (e.g., `AE-2026-0042`) to deterministically summon one of 6 Genshin-inspired BSAeE Hero Archetypes (*Zephyr Slipstream Walker*, *Volt Avionics Savant*, *Aegis Spar Warden*, *Nova Thruster Vanguard*, *Aether Swarm Tactician*, *Celestia Sky Architect*), or click **Roll Random Hero** with live animated portrait preview.
- **Aero-Forge Gear Customization (Ragtag Beginner → Imperial Build)**: Customize 4 gear slots (*Flight Rig / Wings*, *Headgear / Visor*, *Flight Attire / Coat*, *Engineering Relic*) across 16 pieces from **Tier I Ragtag Scrapyard** to **Tier IV Imperial Sky Sovereign** — transforming your 2.5D hero live with flowing capes, glowing halos, seraph wings, orbiting relics, and stat bonuses, plus an instant **Preview Full Imperial Build** showcase.
- **Skybound 2.5D Isometric Overworld**: Floating archipelago campus above drifting cloud banks with glowing resonance waypoint pylons, depth-sorted 3D hubs, `WASD`/Arrow + click-to-move traversal, optional orbiting Scout UAV companion, Game Master Chronicles, and live world purification (`0% -> 100%`).
- **CHED CMO No. 93, s. 2017 Questlines (18 Quests)**:
  - **6 Main Quests** (hands-on interactive engineering labs that visually purify each hub)
  - **6 Subquests** (applied CHED CMO engineering problems with formula hints & explanations)
  - **6 Mini-Quests** (rapid prototyping & freeware companion tool dispatches)
- **AeroCoins & Perks Hangar**: Unlock 6 functional engineering perks (*Jet-Assisted Stride*, *Telemetry HUD Scanner*, *Rapid Prototyping Kit*, *Wind-Tunnel CFD Module*, *Autonomous Scout UAV*, *Chief Aero Engineer Clearance*).
- **Freeware Ecosystem Companion**:
  - Offline interactive workbenches plus ready-to-download starter templates for **OpenFOAM**, **Arduino IDE**, **Betaflight**, **ArduPilot**, **FreeCAD**, and a guided lab companion for **Breadboard Simulator** (`https://breadboardsimulator.com/`).
- **100% Local Offline Storage**: Automatically persists locally (`localStorage` + Electron `%APPDATA%/AE-World/saves/save.json`) with JSON backup export/import, backward-compatible hydration, and automatic corruption recovery.
- **Minimalistic White & Dark Blue UI**: High-contrast aerospace blueprint styling optimized for Windows laptops (`1280x720` and up).

---

## Quick Start on Windows (Offline Portable — Zero Install)

- **Native Windows Portable `.exe`**: Download `AE-World-0.2.2-rc.1-Windows-x64-Portable.exe` from the GitHub Release assets and double-click to launch offline.
- **Lightweight Offline HTML Bundle (~49 KiB)**: Download and extract `AE-World-v0.2.2-rc.1-Windows-Portable.zip`, then double-click **`Launch-AE-World.bat`** (or **`AE-World.html`** in Edge/Chrome).
- No internet connection or administrator privileges are required.

---

## Developer Setup, Build & Test

**Requirements**: Node.js `>= 20` (tested on Node 22) and `npm`.

```bash
# Install pinned dependencies
npm ci

# Start local dev server
npm run dev

# Gate A — Strict TypeScript check
npm run typecheck

# Gate B & C — Automated unit, integration & regression tests (Vitest)
npm test

# Gate A — Build standard web / Electron renderer bundle
npm run build

# Gate F — Build offline single-file HTML & Windows Portable zip + SHA-256
npm run package:portable
```

### Windows Native Desktop Executable (Electron)

On Windows (or via the included GitHub Actions `windows-latest` workflow in `.github/workflows/ci.yml`):

```bash
npm run electron:dist:win
```

Output is generated in `dist-electron/AE-World-<version>-Windows-x64-Portable.exe`.

---

## Documentation & Audit Trail

- [AGENTS.md](AGENTS.md) — Development workflow, code section conventions, and QA gates
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — Specification, module boundaries, failure/recovery, and acceptance criteria
- [docs/TESTING.md](docs/TESTING.md) — QA Gates A–F, test commands, and recorded verification evidence
- [docs/CODE_EDIT_GUIDE.md](docs/CODE_EDIT_GUIDE.md) — Compact manual-edit & audit locator table
- [docs/KNOWN_ISSUES.md](docs/KNOWN_ISSUES.md) — Release limitations and rollback instructions
- [CHANGELOG.md](CHANGELOG.md) — Versioned release notes

---

## License

MIT License — see [LICENSE](LICENSE).
