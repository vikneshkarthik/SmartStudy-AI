/**
 * SmartStudy AI — Electron main process.
 *
 * Owns the full desktop lifecycle:
 *   1. resolve a free loopback port (configurable, conflict-safe),
 *   2. launch the bundled FastAPI backend (resources/backend/smartstudy-backend.exe),
 *   3. wait for /api/health before any UI is shown,
 *   4. load the production frontend served by that backend (no dev server),
 *   5. keep the Gemini key in Windows DPAPI via safeStorage, passed to the
 *      backend through the child process environment only,
 *   6. shut the backend down gracefully on exit.
 */
"use strict";

const {
  app,
  BrowserWindow,
  Menu,
  dialog,
  ipcMain,
  safeStorage,
  shell,
} = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const http = require("node:http");
const net = require("node:net");
const crypto = require("node:crypto");
const { spawn, spawnSync } = require("node:child_process");

const APP_ID = "com.smartstudy.ai";
const IS_DEV = !app.isPackaged;
const ROOT_DIR = path.join(__dirname, "..");

// Allows tests / portable use to point the app at another profile folder.
if (process.env.SMARTSTUDY_USER_DATA) {
  app.setPath("userData", path.resolve(process.env.SMARTSTUDY_USER_DATA));
}

app.setAppUserModelId(APP_ID);
app.setName("SmartStudy AI");

const USER_DATA = app.getPath("userData");
const DATA_DIR = path.join(USER_DATA, "data");
const LOG_DIR = path.join(USER_DATA, "logs");
const SECRET_FILE = path.join(USER_DATA, "credentials.bin");
const PREFS_FILE = path.join(USER_DATA, "settings.json");
const LOG_FILE = path.join(LOG_DIR, "main.log");
const BACKEND_LOG = path.join(LOG_DIR, "backend.log");

const ICON = path.join(__dirname, "assets", "icon.ico");
const PRELOAD = path.join(__dirname, "preload.cjs");
const SPLASH_HTML = path.join(__dirname, "splash.html");
const SETUP_HTML = path.join(__dirname, "setup.html");

const RESOURCES = IS_DEV ? null : process.resourcesPath;
const BACKEND_EXE = RESOURCES ? path.join(RESOURCES, "backend", "smartstudy-backend.exe") : null;
const UI_DIR = RESOURCES ? path.join(RESOURCES, "ui") : path.join(ROOT_DIR, "frontend", "dist");
const DEV_PYTHON = path.join(ROOT_DIR, "backend", ".venv", "Scripts", "python.exe");
const DEV_BACKEND = path.join(ROOT_DIR, "backend", "run_backend.py");

const SHUTDOWN_TOKEN = crypto.randomBytes(32).toString("hex");

/** @type {import('node:child_process').ChildProcess | null} */
let backend = null;
let currentPort = 0;
let apiKey = "";
let splashWindow = null;
let mainWindow = null;
let setupWindow = null;
let quitting = false;
let shutdownComplete = false;
let isFirstRun = false;
let lastBackendOutput = [];

// --------------------------------------------------------------------- logging
function ensureDirs() {
  for (const dir of [USER_DATA, DATA_DIR, LOG_DIR]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function rotateLog(file, maxBytes = 2 * 1024 * 1024) {
  try {
    if (fs.existsSync(file) && fs.statSync(file).size > maxBytes) {
      fs.renameSync(file, `${file}.1`);
    }
  } catch {
    /* rotation is best effort */
  }
}

function log(message) {
  const line = `[${new Date().toISOString()}] ${message}`;
  try {
    rotateLog(LOG_FILE);
    fs.appendFileSync(LOG_FILE, `${line}\n`);
  } catch {
    /* never let logging break the app */
  }
  if (IS_DEV) console.log(line);
}

// ------------------------------------------------------------------ http utils
function httpJson(url, { method = "GET", headers = {}, body = null, timeout = 4000 } = {}) {
  return new Promise((resolve, reject) => {
    const target = new URL(url);
    const payload = body ? Buffer.from(JSON.stringify(body)) : null;
    const request = http.request(
      {
        hostname: target.hostname,
        port: target.port,
        path: `${target.pathname}${target.search}`,
        method,
        headers: {
          Accept: "application/json",
          ...(payload ? { "Content-Type": "application/json", "Content-Length": payload.length } : {}),
          ...headers,
        },
        timeout,
      },
      (response) => {
        const chunks = [];
        response.on("data", (chunk) => chunks.push(chunk));
        response.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          let parsed = null;
          try {
            parsed = JSON.parse(text);
          } catch {
            parsed = null;
          }
          resolve({ status: response.statusCode || 0, body: parsed, text });
        });
      },
    );
    request.on("timeout", () => request.destroy(new Error("Request timed out")));
    request.on("error", reject);
    if (payload) request.write(payload);
    request.end();
  });
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function isPortFree(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once("error", () => resolve(false));
    server.once("listening", () => server.close(() => resolve(true)));
    server.listen(port, "127.0.0.1");
  });
}

function findFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

function readPreferences() {
  try {
    const parsed = JSON.parse(fs.readFileSync(PREFS_FILE, "utf8"));
    return { port: Number(parsed.port) || 0 };
  } catch {
    return { port: 0 };
  }
}

// --------------------------------------------------------------------- secrets
function readApiKey() {
  try {
    if (!fs.existsSync(SECRET_FILE)) return "";
    const stored = JSON.parse(fs.readFileSync(SECRET_FILE, "utf8"));
    if (stored.method === "safeStorage" && safeStorage.isEncryptionAvailable()) {
      return safeStorage.decryptString(Buffer.from(stored.data, "base64"));
    }
    log("Stored API key could not be decrypted with Windows secure storage.");
    return "";
  } catch (error) {
    log(`Could not read stored API key: ${error && error.message}`);
    return "";
  }
}

/** Returns true when the key was persisted with OS-level encryption. */
function writeApiKey(key) {
  if (!safeStorage.isEncryptionAvailable()) return false;
  const encrypted = safeStorage.encryptString(key);
  fs.writeFileSync(SECRET_FILE, JSON.stringify({ version: 1, method: "safeStorage", data: encrypted.toString("base64") }), {
    mode: 0o600,
  });
  return true;
}

function clearApiKey() {
  try {
    fs.unlinkSync(SECRET_FILE);
  } catch {
    /* already gone */
  }
}

// --------------------------------------------------------------------- backend
function backendCommand() {
  if (BACKEND_EXE) return { command: BACKEND_EXE, prefixArgs: [] };
  return { command: DEV_PYTHON, prefixArgs: [DEV_BACKEND] };
}

function startBackendProcess(port) {
  const { command, prefixArgs } = backendCommand();
  const args = [
    ...prefixArgs,
    "--port",
    String(port),
    "--data-dir",
    DATA_DIR,
    "--static-dir",
    UI_DIR,
    "--parent-pid",
    String(process.pid),
    "--shutdown-token",
    SHUTDOWN_TOKEN,
  ];

  log(`Starting backend: ${path.basename(command)} on 127.0.0.1:${port}`);

  const child = spawn(command, args, {
    cwd: IS_DEV ? path.join(ROOT_DIR, "backend") : path.dirname(command),
    windowsHide: true,
    env: {
      ...process.env,
      SMARTSTUDY_DESKTOP: "1",
      SMARTSTUDY_DATA_DIR: DATA_DIR,
      SMARTSTUDY_STATIC_DIR: UI_DIR,
      SMARTSTUDY_PORT: String(port),
      ...(apiKey ? { GEMINI_API_KEY: apiKey } : { GEMINI_API_KEY: "" }),
      PYTHONUNBUFFERED: "1",
      PYTHONIOENCODING: "utf-8",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  lastBackendOutput = [];
  const capture = (chunk, stream) => {
    const text = chunk.toString("utf8");
    for (const line of text.split(/\r?\n/)) {
      if (!line.trim()) continue;
      lastBackendOutput.push(`${stream}: ${line}`);
      if (lastBackendOutput.length > 80) lastBackendOutput.shift();
    }
    try {
      rotateLog(BACKEND_LOG);
      fs.appendFileSync(BACKEND_LOG, text);
    } catch {
      /* best effort */
    }
  };
  child.stdout.on("data", (chunk) => capture(chunk, "out"));
  child.stderr.on("data", (chunk) => capture(chunk, "err"));
  child.on("exit", (code, signal) => {
    log(`Backend exited (code=${code}, signal=${signal})`);
    if (backend === child) backend = null;
  });
  child.on("error", (error) => log(`Backend process error: ${error.message}`));

  backend = child;
  currentPort = port;
  return child;
}

async function waitForHealth(port, timeoutMs = 90000) {
  const started = Date.now();
  let lastError = "no response";
  while (Date.now() - started < timeoutMs) {
    if (!backend) throw new Error("Backend process exited before it became ready.");
    try {
      const response = await httpJson(`http://127.0.0.1:${port}/api/health`, { timeout: 2500 });
      if (response.status === 200 && response.body && response.body.status === "ok") {
        log(`Backend healthy on port ${port} after ${Date.now() - started}ms (pid ${backend.pid})`);
        return response.body;
      }
      lastError = `status ${response.status}`;
    } catch (error) {
      lastError = error && error.message ? error.message : String(error);
    }
    await sleep(500);
  }
  throw new Error(`Backend did not become healthy in ${timeoutMs}ms (last error: ${lastError})`);
}

async function waitForExit(child, ms) {
  if (!child || child.exitCode !== null) return true;
  return new Promise((resolve) => {
    let done = false;
    const finish = (value) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      child.removeListener("exit", onExit);
      resolve(value);
    };
    const onExit = () => finish(true);
    const timer = setTimeout(() => finish(false), ms);
    child.once("exit", onExit);
  });
}

async function stopBackend() {
  const child = backend;
  if (!child) return;
  const pid = child.pid;
  log(`Stopping backend (pid ${pid})`);
  try {
    await httpJson(`http://127.0.0.1:${currentPort}/api/desktop/shutdown`, {
      method: "POST",
      headers: { "x-smartstudy-token": SHUTDOWN_TOKEN },
      timeout: 2500,
    });
  } catch (error) {
    log(`Graceful shutdown request failed: ${error && error.message}`);
  }
  if (await waitForExit(child, 8000)) {
    log("Backend stopped gracefully");
    backend = null;
    return;
  }
  log("Backend did not exit in time; terminating process tree");
  try {
    child.kill();
  } catch {
    /* ignore */
  }
  if (await waitForExit(child, 2000)) {
    backend = null;
    return;
  }
  try {
    spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], { windowsHide: true });
  } catch {
    /* ignore */
  }
  backend = null;
}

