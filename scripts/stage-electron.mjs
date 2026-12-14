import fs from 'node:fs';
import path from 'node:path';

/* Packaging — Clean Electron App Staging
   Stages only dist/, electron/main.cjs, electron/preload.cjs, and a minimal runtime-dependency-free
   package.json into dist-electron-app/ so electron-builder never bundles dev node_modules or dist-electron. */
const rootDir = process.cwd();
const rootPkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
const distDir = path.join(rootDir, 'dist');

if (!fs.existsSync(path.join(distDir, 'index.html'))) {
  throw new Error('Missing dist/index.html. Run "npm run build" before staging Electron.');
}

const stageDir = path.join(rootDir, 'dist-electron-app');
fs.rmSync(stageDir, { recursive: true, force: true });
fs.mkdirSync(path.join(stageDir, 'electron'), { recursive: true });

fs.cpSync(distDir, path.join(stageDir, 'dist'), { recursive: true });
fs.copyFileSync(
  path.join(rootDir, 'electron', 'main.cjs'),
  path.join(stageDir, 'electron', 'main.cjs')
);
fs.copyFileSync(
  path.join(rootDir, 'electron', 'preload.cjs'),
  path.join(stageDir, 'electron', 'preload.cjs')
);

const stagedPkg = {
  name: rootPkg.name,
  version: rootPkg.version,
  description: rootPkg.description,
  author: rootPkg.author,
  license: rootPkg.license,
  main: 'electron/main.cjs',
};

fs.writeFileSync(
  path.join(stageDir, 'package.json'),
  `${JSON.stringify(stagedPkg, null, 2)}\n`,
  'utf8'
);

console.log(`Staged clean Electron app at ${stageDir} (v${rootPkg.version})`);
