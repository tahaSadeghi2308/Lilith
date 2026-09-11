'use strict';

const ICONS = {
  git: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
    <circle cx="6" cy="6" r="2.2"/><circle cx="6" cy="18" r="2.2"/><circle cx="17" cy="12" r="2.2"/>
    <path d="M6 8.2V15.8"/><path d="M8.1 6.6C11 6.6 12 8 14.8 10.6"/>
  </svg>`,
  make: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
    <path d="M12 3v2.2M12 18.8V21M21 12h-2.2M5.2 12H3M18 6l-1.6 1.6M7.6 16.4 6 18M18 18l-1.6-1.6M7.6 7.6 6 6"/>
    <circle cx="12" cy="12" r="4.1"/>
  </svg>`,
  cmake: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
    <path d="M4 7.5 12 3l8 4.5v9L12 21l-8-4.5z"/>
    <path d="M4 7.5 12 12l8-4.5M12 12v9"/>
  </svg>`,
  gcc: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
    <rect x="3" y="4.5" width="18" height="15" rx="2"/>
    <path d="M7 9.5 10.5 12 7 14.5M12.5 15h4.5"/>
  </svg>`,
};

const CHECK_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="#1a140a" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5 9.5 18 20 6"/></svg>`;
const WARN_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 1.9 18.3a1.8 1.8 0 0 0 1.6 2.7h17a1.8 1.8 0 0 0 1.6-2.7L13.7 3.9a1.8 1.8 0 0 0-3.4 0Z"/></svg>`;
const ERROR_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9.5"/><path d="M9 9l6 6M15 9l-6 6"/></svg>`;


let TOOLS = [];
let selected = new Set();
let busy = false;
let lastAction = 'install';

const pages = {
  welcome: document.getElementById('page-welcome'),
  select: document.getElementById('page-select'),
  progress: document.getElementById('page-progress'),
  done: document.getElementById('page-done'),
};

const els = {
  toolList: document.getElementById('toolList'),
  selectAllBtn: document.getElementById('selectAllBtn'),
  installBtn: document.getElementById('installBtn'),
  uninstallBtn: document.getElementById('uninstallBtn'),
  startBtn: document.getElementById('startBtn'),
  exitBtnWelcome: document.getElementById('exitBtnWelcome'),
  backToWelcomeBtn: document.getElementById('backToWelcomeBtn'),
  backToSelectBtn: document.getElementById('backToSelectBtn'),
  exitBtnSelect: document.getElementById('exitBtnSelect'),
  exitBtnDone: document.getElementById('exitBtnDone'),
  statusText: document.getElementById('statusText'),
  progressFill: document.getElementById('progressFill'),
  logView: document.getElementById('logView'),
  modeBadge: document.getElementById('modeBadge'),
  modeBadgeText: document.getElementById('modeBadgeText'),
  toastRoot: document.getElementById('toastRoot'),
  doneIcon: document.getElementById('doneIcon'),
  doneTitle: document.getElementById('doneTitle'),
  doneSummary: document.getElementById('doneSummary'),
};

init();

async function init() {
  const mode = await window.api.getMode();
  if (mode.preview) {
    els.modeBadge.hidden = false;
    els.modeBadgeText.textContent = 'حالت پیش‌نمایش — بدون تغییر واقعی روی سیستم';
  }

  TOOLS = await window.api.getTools();
  renderToolList();

  window.api.onLog((text) => appendLog(text));
  window.api.onProgress(({ percent, status }) => setProgress(percent, status));
  window.api.onDone((result) => handleDone(result));

  els.selectAllBtn.addEventListener('click', onSelectAllClick);
  els.installBtn.addEventListener('click', () => startBatch('install'));
  els.uninstallBtn.addEventListener('click', () => startBatch('uninstall'));

  els.startBtn.addEventListener('click', () => goToPage('select'));
  els.exitBtnWelcome.addEventListener('click', () => window.api.closeWindow());
  els.backToWelcomeBtn.addEventListener('click', () => goToPage('welcome'));
  els.backToSelectBtn.addEventListener('click', () => goToPage('select'));
  els.exitBtnSelect.addEventListener('click', () => window.api.closeWindow());
  els.exitBtnDone.addEventListener('click', () => window.api.closeWindow());

  goToPage('welcome');
}

function goToPage(name) {
  for (const key of Object.keys(pages)) {
    pages[key].hidden = key !== name;
  }
}

function renderToolList() {
  els.toolList.innerHTML = '';
  for (const tool of TOOLS) {
    const row = document.createElement('li');
    row.className = 'tool-row';
    row.dataset.pkg = tool.pkg;

    row.innerHTML = `
      <span class="tool-icon">${ICONS[tool.id] || ''}</span>
      <span class="tool-info">
        <div class="tool-name">${tool.label}</div>
        <span class="tool-pkg">scoop install ${tool.pkg}</span>
      </span>
      <span class="tool-state" data-role="state">نامشخص</span>
      <span class="tool-check">${CHECK_ICON}</span>
    `;

    row.addEventListener('click', () => toggleTool(tool.pkg));
    els.toolList.appendChild(row);
  }
  updateSelectAllLabel();
}

function toggleTool(pkg) {
  if (busy) return;
  if (selected.has(pkg)) selected.delete(pkg);
  else selected.add(pkg);
  syncToolRows();
  updateSelectAllLabel();
}