/** Picks a port, launches the backend, and retries on conflicts. */
async function startBackend() {
  const preferred = Number(process.env.SMARTSTUDY_PORT) || readPreferences().port || 0;
  let lastError = null;

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    let port;
    if (attempt === 1 && preferred > 0) {
      port = (await isPortFree(preferred)) ? preferred : await findFreePort();
      if (port !== preferred) log(`Preferred port ${preferred} is busy; using ${port} instead`);
    } else {
      if (attempt > 1) log(`Retrying backend start (attempt ${attempt})`);
      port = await findFreePort();
    }

    try {
      startBackendProcess(port);
      return await waitForHealth(port);
    } catch (error) {
      lastError = error;
      log(`Backend start failed on port ${port}: ${error.message}`);
      if (lastBackendOutput.length) log(`Backend output tail:\n${lastBackendOutput.slice(-12).join("\n")}`);
      await stopBackend();
    }
  }
  throw lastError || new Error("Backend could not be started");
}

async function restartBackend() {
  await stopBackend();
  const health = await startBackend();
  // The new instance may own a different port, so point the UI at it.
  if (mainWindow && !mainWindow.isDestroyed()) {
    log(`Reloading UI on http://127.0.0.1:${currentPort}/`);
    mainWindow.loadURL(appUrl());
  }
  return health;
}

// --------------------------------------------------------------------- windows
function appUrl() {
  if (IS_DEV && process.env.SMARTSTUDY_DEV_URL) return process.env.SMARTSTUDY_DEV_URL;
  return `http://127.0.0.1:${currentPort}/`;
}

function createSplash() {
  splashWindow = new BrowserWindow({
    width: 430,
    height: 250,
    frame: false,
    resizable: false,
    show: true,
    backgroundColor: "#0b0d1a",
    icon: ICON,
    webPreferences: { sandbox: true, contextIsolation: true },
  });
  splashWindow.loadFile(SPLASH_HTML);
  splashWindow.on("closed", () => {
    splashWindow = null;
  });
}

function closeSplash() {
  if (splashWindow && !splashWindow.isDestroyed()) splashWindow.close();
}

function hardenWindow(win) {
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//i.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (event, url) => {
    const allowed = url.startsWith(appUrl()) || url.startsWith(`http://127.0.0.1:${currentPort}/`);
    if (!allowed) {
      event.preventDefault();
      if (/^https:\/\//i.test(url)) shell.openExternal(url);
    }
  });
  win.webContents.on("console-message", (_event, level, message) => {
    if (level >= 2) log(`renderer: ${message}`);
  });
}

