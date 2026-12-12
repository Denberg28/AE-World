'use strict';

const { app, BrowserWindow, ipcMain, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

/* Desktop — Window configuration
   Edit DEFAULT_WINDOW_WIDTH / HEIGHT (px) to tune initial Windows laptop framing. */
const DEFAULT_WINDOW_WIDTH = 1280;
const DEFAULT_WINDOW_HEIGHT = 760;
const MIN_WINDOW_WIDTH = 960;
const MIN_WINDOW_HEIGHT = 620;

/* Desktop — External URL allowlist
   Only documented freeware engineering tool domains may open via the OS browser. */
const ALLOWED_EXTERNAL_HOSTS = new Set([
  'breadboardsimulator.com',
  'www.breadboardsimulator.com',
  'www.openfoam.com',
  'openfoam.org',
  'betaflight.com',
  'ardupilot.org',
  'www.arduino.cc',
  'www.freecad.org',
]);

/* Desktop — Offline save path
   Stores player save JSON inside %APPDATA%/AE-World/saves/save.json with atomic temp-file swap. */
function getSaveFilePath() {
  const dir = path.join(app.getPath('userData'), 'saves');
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, 'save.json');
}

function createWindow() {
  const win = new BrowserWindow({
    width: DEFAULT_WINDOW_WIDTH,
    height: DEFAULT_WINDOW_HEIGHT,
    minWidth: MIN_WINDOW_WIDTH,
    minHeight: MIN_WINDOW_HEIGHT,
    backgroundColor: '#0B1F3A',
    title: 'AE World — Aeronautical Engineering RPG',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  const distIndex = path.join(__dirname, '..', 'dist', 'index.html');
  win.loadFile(distIndex);

  win.webContents.setWindowOpenHandler(({ url }) => {
    openAllowlistedUrl(url);
    return { action: 'deny' };
  });
}

function openAllowlistedUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:' && ALLOWED_EXTERNAL_HOSTS.has(parsed.hostname)) {
      shell.openExternal(parsed.toString());
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

ipcMain.handle('ae:read-save', () => {
  const filePath = getSaveFilePath();
  if (!fs.existsSync(filePath)) {
    return null;
  }
  return fs.readFileSync(filePath, 'utf8');
});

ipcMain.handle('ae:write-save', (_event, payload) => {
  if (typeof payload !== 'string' || payload.length > 512 * 1024) {
    throw new Error('Save payload exceeds safety limit.');
  }
  const filePath = getSaveFilePath();
  const tempPath = `${filePath}.tmp`;
  fs.writeFileSync(tempPath, payload, 'utf8');
  fs.renameSync(tempPath, filePath);
  return true;
});

ipcMain.handle('ae:clear-save', () => {
  const filePath = getSaveFilePath();
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
  return true;
});

ipcMain.handle('ae:open-external', (_event, url) => openAllowlistedUrl(url));

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