function syncToolRows() {
  els.toolList.querySelectorAll('.tool-row').forEach((row) => {
    row.classList.toggle('checked', selected.has(row.dataset.pkg));
  });
}

function updateSelectAllLabel() {
  els.selectAllBtn.textContent = selected.size === TOOLS.length ? 'لغو انتخاب همه' : 'انتخاب همه';
}

function onSelectAllClick() {
  if (busy) return;
  if (selected.size === TOOLS.length) selected.clear();
  else TOOLS.forEach((t) => selected.add(t.pkg));
  syncToolRows();
  updateSelectAllLabel();
}

function setToolState(pkg, text, installed) {
  const row = els.toolList.querySelector(`.tool-row[data-pkg="${pkg}"]`);
  if (!row) return;
  const state = row.querySelector('[data-role="state"]');
  state.textContent = text;
  state.classList.toggle('installed', !!installed);
}

async function startBatch(action) {
  if (busy) return;
  const packages = TOOLS.filter((t) => selected.has(t.pkg)).map((t) => t.pkg);

  if (packages.length === 0) {
    showToast('لطفاً حداقل یک ابزار را انتخاب کنید.', 'warn');
    return;
  }

  if (action === 'uninstall') {
    const names = TOOLS.filter((t) => packages.includes(t.pkg)).map((t) => t.label).join('، ');
    const ok = window.confirm(`موارد زیر حذف شوند؟\n\n${names}`);
    if (!ok) return;
  }

  lastAction = action;
  setBusy(true);
  clearLog();
  setProgress(0, 'آماده‌سازی ...');
  goToPage('progress');

  await window.api.runBatch(action, packages);
  setBusy(false);
}

function setBusy(v) {
  busy = v;
  els.installBtn.disabled = v;
  els.uninstallBtn.disabled = v;
  els.selectAllBtn.disabled = v;
  document.body.style.cursor = v ? 'progress' : 'default';
}

function handleDone(result) {
  const { ok, failed = [], removed, message } = result || {};

  if (message) {
    showDonePage('error', 'کار متوقف شد', message);
    return;
  }

  if (ok) {
    const title = removed ? 'حذف با موفقیت انجام شد' : 'کار به پایان رسید';
    const summary = removed
      ? 'موارد انتخاب‌شده با موفقیت حذف شدند.'
      : 'همه‌ی ابزارهای انتخاب‌شده با موفقیت آماده شدند. برای فعال شدن دستورات، ترمینال را دوباره باز کنید.';
    showDonePage('success', title, summary);
  } else {
    const summary = `موارد زیر با خطا مواجه شدند: ${failed.join('، ')}`;
    showDonePage('warn', 'کار با چند خطا به پایان رسید', summary);
  }
}

function showDonePage(kind, title, summary) {
  const iconMap = { success: CHECK_ICON, warn: WARN_ICON, error: ERROR_ICON };
  els.doneIcon.className = `done-icon done-icon-${kind}`;
  els.doneIcon.innerHTML = iconMap[kind] || CHECK_ICON;
  els.doneTitle.textContent = title;
  els.doneSummary.textContent = summary;
  goToPage('done');
}

function clearLog() {
  els.logView.textContent = '';
}

function appendLog(text) {
  const placeholder = els.logView.querySelector('.log-placeholder');
  if (placeholder) placeholder.remove();

  const lines = text.split(/\r?\n/).filter((l) => l.length > 0);
  for (const line of lines) {
    const span = document.createElement('div');
    span.textContent = line;
    span.dir = /[\u0600-\u06FF]/.test(line) ? 'rtl' : 'ltr';
    if (/^\[\+\]/.test(line) || /successfully|installed|uninstalled/i.test(line)) span.className = 'log-line-ok';
    else if (/^\[-\]|error|failed/i.test(line)) span.className = 'log-line-err';
    else if (/^\[!\]|already/i.test(line)) span.className = 'log-line-warn';
    else if (/^===|^\[scoop\]|^\[\*\]|^\[پیش‌نمایش\]/.test(line)) span.className = 'log-line-head';
    els.logView.appendChild(span);
    updateToolStateFromLine(line);
  }
  els.logView.scrollTop = els.logView.scrollHeight;
}

function updateToolStateFromLine(line) {
  const match = line.match(/'([a-zA-Z0-9_.+-]+)'/);
  if (!match) return;
  const pkg = match[1];
  if (!TOOLS.some((t) => t.pkg === pkg)) return;

  if (/already installed/i.test(line)) setToolState(pkg, 'قبلاً نصب بود', true);
  else if (/installed successfully/i.test(line)) setToolState(pkg, 'نصب شد', true);
  else if (/installing/i.test(line)) setToolState(pkg, 'در حال نصب ...', false);
  else if (/isn't installed/i.test(line)) setToolState(pkg, 'نصب نبود', false);
  else if (/uninstalling/i.test(line)) setToolState(pkg, 'در حال حذف ...', false);
  else if (/was uninstalled/i.test(line)) setToolState(pkg, 'حذف شد', false);
}

function setProgress(percent, status) {
  els.progressFill.style.width = `${Math.max(0, Math.min(100, percent))}%`;
  if (status) els.statusText.textContent = status;
}

function showToast(text, kind = 'info') {
  const el = document.createElement('div');
  el.className = `toast toast-${kind}`;
  el.textContent = text;
  els.toastRoot.appendChild(el);
  setTimeout(() => el.remove(), 5200);
}