function createMainWindow() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.show();
    return mainWindow;
  }
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1000,
    minHeight: 640,
    show: false,
    backgroundColor: "#0b0d1a",
    icon: ICON,
    title: "SmartStudy AI",
    webPreferences: {
      preload: PRELOAD,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  });

  hardenWindow(mainWindow);
  mainWindow.once("ready-to-show", () => {
    mainWindow.show();
    closeSplash();
  });
  mainWindow.webContents.on("did-finish-load", async () => {
    try {
      const info = await mainWindow.webContents.executeJavaScript(
        "({ title: document.title, root: document.querySelector('#root')?.childElementCount ?? 0, path: location.pathname })",
      );
      log(`UI loaded: title="${info.title}" rootChildren=${info.root} path=${info.path}`);
    } catch (error) {
      log(`UI check failed: ${error && error.message}`);
    }
  });
  mainWindow.webContents.on("did-fail-load", (_event, code, description, url) => {
    log(`UI failed to load (${code} ${description}) ${url}`);
  });
  mainWindow.on("closed", () => {
    mainWindow = null;
  });
  mainWindow.loadURL(appUrl());
  return mainWindow;
}

function createSetupWindow() {
  if (setupWindow && !setupWindow.isDestroyed()) {
    setupWindow.show();
    setupWindow.focus();
    return setupWindow;
  }
  setupWindow = new BrowserWindow({
    width: 760,
    height: 720,
    minWidth: 620,
    minHeight: 640,
    show: false,
    backgroundColor: "#0b0d1a",
    icon: ICON,
    title: "SmartStudy AI — Set up your API key",
    autoHideMenuBar: true,
    webPreferences: {
      preload: PRELOAD,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  hardenWindow(setupWindow);
  setupWindow.once("ready-to-show", () => setupWindow.show());
  setupWindow.on("closed", () => {
    setupWindow = null;
    if (!mainWindow && !quitting) createMainWindow();
  });
  setupWindow.loadFile(SETUP_HTML);
  return setupWindow;
}

function finishSetup() {
  // Create the app window first so closing setup never leaves zero windows.
  createMainWindow();
  if (setupWindow && !setupWindow.isDestroyed()) setupWindow.close();
}

function openDataFolder() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  shell.openPath(DATA_DIR);
}

function openLogsFolder() {
  fs.mkdirSync(LOG_DIR, { recursive: true });
  shell.openPath(LOG_DIR);
}

// ------------------------------------------------------------------------ IPC
ipcMain.handle("ss:status", () => ({
  version: app.getVersion(),
  packaged: app.isPackaged,
  secureStorage: safeStorage.isEncryptionAvailable(),
  apiKeyConfigured: Boolean(apiKey),
  dataDir: DATA_DIR,
  logsDir: LOG_DIR,
  port: currentPort,
  firstRun: isFirstRun,
}));

ipcMain.handle("ss:save-key", async (_event, rawKey) => {
  const key = typeof rawKey === "string" ? rawKey.trim() : "";
  if (key.length < 20 || /\s/.test(key)) {
    return { ok: false, error: "That does not look like a Gemini API key. Paste the whole key (it has no spaces)." };
  }
  const persisted = writeApiKey(key);
  apiKey = key;
  if (!persisted) log("Secure storage unavailable — keeping the key for this session only.");
  try {
    await restartBackend();
  } catch (error) {
    return { ok: false, error: `The AI service could not be restarted: ${error.message}`, persisted };
  }
  await sleep(250);
  try {
    const response = await httpJson(`http://127.0.0.1:${currentPort}/api/health`, { timeout: 4000 });
    const configured = Boolean(response.body && response.body.gemini && response.body.gemini.configured);
    log(`API key updated (persisted=${persisted}, gemini configured=${configured})`);
    return { ok: true, persisted, configured };
  } catch {
    log(`API key updated (persisted=${persisted}, health check failed)`);
    return { ok: true, persisted, configured: false };
  }
});

ipcMain.handle("ss:test-key", async () => {
  try {
    const response = await httpJson(`http://127.0.0.1:${currentPort}/api/gemini/test`, { method: "POST", timeout: 60000 });
    if (response.status !== 200 || !response.body) {
      return { ok: false, message: `The AI service replied with status ${response.status}.` };
    }
    const body = response.body;
    return { ok: Boolean(body.ok), message: body.message || body.reply || "", model: body.model };
  } catch (error) {
    return { ok: false, message: error && error.message ? error.message : "Could not reach the AI service." };
  }
});

ipcMain.handle("ss:clear-key", async () => {
  clearApiKey();
  apiKey = "";
  try {
    await restartBackend();
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error.message };
  }
});

ipcMain.handle("ss:open-external", (_event, url) => {
  if (typeof url === "string" && /^https:\/\//i.test(url)) shell.openExternal(url);
});

ipcMain.handle("ss:open-data-folder", openDataFolder);
ipcMain.handle("ss:open-logs", openLogsFolder);
ipcMain.handle("ss:open-key-setup", () => {
  createSetupWindow();
  return true;
});
ipcMain.handle("ss:finish-setup", () => {
  finishSetup();
  return true;
});

// ----------------------------------------------------------------------- menu
function buildMenu() {
  const template = [
    {
      label: "File",
      submenu: [
        {
          label: "API Key Settings…",
          accelerator: "CmdOrCtrl+Shift+K",
          click: () => createSetupWindow(),
        },
        { label: "Open Data Folder", click: openDataFolder },
        { label: "Open Logs Folder", click: openLogsFolder },
        { type: "separator" },
        { role: "quit" },
      ],
    },
    {
      label: "Edit",
      submenu: [
        { role: "undo" },
        { role: "redo" },
        { type: "separator" },
        { role: "cut" },
        { role: "copy" },
        { role: "paste" },
        { role: "selectAll" },
      ],
    },
    {
      label: "View",
      submenu: [
        { role: "reload" },
        { role: "resetZoom" },
        { role: "zoomIn" },
        { role: "zoomOut" },
        { type: "separator" },
        { role: "togglefullscreen" },
        ...(IS_DEV ? [{ role: "toggleDevTools" }] : []),
      ],
    },
    {
      label: "Help",
      submenu: [
        { label: "Gemini API keys", click: () => shell.openExternal("https://aistudio.google.com/apikey") },
        {
          label: "About SmartStudy AI",
          click: () =>
            dialog.showMessageBox({
              type: "info",
              title: "About SmartStudy AI",
              message: `SmartStudy AI ${app.getVersion()}`,
              detail:
                `A local-first AI study workspace.\n\nData folder:\n${DATA_DIR}\n\n` +
                `All study data stays on this computer unless you export it.`,
              buttons: ["OK"],
            }),
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// --------------------------------------------------------------------- startup
async function boot() {
  ensureDirs();
  log(`---- SmartStudy AI ${app.getVersion()} starting (packaged=${app.isPackaged}) ----`);
  log(`userData=${USER_DATA}`);
  log(`data=${DATA_DIR}`);
  log(`ui=${UI_DIR}`);
  log(`backend=${BACKEND_EXE || `${DEV_PYTHON} ${DEV_BACKEND}`}`);

  if (!fs.existsSync(UI_DIR)) {
    log("Frontend build is missing.");
    dialog.showErrorBox(
      "SmartStudy AI could not start",
      `The interface files are missing:\n${UI_DIR}\n\nBuild the app first: npm run build`,
    );
    app.quit();
    return;
  }

  createSplash();
  buildMenu();

  apiKey = readApiKey();
  if (!apiKey && process.env.GEMINI_API_KEY) apiKey = process.env.GEMINI_API_KEY.trim();
  isFirstRun = !apiKey;

  try {
    const health = await startBackend();
    log(`AI service ready (gemini configured=${Boolean(health.gemini && health.gemini.configured)})`);
  } catch (error) {
    log(`Fatal: ${error.message}`);
    dialog.showErrorBox(
      "SmartStudy AI could not start",
      `The local AI service did not start.\n\n${error.message}\n\nLogs: ${LOG_DIR}\n` +
        `You can usually fix this by closing other copies of SmartStudy AI and trying again.`,
    );
    app.quit();
    return;
  }

  if (isFirstRun) {
    log("No stored Gemini key — showing first-run setup");
    closeSplash();
    createSetupWindow();
  } else {
    log("Stored Gemini key loaded — opening the workspace");
    createMainWindow();
  }

  if (process.env.SMARTSTUDY_TEST_AUTOQUIT_MS) {
    const delay = Number(process.env.SMARTSTUDY_TEST_AUTOQUIT_MS) || 15000;
    log(`Test hook: quitting automatically in ${delay}ms`);
    setTimeout(() => app.quit(), delay);
  }
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    const win = mainWindow || setupWindow;
    if (win && !win.isDestroyed()) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });

  app.whenReady().then(boot);

  app.on("window-all-closed", () => {
    app.quit();
  });

  app.on("before-quit", (event) => {
    if (shutdownComplete || !backend) {
      shutdownComplete = true;
      return;
    }
    event.preventDefault();
    if (quitting) return;
    quitting = true;
    log("Application quitting — shutting down backend");
    stopBackend()
      .catch((error) => log(`Shutdown error: ${error && error.message}`))
      .finally(() => {
        shutdownComplete = true;
        app.quit();
      });
  });

  process.on("uncaughtException", (error) => {
    log(`Uncaught exception: ${error && error.stack}`);
  });
}
