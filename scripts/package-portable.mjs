import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

/* Packaging — Offline Windows Portable Bundle
   Bundles the single-file HTML build, Windows launcher (.bat), README, and SHA-256 manifest. */
const rootDir = process.cwd();
const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
const version = pkg.version;

const portableHtmlSrc = path.join(rootDir, 'dist-portable', 'index.html');
if (!fs.existsSync(portableHtmlSrc)) {
  throw new Error('Missing dist-portable/index.html. Run "npm run build:portable" first.');
}

const releaseRoot = path.join(rootDir, 'dist-release');
const bundleName = `AE-World-v${version}-Windows-Portable`;
const stageDir = path.join(releaseRoot, bundleName);

fs.rmSync(stageDir, { recursive: true, force: true });
fs.mkdirSync(stageDir, { recursive: true });

fs.copyFileSync(portableHtmlSrc, path.join(stageDir, 'AE-World.html'));
fs.copyFileSync(path.join(rootDir, 'LICENSE'), path.join(stageDir, 'LICENSE.txt'));
fs.copyFileSync(path.join(rootDir, 'CHANGELOG.md'), path.join(stageDir, 'CHANGELOG.md'));

const launcherBat = [
  '@echo off',
  'setlocal',
  'title AE World - Offline Launcher',
  'set "APP_FILE=%~dp0AE-World.html"',
  'if not exist "%APP_FILE%" (',
  '  echo [ERROR] AE-World.html not found next to this launcher.',
  '  pause',
  '  exit /b 1',
  ')',
  'set "APP_URL=file:///%APP_FILE:\\=/%"',
  'where msedge >nul 2>nul && (',
  '  start "" msedge --app="%APP_URL%" --window-size=1280,760',
  '  exit /b 0',
  ')',
  'if exist "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" (',
  '  start "" "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" --app="%APP_URL%" --window-size=1280,760',
  '  exit /b 0',
  ')',
  'if exist "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe" (',
  '  start "" "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe" --app="%APP_URL%" --window-size=1280,760',
  '  exit /b 0',
  ')',
  'start "" "%APP_FILE%"',
  'endlocal',
  '',
].join('\r\n');

fs.writeFileSync(path.join(stageDir, 'Launch-AE-World.bat'), launcherBat, 'utf8');

const quickStart = [
  `AE World v${version} — Windows Offline Portable Bundle`,
  '=====================================================',
  '',
  'How to Play Offline on Windows (No Installation Required):',
  '1. Extract this entire folder to any local directory (e.g., Documents\\AE-World).',
  '2. Double-click "Launch-AE-World.bat" (opens in distraction-free app window via Edge),',
  '   OR double-click "AE-World.html" directly in Microsoft Edge / Google Chrome.',
  '3. Your Cadet profile, Student ID, quests, AeroCoins, and perks save locally offline.',
  '4. Use "Save & Profile -> Export Save JSON" anytime to back up or transfer your progress.',
  '',
  'Controls:',
  '- Move Hero: WASD / Arrow Keys, or click any walkable campus tile.',
  '- Interact with Buildings: Press E / Enter near a sector pad, or click the building.',
  '- Close Active Panel: Press Esc.',
  '',
  'Rollback:',
  '- Keep a copy of your exported Save JSON and previous release folder before upgrading.',
  '',
].join('\r\n');

fs.writeFileSync(path.join(stageDir, 'QUICKSTART-WINDOWS.txt'), quickStart, 'utf8');

const zipPath = path.join(releaseRoot, `${bundleName}.zip`);
fs.rmSync(zipPath, { force: true });

if (process.platform === 'win32') {
  execFileSync('powershell', [
    '-NoProfile',
    '-Command',
    `Compress-Archive -Path "${stageDir}" -DestinationPath "${zipPath}" -Force`,
  ]);
} else {
  execFileSync('python3', [
    '-c',
    `import os, zipfile
stage = r"""${stageDir}"""
out_zip = r"""${zipPath}"""
base = os.path.dirname(stage)
with zipfile.ZipFile(out_zip, "w", zipfile.ZIP_DEFLATED) as zf:
    for root, _, files in os.walk(stage):
        for fn in sorted(files):
            full = os.path.join(root, fn)
            zf.write(full, os.path.relpath(full, base))
`,
  ]);
}

const zipBuffer = fs.readFileSync(zipPath);
const sha256 = crypto.createHash('sha256').update(zipBuffer).digest('hex');
const checksumLine = `${sha256}  ${bundleName}.zip\n`;
fs.writeFileSync(path.join(releaseRoot, `${bundleName}.sha256`), checksumLine, 'utf8');

console.log(`Packaged: ${zipPath}`);
console.log(`Size: ${(zipBuffer.length / 1024).toFixed(1)} KiB`);
console.log(`SHA-256: ${sha256}`);
