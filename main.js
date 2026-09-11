'use strict';

const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

const TOOLS = [
  { id: 'mingw', label: 'GCC (MinGW-w64)', pkg: 'mingw' },
  { id: 'make', label: 'Make', pkg: 'make' },
  { id: 'cmake', label: 'CMake', pkg: 'cmake' },
];

const IS_WINDOWS = process.platform === 'win32';
const PREVIEW_MODE = !IS_WINDOWS;

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 980,
    height: 760,
    minWidth: 860,
    minHeight: 660,
    backgroundColor: '#0a0d14',
    title: 'Gandalf — کارگاه ابزار توسعه',
    icon: path.join(__dirname, 'renderer', 'assets', 'app-icon.ico'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.setMenuBarVisibility(false);
  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

function runPowerShell(scriptText, onLog) {
  return new Promise((resolve) => {
    const child = spawn(
      'powershell.exe',
      ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', scriptText],
      { windowsHide: true }
    );

    child.stdout.on('data', (d) => onLog(d.toString('utf8')));
    child.stderr.on('data', (d) => onLog(d.toString('utf8')));

    child.on('error', (err) => {
      onLog(`[خطا در اجرای PowerShell] ${err.message}\n`);
      resolve(1);
    });

    child.on('close', (code) => resolve(code ?? 1));
  });
}

const SCOOP_ROOT = IS_WINDOWS ? path.join(os.homedir(), 'scoop') : '';
const SCOOP_PS1 = IS_WINDOWS ? path.join(SCOOP_ROOT, 'apps', 'scoop', 'current', 'bin', 'scoop.ps1') : '';

function scoopEnvPrelude() {
  return `
$ErrorActionPreference = 'Continue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$env:SCOOP = "${SCOOP_ROOT}"
$env:PATH = "${path.join(SCOOP_ROOT, 'shims')};" + $env:PATH
`;
}

async function checkScoop(onLog) {
  if (PREVIEW_MODE) return simCheckScoop(onLog);

  const script = `${scoopEnvPrelude()}
if (Test-Path "${path.join(SCOOP_ROOT, 'shims', 'scoop.cmd')}") { exit 0 }
if (Test-Path "${SCOOP_PS1}") { exit 0 }
if (Get-Command scoop -ErrorAction SilentlyContinue) { exit 0 }
exit 1
`;
  const code = await runPowerShell(script, onLog);
  return code === 0;
}

async function installScoop(onLog) {
  if (PREVIEW_MODE) return simInstallScoop(onLog);

  const script = `${scoopEnvPrelude()}
$sources = @(
  'https://get.scoop.sh',
  'https://raw.githubusercontent.com/ScoopInstaller/Install/master/install.ps1'
)
foreach ($src in $sources) {
  for ($try = 1; $try -le 3; $try++) {
    try {
      Write-Host "[scoop] source: $src (attempt $try)"
      $text = (New-Object Net.WebClient).DownloadString($src)
      if (-not $text -or $text.Length -lt 400 -or $text -match '<html') { throw 'Invalid response.' }
      Invoke-Expression $text
      Write-Host '[scoop] installer finished.'
      exit 0
    } catch {
      Write-Host "[scoop] error: $($_.Exception.Message)"
      Start-Sleep -Seconds 3
    }
  }
}
Write-Host '[scoop] FAILED.'
exit 1
`;
  const code = await runPowerShell(script, onLog);
  return code === 0;
}

async function scoopAction(action, pkg, onLog) {
  if (PREVIEW_MODE) return simScoopAction(action, pkg, onLog);

  const script = `${scoopEnvPrelude()}
$shim = "${path.join(SCOOP_ROOT, 'shims', 'scoop.cmd')}"
Write-Host "[scoop] > scoop ${action} ${pkg}"
if (Test-Path "${SCOOP_PS1}") {
  & "${SCOOP_PS1}" ${action} ${pkg}
} elseif (Test-Path $shim) {
  & $shim ${action} ${pkg}
} else {
  & scoop ${action} ${pkg}
}
exit $LASTEXITCODE
`;
  const code = await runPowerShell(script, onLog);
  return code === 0;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const simState = {
  scoopInstalled: false,
  installedPkgs: new Set(['git']),
};

async function simCheckScoop(onLog) {
  onLog('[پیش‌نمایش] در حال بررسی وجود Scoop ...\n');
  await sleep(500);
  return simState.scoopInstalled;
}

async function simInstallScoop(onLog) {
  onLog('[پیش‌نمایش] Scoop یافت نشد - شروع نصب ...\n');
  await sleep(400);
  onLog('[scoop] source: https://get.scoop.sh (attempt 1)\n');
  await sleep(700);
  onLog('Initializing...\n');
  await sleep(500);
  onLog('Downloading ...\n');
  await sleep(900);
  onLog("Scoop was installed successfully!\n");
  simState.scoopInstalled = true;
  return true;
}

async function simScoopAction(action, pkg, onLog) {
  await sleep(300);
    if (action === 'install') {
      const total = packages.length + 2;
      let step = 0;

      send('progress', { percent: 2, status: 'بررسی وجود Scoop ...' });
      log('=== شروع نصب: ' + packages.join('، ') + ' ===\n');

      let hasScoop = await checkScoop(log);
      if (!hasScoop) {
        log('[!] Scoop یافت نشد - در حال نصب ...\n');
        send('progress', { percent: 5, status: 'در حال نصب Scoop ...' });
        const ok = await installScoop(log);
        if (!ok) {
          log('[-] نصب Scoop ناموفق بود.\n');
          send('progress', { percent: 0, status: 'خطا در نصب Scoop' });
          send('done', { ok: false, failed: [], message: 'نصب Scoop ناموفق بود.' });
          return;
        }
        log('[+] Scoop با موفقیت نصب شد.\n');
      } else {
        log('[+] Scoop از قبل نصب است.\n');
      }

      step++;
      send('progress', { percent: Math.floor((100 * step) / total), status: 'Scoop آماده است' });

      send('progress', { percent: Math.floor((100 * step) / total), status: 'بررسی Git ...' });
      log('[*] scoop install git\n');
      const gitOk = await scoopAction('install', 'git', log);
      const failed = [];
      if (gitOk) log('[+] git آماده است.\n');
      else {
        log('[-] نصب git ناموفق بود.\n');
        failed.push('git');
      }
      step++;
      send('progress', { percent: Math.floor((100 * step) / total), status: 'پایان git' });

      for (const pkg of packages) {
        send('progress', { percent: Math.floor((100 * step) / total), status: `در حال نصب ${pkg} ...` });
        log(`[*] scoop install ${pkg}\n`);
        const ok = await scoopAction('install', pkg, log);
        if (ok) log(`[+] ${pkg} نصب شد.\n`);
        else {
          log(`[-] ${pkg} نصب نشد.\n`);
          failed.push(pkg);
        }
        step++;
        send('progress', { percent: Math.floor((100 * step) / total), status: `پایان ${pkg}` });
      }

      send('progress', { percent: 100, status: 'عملیات به پایان رسید' });
      send('done', { ok: failed.length === 0, failed, message: null });
      return;
    }

  if (action === 'uninstall') {
    if (!simState.installedPkgs.has(pkg)) {
      onLog(`'${pkg}' isn't installed.\n`);
      await sleep(300);
      return false;
    }
    onLog(`Uninstalling '${pkg}' ...\n`);
    await sleep(700);
    onLog(`'${pkg}' was uninstalled.\n`);
    simState.installedPkgs.delete(pkg);
    return true;
  }
  return false;
}

ipcMain.handle('get-tools', () => TOOLS);
ipcMain.handle('get-mode', () => ({ isWindows: IS_WINDOWS, preview: PREVIEW_MODE, platform: process.platform }));
ipcMain.handle('close-window', () => {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.close();
});

ipcMain.handle('run-batch', async (event, { action, packages }) => {
  const send = (channel, payload) => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(channel, payload);
  };
  const log = (text) => send('log', text);

  if (action === 'install') {
    const total = packages.length + 1;
    let step = 0;

    send('progress', { percent: 2, status: 'بررسی وجود Scoop ...' });
    log('=== شروع نصب: ' + packages.join('، ') + ' ===\n');

    let hasScoop = await checkScoop(log);
    if (!hasScoop) {
      log('[!] Scoop یافت نشد - در حال نصب ...\n');
      send('progress', { percent: 5, status: 'در حال نصب Scoop ...' });
      const ok = await installScoop(log);
      if (!ok) {
        log('[-] نصب Scoop ناموفق بود.\n');
        send('progress', { percent: 0, status: 'خطا در نصب Scoop' });
        send('done', { ok: false, failed: [], message: 'نصب Scoop ناموفق بود.' });
        return;
      }
      log('[+] Scoop با موفقیت نصب شد.\n');
    } else {
      log('[+] Scoop از قبل نصب است.\n');
    }

    step++;
    send('progress', { percent: Math.floor((100 * step) / total), status: 'Scoop آماده است' });

    const failed = [];
    for (const pkg of packages) {
      send('progress', { percent: Math.floor((100 * step) / total), status: `در حال نصب ${pkg} ...` });
      log(`[*] scoop install ${pkg}\n`);
      const ok = await scoopAction('install', pkg, log);
      if (ok) log(`[+] ${pkg} نصب شد.\n`);
      else {
        log(`[-] ${pkg} نصب نشد.\n`);
        failed.push(pkg);
      }
      step++;
      send('progress', { percent: Math.floor((100 * step) / total), status: `پایان ${pkg}` });
    }

    send('progress', { percent: 100, status: 'عملیات به پایان رسید' });
    send('done', { ok: failed.length === 0, failed, message: null });
    return;
  }

  if (action === 'uninstall') {
    send('progress', { percent: 0, status: 'بررسی وجود Scoop ...' });
    log('=== شروع حذف: ' + packages.join('، ') + ' ===\n');

    const hasScoop = await checkScoop(log);
    if (!hasScoop) {
      log('[-] Scoop نصب نیست؛ چیزی برای حذف وجود ندارد.\n');
      send('progress', { percent: 0, status: 'Scoop یافت نشد' });
      send('done', { ok: false, failed: [], message: 'Scoop روی این سیستم نصب نیست.' });
      return;
    }

    const total = packages.length;
    let step = 0;
    const failed = [];
    const removed = [];

    for (const pkg of packages) {
      send('progress', { percent: Math.floor((100 * step) / total), status: `در حال حذف ${pkg} ...` });
      log(`[*] scoop uninstall ${pkg}\n`);
      const ok = await scoopAction('uninstall', pkg, log);
      if (ok) {
        log(`[+] ${pkg} حذف شد.\n`);
        removed.push(pkg);
      } else {
        log(`[-] حذف ${pkg} ناموفق بود.\n`);
        failed.push(pkg);
      }
      step++;
      send('progress', { percent: Math.floor((100 * step) / total), status: `پایان ${pkg}` });
    }

    send('progress', { percent: 100, status: 'عملیات به پایان رسید' });
    send('done', { ok: failed.length === 0, failed, removed, message: null });
    return;
  }
});
