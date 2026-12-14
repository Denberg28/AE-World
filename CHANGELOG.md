# Changelog

All notable changes to **AE World** are documented in this file. This project adheres to [Semantic Versioning](https://semver.org/).

## [0.2.2-rc.1] - 2026-12-14

### Improved
- **Clean Windows Portable `.exe` Packaging**: Added `scripts/stage-electron.mjs` so `electron-builder` packages only `dist/`, `electron/main.cjs`, `electron/preload.cjs`, and a zero-dependency runtime `package.json` — eliminating nested `node_modules` / `dist-electron` bloat from the Windows `.exe`.
- **Custom White & Dark Blue Windows App Icon**: Added `electron/icon.ico` (256×256 aerospace `AE` badge) to the Windows portable desktop executable.
- **Direct GitHub Release Asset Publishing**: Upgraded `.github/workflows/ci.yml` to generate SHA-256 checksums for `AE-World-*-Windows-x64-Portable.exe` on `windows-latest` and attach both the `.exe` and offline HTML `.zip` directly to GitHub Release assets on `v*` tag pushes.

## [0.2.1-rc.1] - 2026-12-12

### Improved
- **Frame-Rate-Independent Camera & Locomotion Smoothing**: Added exponential spring-damped follow camera with subtle directional look-ahead (`src/engine/motion.ts`, `src/engine/isoRenderer.ts`) and smooth hero acceleration/deceleration inertia with click-target arrival ease-out (consistent across 60 Hz, 120 Hz, and 144 Hz displays).
- **Phase-Continuous Hero Animation**: Replaced abrupt idle/walk bob switching with raised-cosine continuous stride, alternating foot animation, smooth facing glide, subtle velocity lean, and quadratic-bezier billowing cape drag (`src/engine/heroVisuals.ts`).
- **Fluid Skybound Environment**: Added multi-layered parallax cloud banks, curved sinusoidal sky wind-ribbons, expanding fade-out click ripples, footstep wind-motes, smooth sky/building restoration color blooms, smooth hover highlights, idle-safe `localStorage` throttling, and GPU-composited CSS modal transitions respecting `prefers-reduced-motion`.

## [0.2.0-rc.1] - 2026-12-12

### Added
- **Skybound Hero Resonance & Random ID Character Selector**: Six anime-RPG BSAeE Hero Archetypes (*Zephyr Slipstream Walker*, *Volt Avionics Savant*, *Aegis Spar Warden*, *Nova Thruster Vanguard*, *Aether Swarm Tactician*, *Celestia Sky Architect*) with live animated portrait preview, automatic deterministic Student-ID summoning, and a **Roll Random Hero** selector on Character Creation.
- **Aero-Forge Gear Customization (Ragtag Beginner → Imperial Build)**: 16 customizable gear pieces across 4 slots (*Flight Rig / Wings*, *Headgear / Visor*, *Flight Attire / Coat*, *Engineering Relic*) and 4 visual/stat tiers (*Tier I Ragtag* → *Tier II Academy* → *Tier III Vanguard* → *Tier IV Imperial Sky Sovereign*) with live Try-On & Full Imperial Preview showcase.
- **Skybound 2.5D Atmosphere & Game Master Chronicles**: Drifting sky-sea cloud banks beneath the floating campus island, architectural island rim, glowing Resonance Waypoint crystal pylons at every CHED hub, dynamic flowing capes/wings/halos/starlight motes on the 2.5D Hero, and contextual GM Chronicle callouts.
- **Backward-Compatible Offline Save Hydration**: Older `v0.1.0-rc.1` saves load seamlessly with starter Ragtag gear and ID-matched Hero Archetype.

## [0.1.0-rc.1] - 2026-12-12

### Added
- **2.5D Isometric RPG Overworld**: Custom lightweight HTML5 Canvas 2.5D isometric engine featuring the 6-sector *Aethelgard Airspace* campus, keyboard (`WASD`/Arrows) and click-to-move navigation, depth-sorted extruded buildings, animated Hero sprite, orbiting Scout UAV perk, and progressive visual purification from corrupted static to restored blue skies.
- **Cadet Character Creation with Student ID**: Validated Student ID Number registration, callsign/name, specialization track, year level, and offline persistence.
- **CHED CMO No. 93, s. 2017 Questlines (18 Quests)**:
  - 6 Main Quests covering Aerodynamics, Avionics/Electronics, Aircraft Structures, Propulsion/Powerplant, UAV Systems, and Aircraft Design/Air Law Capstone.
  - 6 Applied Subquests and 6 Mini-Quests / Field Drills with AeroCoin and XP rewards.
- **6 Interactive Offline Engineering Workbenches**: Live Airflow/Lift-Drag Lab, DC Avionics Breadboard & Circuit Lab, CG & V-n Structural Envelope Lab, Propulsion Sizing Lab, UAV PID Step-Response & Failsafe Lab, and Aether-1 Capstone Launch Lab.
- **Perks Store & Progression**: 6 functional perks purchasable with AeroCoins plus 6 engineering ranks from *Cadet* to *Aeronautical Engineer Hero*.
- **Freeware Ecosystem Companion & Template Exporters**: Offline generators for OpenFOAM (`blockMeshDict` + velocity `U`), Arduino IDE (`.ino` IMU/barometer telemetry sketch), Betaflight CLI starter config, ArduPilot `.param` starter file, and a structured `breadboardsimulator.com` lab brief.
- **Offline Local Storage & Recovery**: Automatic `localStorage` + Electron `%APPDATA%` persistence, manual JSON save export/import, strict schema validation, and corrupt-save recovery.
- **Minimalistic White & Dark Blue UI**: Accessible, responsive aerospace blueprint design tuned for Windows laptops.
- **Packaging & CI/CD**: Single-file offline Windows portable packager (`AE-World-v0.1.0-rc.1-Windows-Portable.zip` + `Launch-AE-World.bat` + SHA-256), Electron Windows desktop wrapper, Vitest automated test suite, and GitHub Actions CI workflow.
