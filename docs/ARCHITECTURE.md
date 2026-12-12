# AE World — Architecture & Specification

## 1. Product Vision & Scope

**AE World** is an offline-first, minimalistic **2.5D isometric RPG** built for Windows PCs and laptops to help students in the **Bachelor of Science in Aeronautical Engineering (BSAeE)** master core engineering concepts from **CHED Memorandum Order (CMO) No. 93, s. 2017** by doing.

### Setting & Narrative
In *Aethelgard Airspace*, a planetary electromagnetic anomaly called **The Static Drift** corrupted flight telemetry, grounded aircraft, and fractured six aeronautical engineering hubs. As a newly commissioned **Aeronautical Engineering Cadet** (registered with a Student ID Number), the player explores the 2.5D campus, restores corrupted sectors by completing hands-on engineering quests, earns **AeroCoins** and **Perks**, generates companion templates for real-world freeware engineering tools, and ultimately launches the **Aether-1 Recovery UAV** to reclaim the sky.

### MVP Scope
- **Character Creation with Student ID**: Custom callsign/name, validated Student ID (e.g., `AE-2026-0042`), specialization track (`Aerodynamics`, `Avionics & UAV`, `Structures & Design`, `Propulsion`), year standing, and suit trim.
- **2.5D Isometric Overworld**: Smooth 60 FPS HTML5 Canvas isometric campus (16x16 grid) with depth-sorted 3D extruded buildings, walkable corridors, sector signage, animated Hero sprite, optional orbiting Scout UAV perk, and live visual world restoration (corruption smog/static clears into clean sky-blue beacons and animated props as sectors heal).
- **CHED CMO No. 93, s. 2017 Questlines (18 Quests across 6 Sectors)**:
  - **6 Main Quests**: Core hands-on interactive labs unlocking world restoration (16.7% per sector -> 100%).
  - **6 Subquests**: Deeper applied engineering problems (compressible Mach/Reynolds, ESC-BEC wiring safety, gust load envelopes, hover disk loading, UAV failsafe watchdogs, PD 1570 / CAAP airworthiness & reliability).
  - **6 Mini-Quests (Field Drills)**: Rapid prototyping and freeware companion tool drills with exportable real templates.
- **Interactive Offline Engineering Labs (6 Workbenches)**:
  1. *Aerodynamics & Wind Tunnel Lab* (Airfoil $C_L/C_D$, Lift, Drag, $L/D$, Stall Margin + live airflow visualization)
  2. *Avionics & Breadboard Electronics Lab* (Interactive DC circuit / voltage divider / LED current-limiting & BEC bus simulator + `breadboardsimulator.com` lab brief + Arduino `.ino` exporter)
  3. *Structures & Weight-and-Balance Lab* (Center of Gravity station moment balance + V-n Load Factor envelope check)
  4. *Propulsion & Powerplant Lab* (Thrust-to-Weight, Propeller efficiency, Specific Fuel Consumption / Endurance sizing)
  5. *UAV Flight Controller & PID Lab* (Interactive step-response PID tuner + Failsafe/RTL threshold setup + Betaflight CLI & ArduPilot `.param` exporters)
  6. *Aircraft Design & Capstone Launch Lab* (Integrated sizing, wing loading, reliability MTBF, PD 1570 compliance, and Aether-1 mission launch)
- **Economy & Perks System**: Earn **AeroCoins** and **XP**; spend AeroCoins on 6 functional Perks (movement speed boost, lab formula HUD hints, +25% coin multiplier, CFD telemetry readout, live 2.5D Scout UAV companion, Chief Engineer gold-trim clearance).
- **Minimalistic White & Dark Blue UI**: High-contrast aerospace blueprint styling (`#FFFFFF`, `#F4F7FB`, `#0B1F3A`, `#13315C`, `#1D4ED8`), keyboard (`WASD`/Arrows, `E`, `Esc`) and mouse (click-to-walk, click-to-interact) support.
- **Local Offline Persistence**: Automatic local save (`localStorage` + Electron `%APPDATA%/AE-World/saves/save.json`) plus manual JSON export/import and corruption recovery.

### Non-Goals (MVP)
- Online multiplayer, cloud accounts, or remote telemetry servers.
- Heavy 3D WebGL/Unity runtimes requiring dedicated GPUs.
- Direct serial/USB flashing or live physical actuation of UAV flight controllers or microcontrollers from inside the game.
- Paid assets, proprietary engines, or paid cloud services.

---

## 2. Architecture & Module Boundaries

Imports are strictly directional: `types -> data -> engine -> ui -> main`.

