# Changelog

All notable changes to **AE World** are documented in this file. This project adheres to [Semantic Versioning](https://semver.org/).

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
