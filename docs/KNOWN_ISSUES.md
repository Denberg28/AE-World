# AE World — Known Issues, Limitations & Rollback

## Known Limitations (`v0.1.0-rc.1`)

1. **Windows Native Electron `.exe` Execution**:
   - The portable single-file HTML + Windows `.bat` launcher (`AE-World-v0.1.0-rc.1-Windows-Portable.zip`) is built and verified from this Linux CI environment and runs completely offline on Windows using Microsoft Edge / Chrome.
   - The native Electron Windows `.exe` installer/portable executable is built via the included GitHub Actions `windows-latest` job (`.github/workflows/ci.yml`) or locally on Windows via `npm run electron:dist:win`. Because this development VM runs Linux, native Windows `.exe` launch is **NOT TESTED** on physical Windows hardware yet; therefore this release is classified as a **Test Candidate (`v0.1.0-rc.1`)** until user-verified on Windows.
2. **External Freeware Tools (Optional Online / Local Install)**:
   - Links to `https://breadboardsimulator.com/` and documentation for OpenFOAM, Betaflight, ArduPilot, and Arduino IDE require an internet connection or local installation of those third-party tools.
   - All in-game interactive engineering labs and template file downloads work **100% offline**.
3. **Educational Simulation Scope**:
   - Aerodynamics, structures, propulsion, circuit, and PID solvers use simplified analytical engineering models suitable for undergraduate BSAeE interactive learning and rapid prototyping exercises. Exported OpenFOAM, Arduino, Betaflight, and ArduPilot files are starter templates and must undergo bench verification before physical use.

## Rollback Procedure

- **Portable Windows Bundle**: Keep the previous extracted folder (`AE-World-vX.Y.Z`) and export your save file (`Save & Profile -> Export Save JSON`) before upgrading. To roll back, launch the previous folder's `Launch-AE-World.bat` and import the backed-up JSON save if needed.
- **Git / Source Rollback**: Check out the previous verified tag (`git checkout <tag>`) and rebuild with `npm ci && npm run package:portable`.
- **Corrupt Local Save Recovery**: If a local save fails schema validation, AE World automatically backs up the raw payload to `localStorage` key `ae_world_corrupt_backup` and offers a clean reset or JSON backup import from the startup screen.