| Layer | File | Responsibility | State Ownership |
| --- | --- | --- | --- |
| Types | `src/types/game.ts` | Authoritative TypeScript interfaces, enums, save schema version (`SAVE_SCHEMA_VERSION = 1`). | Stateless definitions |
| Data | `src/data/curriculum.ts` | CHED CMO 93 sectors, 18 quests (Main/Sub/Mini), 6 perks, freeware tool catalog. | Immutable static catalog |
| Data | `src/data/worldMap.ts` | 16x16 isometric tile grid, 6 sector building footprints, walkable collision map, interaction pads. | Immutable map layout |
| Engine | `src/engine/aeroMath.ts` | Pure SI-unit engineering solvers and target-validation evaluators for all 6 labs and subquests. | Pure functions |
| Engine | `src/engine/toolExporters.ts` | Pure generators for OpenFOAM case files, Arduino `.ino`, Betaflight CLI dump, ArduPilot `.param`, and Breadboard Simulator lab sheets. | Pure functions |
| Engine | `src/engine/state.ts` | Authoritative game state manager: hero creation, quest completion, coin/XP/rank transitions, perk purchases, world restoration %. | Owns in-memory `GameState` |
| Engine | `src/engine/storage.ts` | Offline persistence adapter (`Electron IPC` when present, `localStorage` fallback), strict JSON schema validator, backup export/import. | Owns disk/storage I/O |
| Engine | `src/engine/isoRenderer.ts` | 2.5D isometric Canvas renderer, depth sorting, smooth camera, keyboard + click-to-move pathing, corruption-to-restoration visual effects. | Owns render/animation loop |
| UI | `src/ui/appShell.ts` | Root DOM controller: Character Creation onboarding, minimalist HUD, keyboard shortcuts, modal routing, toast notifications. | Subscribes to `GameState` |
| UI | `src/ui/labViews.ts` | Interactive engineering lab DOM + mini-canvas visualizers (airfoil flow, circuit schematic, CG beam, PID step response). | Local transient slider state |
| UI | `src/ui/panels.ts` | Quest Journal (Main/Sub/Mini filter), Perks Store, Freeware Companion Hub, Profile & Offline Save Manager. | Read-only views + action dispatch |
| Desktop | `electron/main.cjs`, `electron/preload.cjs` | Context-isolated Electron Windows desktop shell with local file save IPC and allowlisted external link opening. | Native window & `%APPDATA%` file I/O |

---

## 3. User Flow

1. **Launch (Offline)**: Opens directly into either the **Cadet Registration Screen** (new profile) or **Continue Mission** (existing local save detected).
2. **Character Creation**: Enter Name/Callsign, Student ID Number (validated 4-24 alphanumeric/hyphen chars), Specialization Track, and Year Level -> saves profile immediately offline.
3. **2.5D Campus Exploration**: Walk with `WASD`/Arrows or click any tile; buildings show status badges (`Corrupted` vs `Restored`). Approach a sector pad and press `E` or click the building to open its Sector Briefing & Lab.
4. **Learn by Doing (Main -> Subquest -> Mini-Quest)**:
   - Adjust real engineering parameters in the interactive Lab workbench until design targets pass -> sector is **Purified** visually on the 2.5D map, awarding **AeroCoins** and **XP**.
   - Complete the sector's **Subquest** (applied CHED CMO problem) and **Mini-Quest** (rapid prototyping / freeware template export) for bonus coins and rank mastery.
5. **Upgrade Hero**: Open **Perks** to spend AeroCoins on traversal, lab telemetry hints, coin bonuses, or the orbiting Scout UAV.
6. **Capstone Launch**: Restore all 6 sectors (100% world recovery) and launch the **Aether-1 Recovery UAV** to earn the **Aeronautical Engineer Hero** commendation.

---

## 4. Failure Modes & Recovery Behavior

| Failure Scenario | Expected Safe / Recovery Behavior |
| --- | --- |
| Corrupted or truncated `localStorage` / `save.json` | `storage.ts` catches parse/schema errors, preserves raw corrupt payload as a backup key (`ae_world_corrupt_backup`), notifies the user, and allows clean recovery or JSON backup import without crashing. |
| Invalid JSON save imported by user | Import validator rejects unknown schema versions, negative coins, invalid Student IDs, or unknown quest/perk IDs with a clear actionable message; active state remains untouched. |
| Out-of-range or NaN lab inputs | `aeroMath.ts` clamps numeric parameters to physical domain bounds and guards against divide-by-zero (`airDensity`, `wingArea`, `resistance`, `mass`). |
| Offline environment when clicking external freeware links | Core game and all 6 labs operate 100% offline. External links (e.g., `breadboardsimulator.com`) show an explicit "Requires Internet (Optional)" indicator; Electron strictly enforces an HTTPS domain allowlist. |
| Canvas resize or low-DPI / HiDPI Windows laptop screens | `isoRenderer.ts` observes container size via `ResizeObserver` and scales backing canvas by `Math.min(window.devicePixelRatio || 1, 2)` to stay sharp and lightweight. |

---

## 5. Measurable Acceptance Criteria

1. **AC-1 (Character Creation & ID)**: Creating a hero rejects blank names or invalid Student IDs (< 4 chars or illegal characters), persists valid profiles offline, and reloads them identically after restart.
2. **AC-2 (2.5D Overworld & Restoration)**: Hero moves smoothly within walkable bounds via keyboard and click-to-move, cannot walk through solid walls, interacts with all 6 sector buildings, and sector restoration visibly updates world restoration percentage (`0%` -> `100%`) and canvas visuals.
3. **AC-3 (CHED CMO 93 Questlines & Labs)**: All 6 Main Quests, 6 Subquests, and 6 Mini-Quests are completable end-to-end; engineering math solvers match analytical textbook formulas within <= 1% tolerance; completing a quest awards coins/XP exactly once (idempotent).
4. **AC-4 (Economy & Perks)**: Perks cannot be purchased with insufficient AeroCoins or bought twice; purchased perks immediately apply their effect (e.g., speed multiplier, hint overlay, Scout UAV spawn).
5. **AC-5 (Freeware Ecosystem)**: All 5 exportable template generators (OpenFOAM, Arduino `.ino`, Betaflight CLI, ArduPilot `.param`, Breadboard Lab Sheet) generate valid, non-empty, downloadable offline files containing student metadata and safety notices.
6. **AC-6 (Minimalist White & Dark Blue UI)**: All primary views use the white/dark-blue token palette, remain usable at 1280x720 (standard Windows laptop) and narrower viewports without horizontal clipping, and pass automated build + test gates.
