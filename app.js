import {
  createUserByAdmin,
  deleteUserByAdmin,
  ensureUsersInitialized,
  getCurrentSession,
  getUsers,
  isUsernameAvailable,
  loginUser,
  logoutUser,
  registerUser,
  toggleUserActive,
  updatePassword
} from './auth.js?v=22';

import {
  BANKS,
  CHANNELS,
  WALLETS,
  accountDisplayName,
  bankMeta,
  channelOptionsFor,
  getFrequentContacts,
  getWalletStats,
  isOperating,
  parseWalletMessage
} from './peru.js?v=22';

import {
  USD_RATE_EST,
  addCustomCategory,
  addGroup,
  addSpace,
  applyTransaction,
  buildRadarCalendarICS,
  createBlankUserState,
  createInitialState,
  createInstallmentTransactions,
  currencySymbol,
  deleteGroup,
  deleteSpace,
  deleteTransaction,
  evaluatePurchase,
  formatMoney,
  getCashFlowForecast,
  getCategoriesFor,
  getCategoryDonutData,
  getCfoBriefing,
  getDueRadarAlerts,
  getGroupSummary,
  getIncomeSplitPlan,
  getMetrics,
  getMonthlySnapshot,
  getPaymentRadar,
  getSmartComparison,
  getSpaceTransactions,
  loadState,
  markRadarAlertsNotified,
  maskAmount,
  removeCustomCategory,
  savePaydays,
  saveState,
  setActiveSpace,
  setRadarAlertsEnabled,
  suggestCategory,
  syncWithGist,
  updatePreferences,
  updateTransaction,
  upsertSubscription,
  deleteSubscription,
  toggleSubscriptionPaid,
  getSubscriptionsForMonth
} from './store.js?v=22';

import {
  deleteReceipt,
  getReceipt,
  hasReceiptSupport,
  saveReceipt
} from './receipts.js?v=22';

let session = null;
let state = createInitialState();
let currentView = 'dashboard';
let currentTxType = 'expense';
let numpadRaw = '';
let txChannel = null;
let toastTimer = null;
let lastDeleted = null;
let selectedMonth = todayISO().slice(0, 7);
let subMonth = todayISO().slice(0, 7);
let subFlipDir = '';
let subSortBy = 'date';
let radarShowAll = false;
let catTab = 'expense';
let selectedSplitPaydayId = null;
let selectedFcIdx = null;
let lastForecast = null;
let pendingReceiptFile = null;
let activeReceiptObjectUrl = null;
let activeDetailTxId = null;
let selectedDonutCategory = null;
let lastDonutData = null;
let lastAutoSuggestedCat = '';
let pendingDeleteReceiptId = null;

const ACCENT_OPTIONS = [
  { id: 'blue', label: 'Azul' },
  { id: 'emerald', label: 'Esmeralda' },
  { id: 'indigo', label: 'Índigo' },
  { id: 'slate', label: 'Pizarra' },
  { id: 'coral', label: 'Coral' }
];

const CARD_QUICK_PRESETS = [
  { label: 'BCP · Yape', name: 'BCP · Débito', kind: 'debit', bank: 'bcp', wallet: 'yape' },
  { label: 'Interbank · Plin', name: 'Interbank · Débito', kind: 'debit', bank: 'interbank', wallet: 'plin' },
  { label: 'Scotiabank · Plin', name: 'Scotiabank · Débito', kind: 'debit', bank: 'scotiabank', wallet: 'plin' },
  { label: 'BBVA', name: 'BBVA · Débito', kind: 'debit', bank: 'bbva', wallet: '' },
  { label: 'Cuenta Yape', name: 'Cuenta Yape', kind: 'debit', bank: 'bcp', wallet: 'yape' },
  { label: 'Cuenta Plin', name: 'Cuenta Plin', kind: 'debit', bank: 'interbank', wallet: 'plin' }
];

const fmt = (v) => formatMoney(v, state);
const curSym = () => currencySymbol(state);
const maskFmt = (v) => maskAmount(formatMoney(v, state), state.hideBalance, state);

function loadFilters() {
  try {
    return JSON.parse(sessionStorage.getItem('cfo_filters_v1') || '{}');
  } catch {
    return {};
  }
}
const savedFilters = loadFilters();
let txFilterType = savedFilters.type || 'all';
let txAccountFilter = savedFilters.account || 'all';
let txChannelFilter = savedFilters.channel || 'all';
let txSearchQuery = savedFilters.q || '';

function saveFilters() {
  try {
    sessionStorage.setItem(
      'cfo_filters_v1',
      JSON.stringify({ type: txFilterType, account: txAccountFilter, channel: txChannelFilter, q: txSearchQuery })
    );
  } catch {
    // ignore
  }
}

function resetFiltersForUserSwitch() {
  txFilterType = 'all';
  txAccountFilter = 'all';
  txChannelFilter = 'all';
  txSearchQuery = '';
  radarShowAll = false;
  selectedSplitPaydayId = null;
  selectedFcIdx = null;
  lastForecast = null;
  selectedDonutCategory = null;
  lastDonutData = null;
  saveFilters();
}

function sanitizeFiltersForState() {
  if (txAccountFilter !== 'all' && !state.accounts.some((a) => a.id === txAccountFilter)) {
    txAccountFilter = 'all';
    saveFilters();
  }
}

const VIEW_TITLES = {
  dashboard: 'Mi Wallet',
  transactions: 'Movimientos',
  cards: 'Cuentas',
  subscriptions: 'Suscripciones',
  cfo: 'Asesor',
  reports: 'Resumen'
};

const SVG = {
  sun: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`,
  moon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`,
  eye: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`,
  eyeOff: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`,
  plus: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>`,
  send: `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17L17 7"/><path d="M8 7h9v9"/></svg>`,
  swap: `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M7 10h14l-4-4"/><path d="M17 14H3l4 4"/></svg>`,
  dots: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></svg>`,
  income: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>`,
  expense: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17L17 7"/><path d="M8 7h9v9"/></svg>`,
  card: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="3"/><path d="M2 10h20"/></svg>`,
  chip: `<svg width="26" height="20" viewBox="0 0 26 20" fill="none"><rect x="0.75" y="0.75" width="24.5" height="18.5" rx="4.25" fill="rgba(255,255,255,0.22)" stroke="rgba(255,255,255,0.45)" stroke-width="1.2"/><path d="M1 7h24M1 13h24M9 1v18M17 1v18" stroke="rgba(255,255,255,0.35)" stroke-width="1"/></svg>`,
  trash: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>`,
  filter: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="6" x2="20" y2="6"/><line x1="7" y1="12" x2="17" y2="12"/><line x1="10" y1="18" x2="14" y2="18"/></svg>`,
  search: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/></svg>`,
  calendar: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="3"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>`,
  bell: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>`,
  check: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
  clip: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>`,
  spinner: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><circle cx="12" cy="12" r="9" opacity="0.22"/><path d="M12 3a9 9 0 0 1 9 9" stroke-linecap="round"><animateTransform attributeName="transform" type="rotate" from="0 12 12" to="360 12 12" dur="0.75s" repeatCount="indefinite"/></path></svg>`
};

const authScreen = document.getElementById('authScreen');
const appShell = document.getElementById('appShell');
const viewContainer = document.getElementById('viewContainer');
const viewTitle = document.getElementById('viewTitle');
const toastEl = document.getElementById('toast');

function activeUser() {
  return session?.username || '';
}

function showToast(msg, undoCallback = null) {
  clearTimeout(toastTimer);
  toastEl.innerHTML = '';
  const span = document.createElement('span');
  span.textContent = msg;
  toastEl.appendChild(span);
  if (undoCallback) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'toast-undo';
    btn.textContent = 'Deshacer';
    btn.onclick = () => {
      clearTimeout(toastTimer);
      toastEl.classList.remove('show');
      undoCallback();
    };
    toastEl.appendChild(btn);
  }
  toastEl.classList.add('show');
  toastTimer = setTimeout(() => {
    toastEl.classList.remove('show');
    if (pendingDeleteReceiptId) {
      deleteReceipt(pendingDeleteReceiptId).catch(() => {});
      pendingDeleteReceiptId = null;
    }
    lastDeleted = null;
  }, undoCallback ? 5000 : 2500);
}

function revokeActiveReceiptUrl() {
  if (activeReceiptObjectUrl) {
    try {
      URL.revokeObjectURL(activeReceiptObjectUrl);
    } catch {
      // ignore
    }
    activeReceiptObjectUrl = null;
  }
}

function resetPendingReceipt() {
  pendingReceiptFile = null;
  const input = document.getElementById('txReceiptInput');
  const nameEl = document.getElementById('txReceiptName');
  if (input) input.value = '';
  if (nameEl) nameEl.textContent = '';
}

function handleDeleteTx(txId) {
  if (pendingDeleteReceiptId && pendingDeleteReceiptId !== txId) {
    deleteReceipt(pendingDeleteReceiptId).catch(() => {});
    pendingDeleteReceiptId = null;
  }
  const existingTx = state.transactions.find((t) => t.id === txId);
  const hadReceipt = !!existingTx?.hasReceipt;
  const removed = deleteTransaction(state, txId, activeUser());
  if (!removed) return;
  lastDeleted = removed;
  if (hadReceipt) pendingDeleteReceiptId = txId;
  haptic(12);
  render();
  showToast('Movimiento eliminado', () => {
    if (!lastDeleted) return;
    const { tx, index } = lastDeleted;
    lastDeleted = null;
    if (pendingDeleteReceiptId === tx.id) pendingDeleteReceiptId = null;
    applyTransaction(state, tx, activeUser());
    const created = state.transactions.shift();
    if (created) {
      state.transactions.splice(Math.min(index, state.transactions.length), 0, created);
      saveState(state, activeUser());
    }
    showToast('Restaurado');
    render();
  });
}

function todayISO() {
  const d = new Date();
  const offset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offset).toISOString().slice(0, 10);
}

// ---------- AUTH & PLASMA LOCK GATE ----------

function setAuthMode(mode = 'login') {
  const isReg = mode === 'register';
  const loginPane = document.getElementById('authLoginPane');
  const regPane = document.getElementById('authRegisterPane');
  const heading = document.getElementById('authHeading');
  const sub = document.getElementById('authSubtitle');
  const errLogin = document.getElementById('authErrorMsg');
  const errReg = document.getElementById('regErrorMsg');

  if (loginPane) loginPane.hidden = isReg;
  if (regPane) regPane.hidden = !isReg;
  if (errLogin) errLogin.hidden = true;
  if (errReg) errReg.hidden = true;

  if (heading) heading.textContent = isReg ? 'Crear cuenta' : 'Mi Wallet';
  if (sub) {
    sub.textContent = isReg
      ? 'Empieza en segundos'
      : 'Tu dinero, siempre claro';
  }

  document.querySelectorAll('#authModeTabs [data-auth-mode]').forEach((btn) => {
    const active = btn.dataset.authMode === mode;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });
}

function evalPasswordStrength(secret) {
  const s = String(secret || '');
  if (!s) return { level: 0, label: 'Mín. 4 caracteres', cls: '' };
  if (s.length < 4) return { level: 1, label: 'Muy corta', cls: 'err' };
  let score = 1;
  if (s.length >= 6) score++;
  if (/[a-zA-Z]/.test(s) && /[0-9]/.test(s)) score++;
  if (s.length >= 8 && (/[^a-zA-Z0-9]/.test(s) || (/[A-Z]/.test(s) && /[a-z]/.test(s)))) score++;
  const map = {
    1: { label: 'Básica', cls: 'err' },
    2: { label: 'Aceptable', cls: '' },
    3: { label: 'Buena', cls: 'ok' },
    4: { label: 'Fuerte', cls: 'ok' }
  };
  return { level: score, ...map[score] };
}

function renderAuthScreen() {
  applyTheme(document.documentElement.getAttribute('data-theme') || 'light', false);
  const regCur = document.getElementById('regCurrency');
  const regPrefix = document.getElementById('regCurrencyPrefix');
  if (regCur && regPrefix) {
    regPrefix.textContent = regCur.value === 'USD' ? '$' : 'S/';
  }

  document.querySelectorAll('[data-toggle-pass]').forEach((btn) => {
    const input = document.getElementById(btn.dataset.togglePass);
    if (!input) return;
    btn.innerHTML = input.type === 'password' ? SVG.eye : SVG.eyeOff;
    btn.onclick = () => {
      const nextText = input.type === 'password';
      input.type = nextText ? 'text' : 'password';
      btn.innerHTML = nextText ? SVG.eyeOff : SVG.eye;
      input.focus();
    };
  });
}

document.querySelectorAll('#authModeTabs [data-auth-mode]').forEach((btn) => {
  btn.addEventListener('click', () => {
    setAuthMode(btn.dataset.authMode);
    haptic();
  });
});

document.getElementById('authGoRegisterBtn')?.addEventListener('click', () => {
  setAuthMode('register');
  document.getElementById('regDisplayName')?.focus();
});

document.getElementById('authThemeBtn')?.addEventListener('click', () => {
  const cur = document.documentElement.getAttribute('data-theme') || 'light';
  applyTheme(cur === 'light' ? 'dark' : 'light', false);
});

document.getElementById('regUsername')?.addEventListener('input', (e) => {
  const st = isUsernameAvailable(e.target.value);
  const el = document.getElementById('regUserStatus');
  if (!el) return;
  if (!e.target.value.trim()) {
    el.textContent = '';
    el.className = 'auth-field-hint';
    return;
  }
  el.textContent = st.reason;
  el.className = `auth-field-hint ${st.available ? 'ok' : 'err'}`;
});

document.getElementById('regSecret')?.addEventListener('input', (e) => {
  const res = evalPasswordStrength(e.target.value);
  const bar = document.getElementById('regStrengthBar');
  const lbl = document.getElementById('regStrengthLabel');
  if (bar) bar.dataset.level = String(res.level);
  if (lbl) {
    lbl.textContent = res.label;
    lbl.className = `auth-field-hint ${res.cls}`;
  }
  const conf = document.getElementById('regSecretConfirm');
  if (conf && conf.value) conf.dispatchEvent(new Event('input'));
});

document.getElementById('regSecretConfirm')?.addEventListener('input', (e) => {
  const pass = document.getElementById('regSecret')?.value || '';
  const el = document.getElementById('regConfirmStatus');
  if (!el) return;
  if (!e.target.value) {
    el.textContent = '';
    el.className = 'auth-field-hint';
    return;
  }
  const match = e.target.value === pass;
  el.textContent = match ? 'Coincide' : 'No coincide';
  el.className = `auth-field-hint ${match ? 'ok' : 'err'}`;
});

document.getElementById('regInitialBalance')?.addEventListener('input', (e) => {
  e.target.value = sanitizeDecimalInput(e.target.value);
});

document.getElementById('regCurrency')?.addEventListener('change', (e) => {
  const prefix = document.getElementById('regCurrencyPrefix');
  if (prefix) prefix.textContent = e.target.value === 'USD' ? '$' : 'S/';
});

function updateUserIdentityUI() {
  if (!session) return;
  const initial = (session.displayName || session.username || 'U').charAt(0).toUpperCase();
  const topAvatar = document.getElementById('topbarAvatar');
  const topUser = document.getElementById('topbarUsername');
  const sideUser = document.getElementById('sidebarUserLabel');
  if (topAvatar) topAvatar.textContent = initial;
  if (topUser) topUser.textContent = `@${session.username}`;
  if (sideUser) {
    sideUser.textContent = `@${session.username} · ${session.role === 'admin' ? 'Admin' : 'Usuario'}`;
  }
}

function getNotificationStatus() {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

async function dispatchLocalNotification(title, body, tag) {
  if (getNotificationStatus() !== 'granted') return false;
  const opts = {
    body,
    icon: './icon.svg',
    badge: './icon.svg',
    tag: tag || 'mi-wallet-radar',
    renotify: false
  };
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && reg.active && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, opts);
        return true;
      }
    }
  } catch {
    // Fallback to Notification constructor below
  }
  try {
    const n = new Notification(title, opts);
    n.onclick = () => {
      try {
        window.focus();
      } catch {
        // ignore
      }
      switchView('cards');
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}

async function checkAndNotifyRadarAlerts({ force = false, silent = true } = {}) {
  if (!session || !state?.radarAlerts?.enabled) return 0;
  if (getNotificationStatus() !== 'granted') return 0;
  const due = getDueRadarAlerts(state, { force });
  if (due.length === 0) {
    if (!silent) showToast('Sin pagos en las próximas 48h');
    return 0;
  }

  const sentKeys = [];
  if (due.length <= 3) {
    for (const entry of due) {
      const ok = await dispatchLocalNotification(entry.title, entry.body, entry.alertKey);
      if (ok) sentKeys.push(entry.alertKey);
    }
  } else {
    const names = due.slice(0, 2).map((d) => d.item.name).join(', ');
    const title = `${due.length} pagos próximos`;
    const body = `${names} y ${due.length - 2} más vencen en ≤ 48h.`;
    const ok = await dispatchLocalNotification(title, body, `radar-batch-${todayISO()}`);
    if (ok) sentKeys.push(...due.map((d) => d.alertKey));
  }

  if (sentKeys.length > 0) {
    markRadarAlertsNotified(state, sentKeys, activeUser());
  }
  return sentKeys.length;
}

async function handleToggleRadarAlerts() {
  const status = getNotificationStatus();
  if (status === 'unsupported') {
    showToast('Sin soporte aquí · usa Calendario .ics');
    return;
  }
  if (status === 'denied') {
    showToast('Bloqueado en navegador · usa Calendario .ics');
    return;
  }
  if (state.radarAlerts?.enabled && status === 'granted') {
    setRadarAlertsEnabled(state, false, activeUser());
    haptic();
    showToast('Avisos desactivados');
    render();
    return;
  }

  let perm = status;
  if (perm === 'default') {
    try {
      perm = await Notification.requestPermission();
    } catch {
      perm = 'denied';
    }
  }
  if (perm !== 'granted') {
    setRadarAlertsEnabled(state, false, activeUser());
    showToast('Permiso denegado · usa Calendario .ics');
    render();
    return;
  }

  setRadarAlertsEnabled(state, true, activeUser());
  haptic(12);
  const sent = await checkAndNotifyRadarAlerts({ force: true, silent: true });
  showToast(
    sent > 0
      ? `Avisos activos · ${sent === 1 ? '1 enviado' : `${sent} enviados`}`
      : 'Avisos 48h activados'
  );
  render();
}

function exportRadarICS(items, filename = 'mi-wallet-pagos.ics') {
  const ics = buildRadarCalendarICS(items, {
    hideBalance: !!state.hideBalance,
    leadHours: state.radarAlerts?.leadHours || 48
  });
  if (!ics) {
    showToast('Sin vencimientos para exportar');
    return;
  }
  downloadFile(filename, ics, 'text/calendar;charset=utf-8');
  haptic(12);
  showToast('Calendario .ics listo (aviso 48h)');
}

async function bootApp() {
  await ensureUsersInitialized();
  getCurrentSession();
  logoutUser();
  session = null;
  try {
    localStorage.removeItem('cfo_plasma_session_v1');
    sessionStorage.removeItem('cfo_plasma_session_v1');
  } catch {
    // ignore storage errors
  }
  appShell.hidden = true;
  authScreen.hidden = false;
  renderAuthScreen();
}

document.getElementById('authForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const uInput = document.getElementById('authUsername').value;
  const sInput = document.getElementById('authSecret').value;
  const submitBtn = document.getElementById('authSubmitBtn');
  const errEl = document.getElementById('authErrorMsg');

  if (errEl) errEl.hidden = true;
  submitBtn.disabled = true;
  submitBtn.innerHTML = `${SVG.spinner} <span>Entrando...</span>`;

  const res = await loginUser(uInput, sInput);
  submitBtn.disabled = false;
  if (!res.ok) {
    submitBtn.classList.remove('plasma-error');
    void submitBtn.offsetWidth;
    submitBtn.classList.add('plasma-error');
    submitBtn.textContent = 'Entrar';
    if (errEl) {
      errEl.textContent = res.error;
      errEl.hidden = false;
    }
    setTimeout(() => submitBtn.classList.remove('plasma-error'), 650);
    return;
  }

  submitBtn.textContent = 'Entrar';
  document.getElementById('authSecret').value = '';
  session = res.user;
  const userObj = getUsers().find((x) => x.username === session.username);
  state = loadState(session.username, userObj);
  resetFiltersForUserSwitch();
  currentView = window.location.hash === '#radar' ? 'cards' : 'dashboard';
  document.querySelectorAll('.nav-item, .bottom-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === currentView);
  });
  authScreen.hidden = true;
  appShell.hidden = false;
  updateUserIdentityUI();
  showToast(`Hola, ${session.displayName}`);
  render();
  checkAndNotifyRadarAlerts({ silent: true });
});

document.getElementById('registerForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const displayName = document.getElementById('regDisplayName').value.trim();
  const username = document.getElementById('regUsername').value.trim();
  const secret = document.getElementById('regSecret').value;
  const secretConfirm = document.getElementById('regSecretConfirm').value;
  const currency = document.getElementById('regCurrency')?.value === 'USD' ? 'USD' : 'PEN';
  const initialBalance = Number(sanitizeDecimalInput(document.getElementById('regInitialBalance').value)) || 0;
  const submitBtn = document.getElementById('regSubmitBtn');
  const errEl = document.getElementById('regErrorMsg');

  if (errEl) errEl.hidden = true;
  if (secret !== secretConfirm) {
    if (errEl) {
      errEl.textContent = 'Las claves no coinciden.';
      errEl.hidden = false;
    }
    document.getElementById('regSecretConfirm').focus();
    return;
  }

  submitBtn.disabled = true;
  submitBtn.innerHTML = `${SVG.spinner} <span>Creando...</span>`;

  const res = await registerUser({ username, displayName, secret, currency, initialBalance });
  submitBtn.disabled = false;
  if (!res.ok) {
    submitBtn.textContent = 'Crear cuenta';
    if (errEl) {
      errEl.textContent = res.error;
      errEl.hidden = false;
    }
    return;
  }

  submitBtn.textContent = 'Crear cuenta';
  e.target.reset();
  const regPrefix = document.getElementById('regCurrencyPrefix');
  if (regPrefix) regPrefix.textContent = 'S/';
  session = res.user;
  state = loadState(session.username, res.userObj);
  resetFiltersForUserSwitch();
  currentView = 'dashboard';
  document.querySelectorAll('.nav-item, .bottom-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === 'dashboard');
  });
  authScreen.hidden = true;
  appShell.hidden = false;
  setAuthMode('login');
  updateUserIdentityUI();
  showToast(`Bienvenido, ${session.displayName}`);
  render();
});

// ---------- MULTI-USER & SECURITY MODAL ----------

function openUsersModal() {
  if (!session) return;
  const modal = document.getElementById('usersModal');
  modal.hidden = false;
  renderUsersModalContent();
}

function renderUsersModalContent() {
  const wrap = document.getElementById('usersModalContent');
  if (!wrap || !session) return;
  const isAdmin = session.role === 'admin';
  const users = getUsers();

  wrap.innerHTML = `
    <div class="tx-row" style="background:var(--surface)">
      <div class="tx-left">
        <div class="user-avatar-dot" style="width:38px;height:38px;font-size:0.95rem">
          ${(session.displayName || session.username).charAt(0).toUpperCase()}
        </div>
        <div>
          <div class="tx-desc">${esc(session.displayName)} <span class="badge ${isAdmin ? 'badge-primary' : 'badge-neutral'}">${isAdmin ? 'Admin' : 'Usuario'}</span></div>
          <div class="tx-sub">@${esc(session.username)} · Local</div>
        </div>
      </div>
      <button type="button" class="btn btn-sm btn-danger" id="lockSessionBtn">Salir</button>
    </div>

    <form id="changePassForm" class="card" style="padding:14px">
      <div style="font-size:0.84rem;font-weight:700;margin-bottom:8px">Cambiar clave</div>
      <div style="display:flex;gap:8px">
        <input type="password" id="newOwnPass" required minlength="4" placeholder="Nueva clave (mín. 4)" style="flex:1;min-height:40px;background:var(--surface-strong);border:1px solid var(--border);border-radius:12px;padding:8px 12px;color:var(--text)" />
        <button type="submit" class="btn btn-sm btn-ink">Guardar</button>
      </div>
    </form>

    ${
      isAdmin
        ? `
      <form id="createUserForm" class="card form-stack" style="padding:14px">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <span style="font-size:0.88rem;font-weight:700">Nuevo usuario</span>
          <span class="badge badge-accent">Admin</span>
        </div>
        <div class="form-row">
          <label class="field">
            <span>Usuario</span>
            <input type="text" id="newUsername" required placeholder="ej. ana" autocapitalize="none" />
          </label>
          <label class="field">
            <span>Nombre</span>
            <input type="text" id="newDisplayName" required placeholder="Ej. Ana" />
          </label>
        </div>
        <div class="form-row">
          <label class="field">
            <span>Clave / PIN</span>
            <input type="password" id="newUserPass" required minlength="4" placeholder="Mín. 4 dígitos" />
          </label>
          <label class="field">
            <span>Saldo inicial (${curSym()})</span>
            <input type="number" step="0.01" min="0" id="newUserBalance" value="0" inputmode="decimal" />
          </label>
        </div>
        <label class="field">
          <span>Rol</span>
          <select id="newUserRole">
            <option value="user">Usuario</option>
            <option value="admin">Admin</option>
          </select>
        </label>
        <button type="submit" class="btn btn-ink btn-sm btn-full">+ Crear</button>
      </form>

      <div style="font-size:0.84rem;font-weight:700;margin-top:4px">Usuarios (${users.length})</div>
      <div class="list-stack">
        ${users
          .map(
            (u) => `
          <div class="tx-row">
            <div>
              <div class="tx-desc">
                ${esc(u.displayName)} <span class="mono" style="font-weight:500;color:var(--text-muted)">@${esc(u.username)}</span>
              </div>
              <div class="tx-sub">
                ${u.role === 'admin' ? 'Admin' : 'Usuario'} · ${u.active === false ? 'Bloqueado' : 'Activo'}
              </div>
            </div>
            <div style="display:flex;gap:6px">
              ${
                u.username !== session.username
                  ? `
                    <button type="button" class="btn btn-sm btn-ghost" data-toggle-user="${esc(u.username)}">
                      ${u.active === false ? 'Activar' : 'Bloquear'}
                    </button>
                    <button type="button" class="tx-del" data-remove-user="${esc(u.username)}" aria-label="Eliminar">
                      ${SVG.trash}
                    </button>
                  `
                  : `<span class="badge badge-accent">Tú</span>`
              }
            </div>
          </div>
        `
          )
          .join('')}
      </div>
    `
        : ''
    }
  `;

  document.getElementById('lockSessionBtn').onclick = () => {
    document.getElementById('usersModal').hidden = true;
    resetFiltersForUserSwitch();
    logoutUser();
    bootApp();
  };

  document.getElementById('changePassForm').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const val = document.getElementById('newOwnPass').value;
      await updatePassword(session.username, val);
      document.getElementById('newOwnPass').value = '';
      showToast('Clave actualizada');
    } catch (err) {
      alert(err.message);
    }
  };

  const createForm = document.getElementById('createUserForm');
  if (createForm) {
    createForm.onsubmit = async (e) => {
      e.preventDefault();
      try {
        const created = await createUserByAdmin(session, {
          username: document.getElementById('newUsername').value,
          displayName: document.getElementById('newDisplayName').value,
          secret: document.getElementById('newUserPass').value,
          role: document.getElementById('newUserRole').value,
          initialBalance: document.getElementById('newUserBalance').value
        });
        // Provision fresh vault for the newly created user
        loadState(created.username, created);
        showToast(`Usuario @${created.username} creado`);
        renderUsersModalContent();
      } catch (err) {
        alert(err.message);
      }
    };
  }

  wrap.querySelectorAll('[data-toggle-user]').forEach((btn) => {
    btn.onclick = () => {
      toggleUserActive(session, btn.dataset.toggleUser);
      renderUsersModalContent();
    };
  });

  wrap.querySelectorAll('[data-remove-user]').forEach((btn) => {
    btn.onclick = () => {
      const target = btn.dataset.removeUser;
      if (confirm(`¿Eliminar permanentemente a @${target} y su cuenta?`)) {
        deleteUserByAdmin(session, target);
        showToast(`@${target} eliminado`);
        renderUsersModalContent();
      }
    };
  });
}

// ---------- THEME ENGINE ----------

function resolveTheme(pref) {
  if (pref === 'system') {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  return pref === 'light' ? 'light' : 'dark';
}

function applyTheme(pref, persist = false) {
  const themePref = pref || state.theme || 'light';
  const resolved = resolveTheme(themePref);
  const accent = session ? state.accent || 'blue' : 'blue';
  document.documentElement.setAttribute('data-theme', resolved);
  document.documentElement.setAttribute('data-accent', accent);

  const meta = document.getElementById('metaThemeColor');
  if (meta) meta.setAttribute('content', resolved === 'light' ? '#F2F5F8' : '#0B1F3B');

  const btn = document.getElementById('themeToggleBtn');
  if (btn) btn.innerHTML = resolved === 'light' ? SVG.moon : SVG.sun;
  const authBtn = document.getElementById('authThemeBtn');
  if (authBtn) authBtn.innerHTML = resolved === 'light' ? SVG.moon : SVG.sun;

  if (persist) {
    state.theme = themePref;
    saveState(state, activeUser());
  }
}

window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
  if (state.theme === 'system') applyTheme('system', false);
});

// ---------- 60FPS COUNTER INTERPOLATION ----------

function animateCounters() {
  if (state.hideBalance) return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.querySelectorAll('[data-count-to]').forEach((el) => {
    const target = Number(el.dataset.countTo) || 0;
    const prefix = el.dataset.prefix || '';
    if (reduced) {
      el.textContent = prefix + fmt(target);
      return;
    }
    const duration = 420;
    const t0 = performance.now();
    function frame(now) {
      const p = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = prefix + fmt(target * eased);
      if (p < 1) requestAnimationFrame(frame);
      else el.textContent = prefix + fmt(target);
    }
    requestAnimationFrame(frame);
  });
}

function updateSyncStatusUI() {
  const el = document.getElementById('sidebarSyncStatus');
  if (!el) return;
  const { token, gistId, lastSync } = state.syncConfig || {};
  if (token && gistId) {
    const timeStr = lastSync
      ? new Date(lastSync).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })
      : 'Activo';
    el.innerHTML = `<span class="dot online"></span><span>Sync (${timeStr})</span>`;
  } else {
    el.innerHTML = `<span class="dot offline"></span><span>Local</span>`;
  }
}

function switchView(view) {
  currentView = view;
  viewTitle.textContent = VIEW_TITLES[view] || 'Mi Wallet';
  document.querySelectorAll('.nav-item, .bottom-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === view);
  });
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ---------- DASHBOARD-DESIGN-SKILL VISUALIZATIONS ----------

function renderBulletGraph({ title, valueLabel, fillPct, targetPct, safeZonePct = 30, color, leftLegend, rightLegend }) {
  const clampedFill = Math.max(0, Math.min(100, fillPct));
  const clampedTarget = Math.max(0, Math.min(100, targetPct));
  const alreadyMasked = String(valueLabel || '').includes('••••');
  const maskClass = state.hideBalance && !alreadyMasked ? 'balance-masked' : '';
  return `
    <div class="bullet-wrap">
      <div class="bullet-head">
        <span style="font-weight:600">${title}</span>
        <span class="mono ${maskClass}" style="font-weight:700">${valueLabel}</span>
      </div>
      <div class="bullet-track">
        <div class="bullet-zone-safe" style="width:${safeZonePct}%"></div>
        <div class="bullet-fill" style="width:${clampedFill}%;background:${color}"></div>
        <div class="bullet-target" style="left:${clampedTarget}%" title="Meta / Límite"></div>
      </div>
      <div class="bullet-legend">
        <span>${leftLegend}</span>
        <span>${rightLegend}</span>
      </div>
    </div>
  `;
}

function buildSmoothSvgPath(coords, minY, maxY) {
  if (!coords.length) return '';
  if (coords.length === 1) return `M ${coords[0].x.toFixed(1)},${coords[0].y.toFixed(1)}`;
  const clamp = (v) => Math.max(minY, Math.min(maxY, v));
  let d = `M ${coords[0].x.toFixed(1)},${coords[0].y.toFixed(1)}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[Math.max(0, i - 1)];
    const p1 = coords[i];
    const p2 = coords[i + 1];
    const p3 = coords[Math.min(coords.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = clamp(p1.y + (p2.y - p0.y) / 6);
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = clamp(p2.y - (p3.y - p1.y) / 6);
    d += ` C ${cp1x.toFixed(1)},${cp1y.toFixed(1)} ${cp2x.toFixed(1)},${cp2y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
  }
  return d;
}

function formatFcShortDate(iso) {
  if (!iso || typeof iso !== 'string') return '';
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString('es-PE', { day: 'numeric', month: 'short' }).replace('.', '');
}

function renderFcScrubInner(fc, activeIdx) {
  const pt = fc.points[activeIdx] || fc.points[0];
  if (!pt) return '';
  const hide = !!state.hideBalance;
  const dateLbl = pt.idx === 0 ? `Hoy · ${pt.label || formatFcShortDate(pt.dateISO)}` : (pt.label || formatFcShortDate(pt.dateISO));
  const evs = Array.isArray(pt.events) ? pt.events : [];
  const evSummary = evs.length
    ? evs.map((e) => String(e.label || '').replace(/^Tarjeta\s+/i, '').trim()).filter(Boolean).slice(0, 2).join(', ')
    : 'Sin movimientos';
  const deltaNum = Number(pt.delta) || 0;
  const deltaText =
    deltaNum === 0
      ? ''
      : hide
      ? maskFmt(Math.abs(deltaNum))
      : `${deltaNum > 0 ? '+' : '-'}${fmt(Math.abs(deltaNum))}`;
  const deltaCls = deltaNum > 0 ? 'text-accent' : deltaNum < 0 ? 'text-danger' : '';

  return `
    <span style="display:inline-flex;align-items:center;gap:5px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
      <strong>${esc(dateLbl)}</strong>
      <span style="opacity:0.5">·</span>
      <span style="overflow:hidden;text-overflow:ellipsis">${esc(evSummary)}</span>
    </span>
    <span style="display:inline-flex;align-items:center;gap:8px;flex-shrink:0">
      ${deltaText ? `<span class="${deltaCls} tabular" style="font-weight:600">${deltaText}</span>` : ''}
      <span class="tabular" style="font-weight:700">${maskFmt(pt.balance)}</span>
    </span>
  `;
}

function renderCashFlowForecast() {
  const fc = getCashFlowForecast(state, 30);
  lastForecast = fc;
  const hide = !!state.hideBalance;
  const points = Array.isArray(fc.points) && fc.points.length ? fc.points : [{ idx: 0, dateISO: todayISO(), label: 'Hoy', balance: fc.startCash || 0, delta: 0, events: [] }];
  const keyEvents = Array.isArray(fc.keyEvents) ? fc.keyEvents : [];

  const validSelected =
    selectedFcIdx !== null && points.some((p) => p.idx === selectedFcIdx)
      ? selectedFcIdx
      : keyEvents.length > 0
      ? keyEvents[0].idx
      : 0;

  const netDelta = Number(fc.netDelta) || 0;
  const deltaTone = netDelta >= 0 ? 'up' : 'down';
  const deltaPillText = hide
    ? maskFmt(Math.abs(netDelta))
    : `${netDelta >= 0 ? '+' : '-'}${fmt(Math.abs(netDelta))}`;

  const w = 360;
  const h = 132;
  const padL = 10;
  const padR = 10;
  const padT = 18;
  const padB = 26;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const baseY = padT + plotH;

  const vals = points.map((p) => Number(p.balance) || 0);
  const rawMin = Math.min(...vals);
  const rawMax = Math.max(...vals);
  const span = rawMax - rawMin;
  const yMin = span < 1 ? Math.max(0, rawMin - Math.max(100, Math.abs(rawMin) * 0.12)) : rawMin - span * 0.14;
  const yMax = span < 1 ? rawMax + Math.max(100, Math.abs(rawMax) * 0.12) : rawMax + span * 0.16;
  const yRange = Math.max(1, yMax - yMin);

  const stepX = points.length > 1 ? plotW / (points.length - 1) : 0;
  const coords = points.map((p, i) => {
    const x = padL + i * stepX;
    const y = padT + plotH - (((Number(p.balance) || 0) - yMin) / yRange) * plotH;
    return { ...p, x, y };
  });

  const linePath = buildSmoothSvgPath(coords, padT - 4, baseY + 2);
  const lastC = coords[coords.length - 1];
  const firstC = coords[0];
  const areaPath = `${linePath} L ${lastC.x.toFixed(1)},${baseY.toFixed(1)} L ${firstC.x.toFixed(1)},${baseY.toFixed(1)} Z`;

  const midIdx = Math.floor((coords.length - 1) / 2);
  const ticks = [
    { x: firstC.x, anchor: 'start', text: firstC.idx === 0 ? 'Hoy' : firstC.label || formatFcShortDate(firstC.dateISO) },
    { x: coords[midIdx].x, anchor: 'middle', text: coords[midIdx].label || formatFcShortDate(coords[midIdx].dateISO) },
    { x: lastC.x, anchor: 'end', text: lastC.label || formatFcShortDate(lastC.dateISO) }
  ];

  const activeCoord = coords.find((c) => c.idx === validSelected) || coords[0];

  const eventDots = coords
    .map((c) => {
      const evs = Array.isArray(c.events) ? c.events : [];
      if (!evs.length) return '';
      const hasIn = evs.some((e) => e.kind === 'in');
      const hasOut = evs.some((e) => e.kind === 'out');
      const dotColor = hasIn && !hasOut ? 'var(--accent)' : hasOut && !hasIn ? 'var(--danger)' : (Number(c.delta) >= 0 ? 'var(--accent)' : 'var(--danger)');
      return `<circle class="fc-dot" cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="3.6" fill="${dotColor}" stroke="var(--surface-solid)" stroke-width="1.6" />`;
    })
    .join('');

  const hitW = points.length > 1 ? stepX : plotW;
  const hitBands = coords
    .map((c, i) => {
      const rx = i === 0 ? 0 : c.x - hitW / 2;
      const rw = i === 0 || i === coords.length - 1 ? hitW / 2 + (i === 0 ? padL : padR) : hitW;
      return `<rect class="fc-hit" x="${Math.max(0, rx).toFixed(1)}" y="0" width="${rw.toFixed(1)}" height="${baseY + 4}" data-fc-idx="${c.idx}" data-fc-x="${c.x.toFixed(1)}" data-fc-y="${c.y.toFixed(1)}" aria-label="${esc(c.label || c.dateISO)}" />`;
    })
    .join('');

  const eventsRow = keyEvents.length
    ? `<div class="fc-events-row">
        ${keyEvents
          .map((ev) => {
            const sign = ev.kind === 'in' ? '+' : '-';
            const shortName = String(ev.label || '').replace(/^Tarjeta\s+/i, '').trim();
            const isActive = ev.idx === validSelected;
            return `<button type="button" class="fc-event-chip ${ev.kind} ${isActive ? 'active' : ''}" data-fc-idx="${ev.idx}">${sign}${esc(ev.shortDate || formatFcShortDate(ev.dateISO))} ${esc(shortName)}</button>`;
          })
          .join('')}
       </div>`
    : `<div class="fc-events-row"><span class="kpi-sub">Sin cobros ni vencimientos en los próximos 30 días.</span></div>`;

  return `
    <div class="card fc-card" id="fcCard">
      <div class="fc-head">
        <h3 class="card-title">Tu dinero en 30 días</h3>
        <span class="fc-delta-pill ${deltaTone} tabular">${deltaPillText}</span>
      </div>

      <div class="fc-stats-row">
        <div class="fc-stat">
          <span class="fc-stat-label">Hoy</span>
          <span class="fc-stat-val tabular">${maskFmt(fc.startCash)}</span>
        </div>
        <div class="fc-stat">
          <span class="fc-stat-label">Mínimo</span>
          <span class="fc-stat-val tabular ${Number(fc.minPoint?.balance) < 0 ? 'text-danger' : ''}">${maskFmt(fc.minPoint?.balance ?? fc.startCash)}</span>
        </div>
        <div class="fc-stat">
          <span class="fc-stat-label">En 30 días</span>
          <span class="fc-stat-val tabular">${maskFmt(fc.endCash)}</span>
        </div>
      </div>

      <div class="fc-chart-wrap">
        <svg viewBox="0 0 ${w} ${h}" class="fc-svg" role="img" aria-label="Proyección de dinero en 30 días">
          <defs>
            <linearGradient id="fcAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="var(--primary)" stop-opacity="0.22"/>
              <stop offset="100%" stop-color="var(--primary)" stop-opacity="0.01"/>
            </linearGradient>
          </defs>
          <line x1="${padL}" y1="${padT + plotH * 0.5}" x2="${w - padR}" y2="${padT + plotH * 0.5}" stroke="var(--chart-grid)" stroke-dasharray="3 4" />
          <line x1="${padL}" y1="${baseY}" x2="${w - padR}" y2="${baseY}" stroke="var(--chart-grid)" stroke-dasharray="3 3" />
          <path d="${areaPath}" fill="url(#fcAreaGrad)" class="fc-area" />
          <path d="${linePath}" pathLength="1" fill="none" stroke="var(--primary)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" class="fc-line" />
          <line id="fcCrosshair" class="fc-crosshair" x1="${activeCoord.x.toFixed(1)}" y1="${padT - 4}" x2="${activeCoord.x.toFixed(1)}" y2="${baseY}" stroke="var(--primary)" stroke-dasharray="2 3" stroke-opacity="0.55" />
          ${eventDots}
          <circle id="fcActiveRing" cx="${activeCoord.x.toFixed(1)}" cy="${activeCoord.y.toFixed(1)}" r="6.5" fill="var(--primary)" fill-opacity="0.18" stroke="var(--primary)" stroke-width="2" />
          ${ticks
            .map(
              (t) => `<text x="${t.x.toFixed(1)}" y="${h - 7}" text-anchor="${t.anchor}" fill="var(--text-muted)" font-size="9.5" font-weight="500">${esc(t.text)}</text>`
            )
            .join('')}
          ${hitBands}
        </svg>
      </div>

      <div class="fc-scrub-pill" id="fcScrubPill" role="status" aria-live="polite">
        ${renderFcScrubInner(fc, validSelected)}
      </div>

      ${eventsRow}
    </div>
  `;
}

function updateForecastSelection(idx) {
  if (!lastForecast || !Array.isArray(lastForecast.points)) return;
  const targetIdx = Number(idx);
  if (!lastForecast.points.some((p) => p.idx === targetIdx)) return;
  selectedFcIdx = targetIdx;

  const pill = document.getElementById('fcScrubPill');
  if (pill) pill.innerHTML = renderFcScrubInner(lastForecast, targetIdx);

  const hit = document.querySelector(`rect[data-fc-idx="${targetIdx}"]`);
  const crosshair = document.getElementById('fcCrosshair');
  const ring = document.getElementById('fcActiveRing');
  if (hit) {
    const x = hit.dataset.fcX;
    const y = hit.dataset.fcY;
    if (crosshair && x) {
      crosshair.setAttribute('x1', x);
      crosshair.setAttribute('x2', x);
    }
    if (ring && x && y) {
      ring.setAttribute('cx', x);
      ring.setAttribute('cy', y);
    }
  }

  document.querySelectorAll('.fc-event-chip').forEach((chip) => {
    chip.classList.toggle('active', Number(chip.dataset.fcIdx) === targetIdx);
  });
}

function render28DayHeatmap(dailyCap) {
  const cells = [];
  const todayStr = todayISO();
  const base = new Date();
  for (let i = 27; i >= 0; i--) {
    const d = new Date(base);
    d.setDate(base.getDate() - i);
    const offset = d.getTimezoneOffset() * 60000;
    const iso = new Date(d.getTime() - offset).toISOString().slice(0, 10);
    const spent = state.transactions
      .filter((t) => t.date === iso && t.type === 'expense')
      .reduce((s, t) => s + t.amount, 0);
    let lvl = '';
    const cap = Math.max(20, dailyCap || 50);
    if (spent > 0 && spent <= cap * 0.5) lvl = 'lvl-1';
    else if (spent > cap * 0.5 && spent <= cap) lvl = 'lvl-2';
    else if (spent > cap && spent <= cap * 1.5) lvl = 'lvl-3';
    else if (spent > cap * 1.5) lvl = 'lvl-4';

    cells.push(`
      <button type="button" class="heat-cell ${lvl} ${iso === todayStr ? 'today' : ''}" data-heat-info="${iso} · Gasto ${fmt(spent)}" aria-label="${iso}: ${fmt(spent)}">
        <span>${iso.slice(8, 10)}</span>
      </button>
    `);
  }
  return `<div class="heatmap-grid">${cells.join('')}</div>`;
}

// ---------- PERU: BANCOS, YAPE & PLIN ----------

function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function bankDot(acc) {
  const b = bankMeta(acc);
  const color = b ? b.color : '#64748B';
  const label = b ? b.short : '··';
  return `<span class="acc-pill-dot" style="background:${color};background:radial-gradient(circle at 30% 28%, color-mix(in srgb, ${color} 55%, #fff), ${color})">${label}</span>`;
}

function bankStyle(acc) {
  const b = bankMeta(acc);
  if (!b) return '';
  return `background:${b.color};background:linear-gradient(135deg, ${b.color} 0%, color-mix(in srgb, ${b.color} 45%, #000) 100%);`;
}

function debitPillLabel(acc) {
  const b = bankMeta(acc);
  if (!b) return 'Mi Wallet · PEN';
  return acc.wallet && WALLETS[acc.wallet] ? `${b.name} · ${WALLETS[acc.wallet].name}` : b.name;
}

function channelPill(tx) {
  if (tx.channel !== 'yape' && tx.channel !== 'plin') return '';
  const c = CHANNELS[tx.channel];
  return `<span class="ch-pill" style="--ch:${c.color}">${c.label}</span>`;
}

function renderBankPills(maskClass) {
  return state.accounts
    .filter(isOperating)
    .map((a) => {
      const b = bankMeta(a);
      const w = state.enableWallets !== false && a.wallet && WALLETS[a.wallet] ? ` · ${WALLETS[a.wallet].name}` : '';
      return `
        <button class="acc-pill ${txAccountFilter === a.id ? 'is-selected' : ''}" data-filter-account="${a.id}" aria-label="Ver movimientos de ${esc(accountDisplayName(a))}">
          ${bankDot(a)}
          <span class="acc-pill-meta">
            <span class="acc-pill-label">${esc(b ? b.name : accountDisplayName(a))}${w}</span>
            <span class="acc-pill-val ${maskClass}">${maskFmt(a.balance)}</span>
          </span>
        </button>`;
    })
    .join('');
}

function renderWalletsCard() {
  const stats = getWalletStats(state);
  const totalCount = stats.yape.count + stats.plin.count;
  const mask = state.hideBalance ? 'balance-masked' : '';
  const rows = ['yape', 'plin']
    .map((k) => {
      const s = stats[k];
      const owners = state.accounts
        .filter((a) => a.wallet === k && isOperating(a))
        .map((a) => (bankMeta(a) ? bankMeta(a).name : accountDisplayName(a)));
      const total = s.sent + s.received;
      const recvPct = total > 0 ? (s.received / total) * 100 : 0;
      const bar =
        total > 0
          ? `<span style="width:${recvPct}%;background:var(--accent)"></span><span style="flex:1;background:var(--danger)"></span>`
          : '';
      return `
        <button type="button" class="wallet-row" data-filter-channel="${k}" aria-label="Ver movimientos de ${WALLETS[k].name}">
          <span class="wallet-orb" style="background:${WALLETS[k].color};background:radial-gradient(circle at 30% 28%, color-mix(in srgb, ${WALLETS[k].color} 55%, #fff), ${WALLETS[k].color})">${WALLETS[k].name[0]}</span>
          <span class="wallet-main">
            <span class="wallet-name">${WALLETS[k].name}<small>${esc(owners.join(' · ') || 'Sin vincular')}</small></span>
            <span class="wallet-bar">${bar}</span>
            <span class="wallet-nums ${mask}">
              <span class="text-accent">+${maskFmt(s.received)}</span>
              <span class="text-danger">-${maskFmt(s.sent)}</span>
            </span>
          </span>
        </button>`;
    })
    .join('');

  return `
    <section class="card">
      <div class="card-header">
        <h3 class="card-title">Yape y Plin</h3>
        <span class="badge badge-neutral">${totalCount}</span>
      </div>
      <div class="wallets-grid">${rows}</div>
      ${
        totalCount === 0
          ? `<p class="kpi-sub" style="margin-top:10px">Registra pagos o pega un aviso.</p>`
          : ''
      }
    </section>`;
}

function getScopedSpaceTx() {
  if (typeof getSpaceTransactions === 'function') {
    return getSpaceTransactions(state);
  }
  const active = state.activeSpaceId || 'personal';
  if (active === 'all') return state.transactions;
  return state.transactions.filter((t) => (t.spaceId || 'personal') === active);
}

function getScopedStateForSpace() {
  return { ...state, transactions: getScopedSpaceTx() };
}

function renderSpacesStrip() {
  const spaces = Array.isArray(state.spaces) && state.spaces.length
    ? state.spaces
    : [{ id: 'personal', name: 'Personal', color: '#2F5D8C' }];
  const activeId = state.activeSpaceId || 'personal';
  const showAll = spaces.length > 1;
  return `
    <div class="spaces-strip" role="tablist" aria-label="Espacios">
      ${
        showAll
          ? `<button type="button" role="tab" aria-selected="${activeId === 'all'}" class="space-pill ${activeId === 'all' ? 'active' : ''}" data-space-id="all">Todos</button>`
          : ''
      }
      ${spaces
        .map(
          (sp) => `
          <button type="button" role="tab" aria-selected="${activeId === sp.id}" class="space-pill ${activeId === sp.id ? 'active' : ''}" data-space-id="${esc(sp.id)}">
            ${esc(sp.name)}
          </button>`
        )
        .join('')}
      <button type="button" class="space-add-btn" id="addSpaceBtn" aria-label="Crear espacio">+ Espacio</button>
    </div>
  `;
}

function getScopedTransactions() {
  return getScopedSpaceTx().filter((t) => {
    const accOk =
      txAccountFilter === 'all' ||
      t.accountId === txAccountFilter ||
      t.targetAccountId === txAccountFilter;
    const chOk = txChannelFilter === 'all' || t.channel === txChannelFilter;
    return accOk && chOk;
  });
}

function getActiveTxFilterCount() {
  let n = 0;
  if (txFilterType !== 'all') n += 1;
  if (txAccountFilter !== 'all') n += 1;
  if (txChannelFilter !== 'all') n += 1;
  return n;
}

function getTxCategoryVisual(tx) {
  if (tx.type === 'income') {
    return {
      svg: SVG.income,
      bg: 'var(--accent-soft)',
      fg: 'var(--accent)'
    };
  }
  if (tx.type === 'payment') {
    return {
      svg: SVG.card,
      bg: 'var(--primary-soft)',
      fg: 'var(--primary)'
    };
  }
  if (tx.type === 'transfer') {
    return {
      svg: SVG.swap,
      bg: 'var(--primary-soft)',
      fg: 'var(--primary)'
    };
  }
  const cat = String(tx.category || '').toLowerCase();
  if (cat.includes('aliment') || cat.includes('comida')) {
    return {
      svg: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8h1a4 4 0 0 1 0 8h-1"/><path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z"/><line x1="6" y1="1" x2="6" y2="4"/><line x1="10" y1="1" x2="10" y2="4"/><line x1="14" y1="1" x2="14" y2="4"/></svg>`,
      bg: 'var(--warn-soft)',
      fg: 'var(--warn)'
    };
  }
  if (cat.includes('transport') || cat.includes('pasaj')) {
    return {
      svg: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polygon points="3 11 22 2 13 21 11 13 3 11"/></svg>`,
      bg: 'var(--primary-soft)',
      fg: 'var(--primary)'
    };
  }
  if (cat.includes('servicio') || cat.includes('celular')) {
    return {
      svg: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
      bg: 'rgba(124, 58, 237, 0.12)',
      fg: '#7c3aed'
    };
  }
  if (cat.includes('vivienda') || cat.includes('casa')) {
    return {
      svg: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6.5h-5V21H4a1 1 0 0 1-1-1z"/></svg>`,
      bg: 'var(--primary-soft)',
      fg: 'var(--primary)'
    };
  }
  if (cat.includes('salud')) {
    return {
      svg: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`,
      bg: 'var(--danger-soft)',
      fg: 'var(--danger)'
    };
  }
  if (cat.includes('ocio') || cat.includes('salid')) {
    return {
      svg: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.8 4.8L18.5 9.5l-4.7 1.7L12 16l-1.8-4.8L5.5 9.5l4.7-1.7z"/></svg>`,
      bg: 'rgba(124, 58, 237, 0.12)',
      fg: '#7c3aed'
    };
  }
  if (cat.includes('hormiga') || cat.includes('peque')) {
    return {
      svg: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>`,
      bg: 'var(--warn-soft)',
      fg: 'var(--warn)'
    };
  }
  return {
    svg: SVG.expense,
    bg: 'var(--danger-soft)',
    fg: 'var(--danger)'
  };
}

// ---------- VIEW 1: INICIO (PLASMA WALLET) ----------

function renderOnboardingCard() {
  if (state.onboardingDismissed) return '';
  const hasBank =
    state.accounts.some((a) => a.kind === 'debit' && Boolean(a.bank)) ||
    state.accounts.filter((a) => a.kind === 'debit').length > 2;
  const hasCard = state.accounts.some((a) => a.kind === 'credit');
  const hasPayday = Array.isArray(state.paydays) && state.paydays.length > 0;
  const hasTx = state.transactions.some((t) => !String(t.id || '').startsWith('tx-init-'));

  const steps = [
    { key: 'bank', label: 'Agregar cuenta/banco', done: hasBank },
    { key: 'card', label: 'Agregar tarjeta', done: hasCard },
    { key: 'payday', label: 'Días de cobro', done: hasPayday },
    { key: 'tx', label: 'Primer movimiento', done: hasTx }
  ];
  const doneCount = steps.filter((s) => s.done).length;

  return `
    <section class="onboarding-card" aria-label="Checklist de inicio">
      <div class="onboarding-head">
        <div>
          <h3 class="onboarding-title">Checklist de inicio</h3>
          <p class="onboarding-sub">${doneCount} de ${steps.length} completados</p>
        </div>
        <button type="button" class="onboarding-dismiss" id="dismissOnboardingBtn" aria-label="Ocultar checklist">×</button>
      </div>
      <div class="onboarding-steps">
        ${steps
          .map(
            (s) => `
          <button type="button" class="onboarding-step ${s.done ? 'done' : ''}" data-onboard-step="${s.key}">
            <span class="onboarding-step-left">
              <span class="onboarding-check" aria-hidden="true">${s.done ? '✓' : ''}</span>
              <span class="onboarding-step-label">${esc(s.label)}</span>
            </span>
            <span class="kpi-sub">${s.done ? 'Listo' : 'Configurar'}</span>
          </button>`
          )
          .join('')}
      </div>
    </section>
  `;
}

function renderBentoGrid(spaceTx, hide) {
  const mask = (v) => maskAmount(fmt(v), hide, state);
  const today = todayISO();
  const base = new Date();

  // Tile 1: Gastado hoy + 7-day mini bars
  const last7 = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(base);
    d.setDate(base.getDate() - i);
    const offset = d.getTimezoneOffset() * 60000;
    const iso = new Date(d.getTime() - offset).toISOString().slice(0, 10);
    const total = spaceTx
      .filter((t) => t.type === 'expense' && t.date === iso)
      .reduce((s, t) => s + (Number(t.amount) || 0), 0);
    last7.push({ iso, total, isToday: iso === today });
  }
  const max7 = Math.max(1, ...last7.map((d) => d.total));
  const spentToday = last7[last7.length - 1]?.total || 0;

  // Expenses in selectedMonth
  const monthByCat = {};
  spaceTx
    .filter((t) => t.type === 'expense' && String(t.date || '').startsWith(selectedMonth))
    .forEach((t) => {
      const cat = t.category || 'Otros';
      monthByCat[cat] = (monthByCat[cat] || 0) + (Number(t.amount) || 0);
    });
  const topCats = Object.entries(monthByCat).sort((a, b) => b[1] - a[1]).slice(0, 3);

  // Tile 2: Top 3 budgets
  const budgets = state.categoryBudgets || {};
  const budgetEntries = Object.entries(budgets)
    .filter(([, lim]) => Number(lim) > 0)
    .sort((a, b) => (monthByCat[b[0]] || 0) / Number(b[1]) - (monthByCat[a[0]] || 0) / Number(a[1]))
    .slice(0, 3);

  return `
    <section>
      <div class="section-header" style="margin-bottom:8px">
        <h3 class="section-title">Tu día de un vistazo</h3>
      </div>
      <div class="bento-grid">
        <div class="bento-tile">
          <div class="bento-tile-title">Gastado hoy</div>
          <div class="bento-tile-val tabular ${hide ? 'balance-masked' : ''}">${mask(spentToday)}</div>
          <div class="bento-mini-bars" aria-hidden="true">
            ${last7
              .map((d) => {
                const h = d.total > 0 ? Math.max(16, Math.round((d.total / max7) * 100)) : 8;
                return `<span class="${d.isToday ? 'today' : ''}" style="height:${h}%"></span>`;
              })
              .join('')}
          </div>
        </div>

        <button type="button" class="bento-tile" data-goto="reports" style="text-align:left;cursor:pointer" aria-label="Ver presupuestos">
          <div class="bento-tile-title">Presupuestos</div>
          ${
            budgetEntries.length === 0
              ? `<div class="bento-tile-sub">Sin topes aún</div>`
              : `<div class="bento-progress">
                  ${budgetEntries
                    .map(([cat, lim]) => {
                      const spent = monthByCat[cat] || 0;
                      const pct = Math.min(100, Math.round((spent / Number(lim)) * 100));
                      const barColor = pct > 95 ? 'var(--danger)' : pct > 75 ? 'var(--warn)' : 'var(--primary)';
                      return `
                        <div class="bento-progress-row">
                          <span>${esc(cat)}</span>
                          <span class="mono tabular">${pct}%</span>
                        </div>
                        <div class="progress-track" style="height:4px">
                          <div class="progress-fill" style="width:${pct}%;background:${barColor}"></div>
                        </div>`;
                    })
                    .join('')}
                </div>`
          }
        </button>

        <button type="button" class="bento-tile" data-goto="reports" style="text-align:left;cursor:pointer" aria-label="Ver categorías con más gasto">
          <div class="bento-tile-title">Más gastaste</div>
          ${
            topCats.length === 0
              ? `<div class="bento-tile-sub">Sin gastos aún</div>`
              : `<div class="bento-progress">
                  ${topCats
                    .map(
                      ([cat, val], idx) => `
                      <div class="bento-rank-row">
                        <span>${idx + 1}. ${esc(cat)}</span>
                        <span class="${hide ? 'balance-masked' : ''}">${mask(val)}</span>
                      </div>`
                    )
                    .join('')}
                </div>`
          }
        </button>

        <button type="button" class="bento-cta-tile" id="bentoNewTxBtn" aria-label="Nuevo gasto">
          <span class="bento-cta-plus" aria-hidden="true">${SVG.plus}</span>
          <span>Nuevo gasto</span>
        </button>
      </div>
    </section>
  `;
}

function renderDashboard() {
  const m = getMetrics(state);
  const spaceTx = getScopedSpaceTx();
  const scopedState = { ...state, transactions: spaceTx };
  const snap = getMonthlySnapshot(scopedState, selectedMonth);
  const comp = getSmartComparison(scopedState, selectedMonth);
  const hide = state.hideBalance;
  const mask = (v) => maskAmount(fmt(v), hide, state);
  const walletsEnabled = state.enableWallets !== false;
  const urgentCards = state.accounts.filter(
    (a) => a.kind === 'credit' && a.strategy !== 'cancelled' && a.balance > 0
  );
  const recentTx = spaceTx.slice(0, 5);
  const decCoveragePct = m.mainLiquid > 0 ? (m.urgentDecDebt / m.mainLiquid) * 100 : 0;

  const [sY, sM] = selectedMonth.split('-').map(Number);
  const monthLabel = new Date(sY, sM - 1, 1).toLocaleDateString('es-PE', {
    month: 'long',
    year: 'numeric'
  });

  const savingsBadgeClass =
    snap.savingsRate >= 20 ? 'badge-accent' : snap.savingsRate >= 0 ? 'badge-primary' : 'badge-danger';
  const vsPrevText =
    snap.vsPrevPct === null ? '—' : `${snap.vsPrevPct > 0 ? '+' : ''}${snap.vsPrevPct}%`;
  const vsPrevSub = snap.vsPrevPct === null ? 'sin datos' : 'gastos';

  const compareText = hide
    ? (Number(comp?.diffSavings) >= 0 ? 'Vas mejor que el mes pasado' : 'Comparativa oculta por privacidad')
    : (comp?.headline || 'Registra movimientos para comparar tu mes');

  return `
    ${renderSpacesStrip()}
    ${renderOnboardingCard()}

    <!-- Tambo Navy Hero Card -->
    <section class="tambo-hero-card">
      <div class="patrimonio-label">Balance total</div>
      <div class="patrimonio-amount" ${hide ? '' : `data-count-to="${m.netWorth}"`}>${mask(m.netWorth)}</div>
      <div class="patrimonio-cols">
        <div>
          <div class="patrimonio-col-label">Efectivo</div>
          <div class="patrimonio-col-val">${mask(m.mainLiquid)}</div>
        </div>
        <div>
          <div class="patrimonio-col-label">Cuentas</div>
          <div class="patrimonio-col-val">${mask(m.totalDebit)}</div>
        </div>
        <div>
          <div class="patrimonio-col-label">Deudas</div>
          <div class="patrimonio-col-val">${mask(m.totalDebtPEN)}</div>
        </div>
      </div>
      <div class="tambo-compare-banner" role="status">
        <span>${esc(compareText)}</span>
      </div>
    </section>

    ${renderBentoGrid(spaceTx, hide)}

    <!-- 4 Action Tiles -->
    <section class="quick-actions-grid">
      <button class="qa-tile" id="qaAddExpense">
        <span class="action-tile-circle atc-red">${SVG.expense}</span>
        <span>Gasto</span>
      </button>
      <button class="qa-tile" id="qaAddIncome">
        <span class="action-tile-circle atc-green">${SVG.income}</span>
        <span>Ingreso</span>
      </button>
      <button class="qa-tile" id="qaMove">
        <span class="action-tile-circle atc-blue">${SVG.swap}</span>
        <span>Mover</span>
      </button>
      ${
        walletsEnabled
          ? `<button class="qa-tile" id="qaWallet">
              <span class="action-tile-circle atc-neutral">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
              </span>
              <span>Yape/Plin</span>
            </button>`
          : `<button class="qa-tile" id="qaPayCard">
              <span class="action-tile-circle atc-neutral">${SVG.card}</span>
              <span>Pagar</span>
            </button>`
      }
    </section>

    <!-- Month Switcher -->
    <div class="month-switcher">
      <button type="button" class="month-arrow" id="prevMonthBtn" aria-label="Mes anterior">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
      </button>
      <span class="month-label">${monthLabel}</span>
      <button type="button" class="month-arrow" id="nextMonthBtn" aria-label="Mes siguiente">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
      </button>
    </div>

    <!-- Monthly Income / Expense & Balance Pill -->
    <section class="summary-2col">
      <div class="summary-box">
        <div class="summary-box-label">Ingresos</div>
        <div class="summary-box-val text-accent">${mask(snap.income)}</div>
      </div>
      <div class="summary-box">
        <div class="summary-box-label">Gastos</div>
        <div class="summary-box-val text-danger">${mask(snap.expenses)}</div>
      </div>
    </section>

    <section class="balance-pill-card">
      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
        <span style="font-size:0.88rem;font-weight:600">Balance del mes</span>
        <span class="badge ${savingsBadgeClass}">${snap.savingsRate >= 0 ? `Ahorras ${snap.savingsRate}%` : `Déficit ${Math.abs(snap.savingsRate)}%`}</span>
      </div>
      <div class="mono ${snap.balance >= 0 ? 'text-accent' : 'text-danger'}" style="font-size:1.08rem;font-weight:700">
        ${mask(snap.balance)}
      </div>
    </section>

    <!-- 3-Column Averages -->
    <section class="avg-3col">
      <div class="avg-box">
        <div class="avg-label">Diario</div>
        <div class="avg-val">${mask(snap.dailyAvg)}</div>
        <div class="avg-sub">${snap.daysActive} días</div>
      </div>
      <div class="avg-box">
        <div class="avg-label">Semanal</div>
        <div class="avg-val">${mask(snap.weeklyAvg)}</div>
        <div class="avg-sub">7 días</div>
      </div>
      <div class="avg-box">
        <div class="avg-label">vs. anterior</div>
        <div class="avg-val">${vsPrevText}</div>
        <div class="avg-sub">${vsPrevSub}</div>
      </div>
    </section>

    <!-- CUENTAS -->
    <section>
      <div class="section-header">
        <h3 class="section-title" style="font-size:0.8rem;text-transform:uppercase;letter-spacing:0.06em;color:var(--text-muted)">Cuentas</h3>
        <button class="pill-link" data-goto="cards">Ver todas</button>
      </div>
      <div class="account-pills-row">
        ${renderBankPills(hide ? 'balance-masked' : '')}
        <button class="acc-pill-add" id="pillAddAccount" aria-label="Agregar cuenta">
          ${SVG.plus}
        </button>
      </div>
    </section>

    ${walletsEnabled ? renderWalletsCard() : ''}

    <section class="card" style="padding:14px 16px;cursor:pointer" data-goto="subscriptions">
      <div class="list-head">
        <div style="display:flex;align-items:center;gap:10px">
          <span class="tx-icon" style="background:var(--primary-soft);color:var(--primary)">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="3"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>
          </span>
          <div>
            <div style="font-size:0.9rem;font-weight:700">Suscripciones</div>
            <div class="kpi-sub">${(state.subscriptions || []).length} activas · Ver calendario</div>
          </div>
        </div>
        <span class="mono" style="font-size:0.9rem;font-weight:700">${mask(getSubscriptionsForMonth(state, selectedMonth).remainingPEN)}</span>
      </div>
    </section>

    <section class="card">
      ${renderBulletGraph({
        title: 'Pagos vs. efectivo',
        valueLabel: `${mask(m.urgentDecDebt)} / ${mask(m.mainLiquid)}`,
        fillPct: decCoveragePct,
        targetPct: 70,
        safeZonePct: 70,
        color: decCoveragePct > 75 ? 'var(--danger)' : 'var(--primary)',
        leftLegend: `Tope diario: ${mask(m.dailySafeCap)}`,
        rightLegend: 'Meta ≤ 70%'
      })}
    </section>

    <section>
      <div class="section-header">
        <h3 class="section-title">Movimientos</h3>
        <button class="pill-link" data-goto="transactions">Ver todos</button>
      </div>
      <div class="list-stack">
        ${recentTx.length ? recentTx.map(renderTxRow).join('') : `<p class="kpi-sub">Sin movimientos. Toca + para registrar.</p>`}
      </div>
    </section>

    <section class="grid-2">
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Vencimientos</h3>
          <span class="badge badge-danger">Pagar total</span>
        </div>
        <div class="list-stack">
          ${
            urgentCards.length === 0
              ? `<p class="kpi-sub">Todas tus tarjetas al día.</p>`
              : urgentCards
                  .map((c) => {
                    const totalPEN = c.balance + (c.usdDebt || 0) * (state.usdRate || USD_RATE_EST);
                    const badge =
                      c.strategy === 'liquidate'
                        ? `<span class="badge badge-danger">Cerrar</span>`
                        : `<span class="badge badge-primary">Activa</span>`;
                    return `
                      <div class="tx-row">
                        <div class="tx-left">
                          <div class="tx-icon" style="background:var(--danger-soft);color:var(--danger)">${SVG.card}</div>
                          <div class="tx-meta">
                            <div class="tx-desc">${esc(c.name.replace('Tarjeta ', ''))} ${badge}</div>
                            <div class="tx-sub">Día ${c.dueDay || '-'}</div>
                          </div>
                        </div>
                        <div class="tx-right">
                          <div style="text-align:right">
                            <div class="tx-amount text-danger">${mask(totalPEN)}</div>
                            ${c.usdDebt ? `<div class="tx-sub mono">+$${c.usdDebt.toFixed(2)}</div>` : ''}
                          </div>
                          <button class="btn btn-sm btn-ink" data-quick-pay="${c.id}">Pagar</button>
                        </div>
                      </div>
                    `;
                  })
                  .join('')
          }
        </div>
      </div>

      ${renderCashFlowForecast()}
    </section>
  `;
}

// ---------- VIEW 2: MOVIMIENTOS ----------

function renderTxRow(tx) {
  const acc = state.accounts.find((a) => a.id === tx.accountId);
  const target = tx.targetAccountId ? state.accounts.find((a) => a.id === tx.targetAccountId) : null;
  const isIncome = tx.type === 'income';
  const isPay = tx.type === 'payment';
  const isTransfer = tx.type === 'transfer';
  const incomingView =
    isTransfer && txAccountFilter !== 'all' && tx.targetAccountId === txAccountFilter;
  const vis = getTxCategoryVisual(tx);
  const colorClass = isTransfer
    ? incomingView
      ? 'text-accent'
      : 'text-primary'
    : isIncome
    ? 'text-accent'
    : isPay
    ? 'text-primary'
    : 'text-danger';
  const sign = isTransfer ? (incomingView ? '+' : '') : isIncome ? '+' : '-';

  const accShort = acc ? bankMeta(acc)?.name || accountDisplayName(acc) : '';
  const targetShort = target ? bankMeta(target)?.name || accountDisplayName(target) : '';
  const chLabel = tx.channel && CHANNELS[tx.channel] ? CHANNELS[tx.channel].label : '';

  let shortSub = '';
  if ((isTransfer || isPay) && targetShort) {
    shortSub = `${accShort} → ${targetShort}`;
  } else if (tx.counterparty) {
    shortSub = [tx.counterparty, chLabel || accShort].filter(Boolean).join(' · ');
  } else if (accShort && chLabel) {
    shortSub = `${accShort} · ${chLabel}`;
  } else {
    shortSub = accShort || chLabel || tx.category || '';
  }

  const metaBadges = [];
  if (tx.installmentTotal > 1) {
    metaBadges.push(`<span class="badge badge-primary" style="font-size:0.62rem;padding:1px 6px">Cuota ${tx.installmentIndex || 1}/${tx.installmentTotal}</span>`);
  }
  if (tx.hasReceipt) {
    metaBadges.push(`<span class="tx-receipt-ind" title="Con comprobante" aria-label="Con comprobante">${SVG.clip}</span>`);
  }

  return `
    <div class="tx-row tx-row-tap" data-open-tx="${tx.id}" role="button" tabindex="0">
      <div class="tx-left">
        <div class="tx-icon" style="background:${vis.bg};color:${vis.fg}">${vis.svg}</div>
        <div class="tx-meta">
          <div class="tx-desc">${esc(tx.desc)} ${metaBadges.join(' ')}</div>
          <div class="tx-sub">${esc(shortSub)}</div>
        </div>
      </div>
      <div class="tx-right">
        <span class="tx-amount ${colorClass} tabular ${state.hideBalance ? 'balance-masked' : ''}">${maskAmount(`${sign}${fmt(tx.amount)}`, state.hideBalance, state)}</span>
      </div>
    </div>
  `;
}

function getFilteredTransactions(searchQuery = '') {
  return getScopedSpaceTx().filter((t) => {
    const monthOk = !selectedMonth || t.date.startsWith(selectedMonth);
    const typeOk = txFilterType === 'all' || t.type === txFilterType;
    const accOk =
      txAccountFilter === 'all' ||
      t.accountId === txAccountFilter ||
      t.targetAccountId === txAccountFilter;
    const chOk = txChannelFilter === 'all' || t.channel === txChannelFilter;
    const q = searchQuery.toLowerCase().trim();
    const qOk =
      !q ||
      t.desc.toLowerCase().includes(q) ||
      (t.category || '').toLowerCase().includes(q) ||
      (t.counterparty || '').toLowerCase().includes(q) ||
      t.date.includes(q);
    return monthOk && typeOk && accOk && chOk && qOk;
  });
}

function renderGroupedTransactions(list) {
  const hide = !!state.hideBalance;
  const hasAnyFilter = getActiveTxFilterCount() > 0 || !!txSearchQuery.trim();
  if (!list.length) {
    return `
      <div class="tx-empty-state">
        <p class="kpi-sub">${hasAnyFilter ? 'Sin resultados.' : 'Sin movimientos este mes.'}</p>
        ${
          hasAnyFilter
            ? `<button type="button" class="btn btn-sm btn-ghost" id="emptyClearFiltersBtn">Limpiar</button>`
            : `<button type="button" class="btn btn-sm btn-ink" id="emptyAddTxBtn">+ Nuevo</button>`
        }
      </div>
    `;
  }
  const groups = {};
  list.forEach((tx) => {
    if (!groups[tx.date]) groups[tx.date] = [];
    groups[tx.date].push(tx);
  });

  const today = todayISO();
  return Object.entries(groups)
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([date, items]) => {
      const dayNet = items.reduce(
        (s, t) => (t.type === 'transfer' ? s : t.type === 'income' ? s + t.amount : s - t.amount),
        0
      );
      const label = date === today ? `Hoy · ${date}` : date;
      const netFormatted = `${dayNet >= 0 ? '+' : '-'}${fmt(Math.abs(dayNet))}`;
      return `
        <div class="date-group-header">
          <span>${label}</span>
          <span class="mono ${hide ? 'balance-masked' : ''}">${maskAmount(netFormatted, hide, state)}</span>
        </div>
        <div class="list-stack">
          ${items.map(renderTxRow).join('')}
        </div>
      `;
    })
    .join('');
}

function renderActiveFilterSummary() {
  const tags = [];
  const typeNames = {
    income: 'Ingresos',
    expense: 'Gastos',
    payment: 'Tarjetas',
    transfer: 'Mover'
  };
  if (txFilterType !== 'all') tags.push(typeNames[txFilterType] || txFilterType);
  if (txAccountFilter !== 'all') {
    const acc = state.accounts.find((a) => a.id === txAccountFilter);
    tags.push(acc ? bankMeta(acc)?.name || accountDisplayName(acc) : txAccountFilter);
  }
  if (txChannelFilter !== 'all') {
    tags.push(CHANNELS[txChannelFilter]?.label || txChannelFilter);
  }
  if (!tags.length) return '';
  return `
    <div class="tx-active-filters">
      <div class="tx-active-tags">
        ${tags.map((t) => `<span class="badge badge-primary">${esc(t)}</span>`).join('')}
      </div>
      <button type="button" class="tx-clear-link" id="clearTxFiltersBtn">Limpiar</button>
    </div>
  `;
}

function renderTransactions() {
  sanitizeFiltersForState();
  const hide = !!state.hideBalance;
  const mask = (v) => maskAmount(fmt(v), hide, state);
  const snap = getMonthlySnapshot(getScopedStateForSpace(), selectedMonth);
  const list = getFilteredTransactions(txSearchQuery);
  const activeFilterCount = getActiveTxFilterCount();

  return `
    ${renderSpacesStrip()}

    <div class="month-switcher">
      <button type="button" class="month-arrow" id="prevMonthBtn" aria-label="Mes anterior">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
      </button>
      <span class="month-label">${esc(snap.monthLabel)}</span>
      <button type="button" class="month-arrow" id="nextMonthBtn" aria-label="Mes siguiente">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
      </button>
    </div>

    <section class="tx-summary-compact" aria-label="Resumen mensual">
      <div class="tx-sum-col">
        <span class="tx-sum-label">Ingresos</span>
        <span class="tx-sum-val text-accent ${hide ? 'balance-masked' : ''}">${mask(snap.income)}</span>
      </div>
      <div class="tx-sum-col">
        <span class="tx-sum-label">Gastos</span>
        <span class="tx-sum-val text-danger ${hide ? 'balance-masked' : ''}">${mask(snap.expenses)}</span>
      </div>
      <div class="tx-sum-col">
        <span class="tx-sum-label">Balance</span>
        <span class="tx-sum-val ${snap.balance >= 0 ? 'text-accent' : 'text-danger'} ${hide ? 'balance-masked' : ''}">${maskAmount(`${snap.balance >= 0 ? '+' : '-'}${fmt(Math.abs(snap.balance))}`, hide, state)}</span>
      </div>
    </section>

    <section class="tx-toolbar">
      <div class="tx-search-wrap">
        <span class="tx-search-icon" aria-hidden="true">${SVG.search}</span>
        <input type="search" id="txSearch" value="${esc(txSearchQuery)}" placeholder="Buscar..." aria-label="Buscar" />
      </div>
      <button type="button" class="tx-filter-btn ${activeFilterCount > 0 ? 'has-active' : ''}" id="openTxFiltersBtn" aria-label="Filtros">
        ${SVG.filter}
        <span>Filtros</span>
        ${activeFilterCount > 0 ? `<span class="filter-count-pill">${activeFilterCount}</span>` : ''}
      </button>
    </section>

    ${renderActiveFilterSummary()}

    <section>
      <div class="section-header" style="margin-bottom:6px">
        <h3 class="section-title" id="txCountLabel">Movimientos (${list.length})</h3>
        <span class="kpi-sub">Toca para editar</span>
      </div>
      <div class="list-stack" id="txFullList">
        ${renderGroupedTransactions(list)}
      </div>
    </section>
  `;
}

// ---------- VIEW 3: CUENTAS (COPILOTO VIVO "RADAR DE PAGOS" + TARJETAS + CUENTAS) ----------

function getBrandClass(acc) {
  if (acc.id === 'debit-emergency') return 'brand-ef';
  if (acc.id === 'debit-tips') return 'brand-tips';
  if (acc.kind === 'debit') return 'brand-debit';
  if (acc.id === 'cc-io') return 'brand-io';
  if (acc.id === 'cc-ripley') return 'brand-ripley';
  if (acc.id === 'cc-amex') return 'brand-amex';
  if (acc.id === 'cc-cmr') return 'brand-cmr';
  return 'brand-io';
}

function renderPaymentRadar(radar, hide) {
  const mask = (v) => maskAmount(fmt(v), hide, state);
  const maskClass = hide ? 'balance-masked' : '';
  const visibleItems = radarShowAll ? radar.items : radar.items.slice(0, 4);
  const hasMore = radar.items.length > 4;
  const surplus = radar.balanceAfterDue >= 0;

  const notifStatus = getNotificationStatus();
  const alertsActive = Boolean(state.radarAlerts?.enabled && notifStatus === 'granted');
  const alertBtnClass = alertsActive
    ? 'is-active'
    : notifStatus === 'denied'
    ? 'is-blocked'
    : '';
  const alertBtnLabel = alertsActive
    ? 'Avisos activos'
    : notifStatus === 'denied'
    ? 'Bloqueados'
    : 'Avisos 48h';

  const paydayAmtTag =
    radar.nextPayday && radar.nextPayday.amount > 0 ? ` (${mask(radar.nextPayday.amount)})` : '';
  const paydayBanner = radar.nextPayday
    ? `<button type="button" class="radar-payday-strip" id="radarConfigPaydays">
         <span class="radar-payday-dot" aria-hidden="true"></span>
         <span>Cobro <strong>día ${radar.nextPayday.day}</strong> · ${esc(radar.nextPayday.label)}${paydayAmtTag} · ${radar.nextPayday.daysUntil === 0 ? 'hoy' : radar.nextPayday.daysUntil === 1 ? 'mañana' : `en ${radar.nextPayday.daysUntil}d`}</span>
       </button>`
    : `<button type="button" class="radar-payday-strip is-empty" id="radarConfigPaydays">
         ${SVG.calendar}
         <span>Agrega tus días de cobro</span>
       </button>`;

  const exportableCount = radar.items.filter((i) => i.hasDueDay !== false).length;
  const remindBar = `
    <div class="radar-remind-bar">
      <button type="button" class="radar-remind-btn ${alertBtnClass}" id="radarAlertToggleBtn" aria-pressed="${alertsActive}">
        ${alertsActive ? '<span class="radar-remind-dot" aria-hidden="true"></span>' : SVG.bell}
        <span>${alertBtnLabel}</span>
      </button>
      <button type="button" class="radar-remind-btn" id="radarExportIcsBtn" ${exportableCount === 0 ? 'disabled' : ''}>
        ${SVG.calendar}
        <span>Calendario .ics</span>
      </button>
    </div>
  `;

  const timelineHtml =
    radar.items.length === 0
      ? `<div class="radar-empty">
           <span class="radar-dot lvl-ok"></span>
           <span>Sin tarjetas ni pagos pendientes.</span>
         </div>`
      : `
        <div class="radar-timeline">
          ${visibleItems
            .map((item) => {
              const kindLabel = item.kind === 'credit' ? 'Tarjeta' : 'Fijo';
              const adviceText = hide ? item.adviceMasked : item.advice;
              const actionBtn =
                item.kind === 'credit'
                  ? `<button type="button" class="radar-act-btn" data-quick-pay="${item.accountId}">Pagar</button>`
                  : `<button type="button" class="radar-act-btn is-sub" data-radar-pay-sub="${item.id}" data-radar-month="${item.monthKey}" data-radar-name="${esc(item.name)}">${SVG.check}<span>Pagado</span></button>`;
              return `
                <div class="radar-item">
                  <div class="radar-rail" aria-hidden="true">
                    <span class="radar-dot lvl-${item.level}"></span>
                  </div>
                  <div class="radar-item-body">
                    <div class="radar-item-top">
                      <span class="radar-item-name">${esc(item.name)}</span>
                      <span class="radar-kind-tag">${kindLabel}</span>
                      <span class="radar-due-tag lvl-${item.level}">${esc(item.dueTag)}</span>
                    </div>
                    <div class="radar-advice act-${item.actionCode}">${esc(adviceText)}</div>
                  </div>
                  <div class="radar-item-right">
                    <span class="radar-item-amt mono ${maskClass}">${mask(item.amount)}</span>
                    ${actionBtn}
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
        ${
          hasMore
            ? `<button type="button" class="radar-toggle-btn" id="radarToggleAllBtn">${radarShowAll ? 'Ver menos' : `Ver todos (${radar.items.length})`}</button>`
            : ''
        }
      `;

  return `
    <section class="radar-card tone-${radar.tone}" aria-label="Radar de Pagos">
      <div class="radar-head">
        <div class="radar-orb-wrap" aria-hidden="true">
          <div class="radar-orb-ring"></div>
          <div class="radar-orb tone-${radar.tone}"></div>
        </div>
        <div class="radar-title-wrap">
          <div class="radar-head-top">
            <span class="radar-kicker">Radar de Pagos</span>
            <button type="button" class="radar-paydays-btn" id="openPaydaysBtn">
              ${SVG.calendar}
              <span>Cobros</span>
            </button>
          </div>
          <h3 class="radar-headline">${esc(hide ? radar.headlineMasked : radar.headline)}</h3>
          <p class="radar-subtext">${esc(hide ? radar.subtextMasked : radar.subtext)}</p>
        </div>
      </div>

      <div class="radar-metrics">
        <div class="radar-metric">
          <span class="radar-metric-label">Por pagar</span>
          <span class="radar-metric-val ${radar.totalDue > 0 ? 'text-danger' : 'text-accent'} ${maskClass}">${mask(radar.totalDue)}</span>
        </div>
        <div class="radar-metric">
          <span class="radar-metric-label">Disponible</span>
          <span class="radar-metric-val ${maskClass}">${mask(radar.cashAvailable)}</span>
        </div>
        <div class="radar-metric">
          <span class="radar-metric-label">${surplus ? 'Libre' : 'Falta'}</span>
          <span class="radar-metric-val ${surplus ? 'text-accent' : 'text-danger'} ${maskClass}">${mask(Math.abs(radar.balanceAfterDue))}</span>
        </div>
      </div>

      ${paydayBanner}
      ${remindBar}
      ${timelineHtml}
    </section>
  `;
}

function renderCards() {
  const m = getMetrics(state);
  const radar = getPaymentRadar(state);
  const debits = state.accounts.filter((a) => a.kind === 'debit');
  const credits = state.accounts.filter((a) => a.kind === 'credit');
  const totalLimit = credits
    .filter((c) => c.strategy !== 'cancelled')
    .reduce((s, c) => s + (c.limit || 0), 0);
  const totalUtilPct = totalLimit > 0 ? (m.totalDebtPEN / totalLimit) * 100 : 0;

  const hide = !!state.hideBalance;
  const mask = (v) => maskAmount(fmt(v), hide, state);
  const maskClass = hide ? 'balance-masked' : '';

  return `
    ${renderPaymentRadar(radar, hide)}

    <section class="card">
      ${renderBulletGraph({
        title: 'Uso de crédito',
        valueLabel: `${totalUtilPct.toFixed(0)}% (${mask(m.totalDebtPEN)} / ${mask(totalLimit)})`,
        fillPct: totalUtilPct,
        targetPct: 30,
        safeZonePct: 30,
        color: totalUtilPct > 30 ? 'var(--danger)' : 'var(--accent)',
        leftLegend: 'Meta ≤ 30%',
        rightLegend: 'Saludable'
      })}
    </section>

    <div class="section-header">
      <h3 class="section-title">Tarjetas</h3>
      <button class="pill-link" id="addNewCardBtn">+ Agregar</button>
    </div>
    <section class="cards-grid">
      ${
        credits.length === 0
          ? `<p class="kpi-sub">Sin tarjetas. Toca + Agregar.</p>`
          : credits
              .map((c) => {
                const util = c.limit > 0 ? Math.min(100, (c.balance / c.limit) * 100) : 0;
                const statusLabel = c.frozen
                  ? 'Congelada'
                  : c.strategy === 'cancelled'
                  ? 'Cerrada'
                  : c.strategy === 'liquidate'
                  ? 'Por cerrar'
                  : 'Activa';

                return `
                  <div class="bank-visual ${getBrandClass(c)} ${c.strategy === 'cancelled' ? 'is-cancelled' : ''} ${c.frozen ? 'is-frozen' : ''}">
                    <div style="display:flex;justify-content:space-between;align-items:flex-start">
                      <div>
                        <span class="bank-glass-pill">${statusLabel}</span>
                        <h4 style="margin-top:8px;font-size:1.05rem;font-weight:700">${esc(c.name)}</h4>
                      </div>
                      ${SVG.chip}
                    </div>

                    <div style="margin:14px 0 10px">
                      <div class="bank-visual-num ${maskClass}">${mask(c.balance)}</div>
                      <div style="font-size:0.74rem;opacity:0.8;margin-top:2px">
                        Línea ${mask(c.limit)} · Día ${c.dueDay || '-'}${c.usdDebt ? ` · +$${c.usdDebt.toFixed(2)}` : ''}
                      </div>
                      <div style="height:5px;background:rgba(255,255,255,0.2);border-radius:99px;margin-top:8px;overflow:hidden">
                        <div style="height:100%;width:${util}%;background:${util > 30 ? '#fca5a5' : '#6ee7b7'}"></div>
                      </div>
                    </div>

                    <div style="display:flex;gap:8px;flex-wrap:wrap">
                      ${
                        c.strategy !== 'cancelled'
                          ? `
                            <button class="bank-btn" data-quick-pay="${c.id}">Pagar</button>
                            <button class="bank-btn ghost" data-freeze-card="${c.id}">${c.frozen ? 'Activar' : 'Congelar'}</button>
                          `
                          : ''
                      }
                      <button class="bank-btn ghost" data-edit-card="${c.id}">Editar</button>
                      ${
                        c.strategy === 'liquidate' && c.balance <= 0.01
                          ? `<button class="bank-btn" data-cancel-card="${c.id}">Cerrar</button>`
                          : ''
                      }
                    </div>
                  </div>
                `;
              })
              .join('')
      }
    </section>

    <div class="section-header" style="margin-top:8px">
      <h3 class="section-title">Cuentas</h3>
    </div>
    <section class="cards-grid">
      ${debits
        .map(
          (d) => `
          <div class="bank-visual ${getBrandClass(d)}" style="min-height:146px;${bankStyle(d)}">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
              <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
                <span class="bank-glass-pill">${esc(debitPillLabel(d))}</span>
                ${d.includeInAvailable === false ? `<span class="bank-glass-pill" style="background:rgba(15,23,42,0.45)">Excluida del disponible</span>` : ''}
              </div>
              ${SVG.chip}
            </div>
            <div style="margin:10px 0">
              <div style="font-size:0.85rem;opacity:0.85">${esc(d.name)}</div>
              <div class="bank-visual-num ${maskClass}">${mask(d.balance)}</div>
            </div>
            <div style="display:flex;gap:8px">
              <button class="bank-btn ghost" data-edit-card="${d.id}">Editar</button>
              ${
                isOperating(d)
                  ? `<button class="bank-btn ghost" data-move-from="${d.id}">Mover</button>
                     <button class="bank-btn ghost" data-filter-account="${d.id}">Historial</button>`
                  : ''
              }
              ${
                d.id === 'debit-emergency'
                  ? `<button class="bank-btn" id="quickTransferEF">+ Aportar</button>`
                  : ''
              }
            </div>
          </div>
        `
        )
        .join('')}
    </section>
  `;
}

// ---------- VIEW 6: SUSCRIPCIONES & PAGOS FIJOS (SPIRAL CALENDAR) ----------

const SUB_ICONS = {
  phone: {
    label: 'Celular',
    color: '#2563eb',
    svg: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M12 18h.01"/></svg>`
  },
  music: {
    label: 'Música',
    color: '#1DB954',
    svg: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`
  },
  video: {
    label: 'Streaming',
    color: '#E50914',
    svg: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="6 4 20 12 6 20 6 4"/></svg>`
  },
  cloud: {
    label: 'Nube',
    color: '#0095D9',
    svg: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/></svg>`
  },
  wifi: {
    label: 'Internet',
    color: '#0ea5e9',
    svg: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/></svg>`
  },
  work: {
    label: 'App / IA',
    color: '#111827',
    svg: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M9 9h6M9 15h4"/></svg>`
  },
  gym: {
    label: 'Gym',
    color: '#f59e0b',
    svg: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 6.5v11M17.5 6.5v11M3 9v6M21 9v6M6.5 12h11"/></svg>`
  },
  bolt: {
    label: 'Servicio',
    color: '#7c3aed',
    svg: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`
  },
  shield: {
    label: 'Seguro',
    color: '#10b981',
    svg: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`
  },
  custom: {
    label: 'Otro',
    color: '#ec4899',
    svg: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>`
  }
};

const SUB_PRESETS = [
  { name: 'Entel', amount: 49.9, currency: 'PEN', iconKey: 'phone', color: '#FF5A00', category: 'Servicios' },
  { name: 'Claro', amount: 49.9, currency: 'PEN', iconKey: 'phone', color: '#D92D20', category: 'Servicios' },
  { name: 'Movistar', amount: 49.9, currency: 'PEN', iconKey: 'phone', color: '#00A9E0', category: 'Servicios' },
  { name: 'Spotify', amount: 20.9, currency: 'PEN', iconKey: 'music', color: '#1DB954', category: 'Ocio' },
  { name: 'Netflix', amount: 28.9, currency: 'PEN', iconKey: 'video', color: '#E50914', category: 'Ocio' },
  { name: 'YouTube', amount: 23.9, currency: 'PEN', iconKey: 'video', color: '#FF0000', category: 'Ocio' },
  { name: 'Google One', amount: 6.49, currency: 'PEN', iconKey: 'cloud', color: '#2563EB', category: 'Servicios' },
  { name: 'iCloud+', amount: 0.99, currency: 'USD', iconKey: 'cloud', color: '#0284C7', category: 'Servicios' },
  { name: 'Internet', amount: 79.0, currency: 'PEN', iconKey: 'wifi', color: '#0EA5E9', category: 'Casa' },
  { name: 'Gym', amount: 99.0, currency: 'PEN', iconKey: 'gym', color: '#F59E0B', category: 'Salud' }
];

function formatRelativeDueDate(dateISO, isPaid) {
  if (isPaid) {
    const [y, m, d] = dateISO.split('-').map(Number);
    const shortDate = new Date(y, m - 1, d).toLocaleDateString('es-PE', { day: 'numeric', month: 'short' });
    return `Pagado · ${shortDate}`;
  }
  const today = todayISO();
  const [ty, tm, td] = today.split('-').map(Number);
  const [y, m, d] = dateISO.split('-').map(Number);
  const diffDays = Math.round((new Date(y, m - 1, d) - new Date(ty, tm - 1, td)) / 86400000);
  const dt = new Date(y, m - 1, d);
  const weekday = dt.toLocaleDateString('es-PE', { weekday: 'long' });
  const dayMonth = dt.toLocaleDateString('es-PE', { day: 'numeric', month: 'short' });
  if (diffDays === 0) return `Hoy, ${dayMonth}`;
  if (diffDays === 1) return `Mañana, ${dayMonth}`;
  if (diffDays === -1) return `Ayer, ${dayMonth}`;
  const capWeekday = weekday.charAt(0).toUpperCase() + weekday.slice(1);
  return `${capWeekday}, ${dayMonth}`;
}

function renderSubscriptions() {
  const hide = !!state.hideBalance;
  const currentMonthKey = todayISO().slice(0, 7);
  const todayStr = todayISO();
  const summary = getSubscriptionsForMonth(state, subMonth);

  const [y, m] = subMonth.split('-').map(Number);
  const monthName = new Date(y, m - 1, 1).toLocaleDateString('es-PE', { month: 'long' });
  const capMonth = monthName.charAt(0).toUpperCase() + monthName.slice(1);

  const isCurrent = subMonth === currentMonthKey;
  const isFuture = subMonth > currentMonthKey;
  const heroVal = isCurrent ? summary.remainingPEN : summary.totalScheduledPEN;
  const heroSub = isCurrent
    ? summary.items.length === 0
      ? 'Sin suscripciones'
      : summary.remainingPEN === 0
      ? 'Todo pagado'
      : 'Pendiente este mes'
    : isFuture
    ? `En ${capMonth}`
    : `Total ${capMonth}`;

  // Build Monday-first 7-column calendar grid
  const firstDow = (new Date(y, m - 1, 1).getDay() + 6) % 7; // 0 = Mon .. 6 = Sun
  const prevMonthDays = new Date(y, m - 1, 0).getDate();
  const totalCells = Math.ceil((firstDow + summary.daysInMonth) / 7) * 7;

  const byDay = {};
  summary.items.forEach((item) => {
    if (!byDay[item.day]) byDay[item.day] = [];
    byDay[item.day].push(item);
  });

  let gridHtml = '';
  for (let i = 0; i < totalCells; i++) {
    if (i < firstDow) {
      const d = prevMonthDays - firstDow + i + 1;
      gridHtml += `<div class="sub-cal-cell"><span class="sub-cal-day outside">${d}</span></div>`;
    } else if (i >= firstDow + summary.daysInMonth) {
      const d = i - (firstDow + summary.daysInMonth) + 1;
      gridHtml += `<div class="sub-cal-cell"><span class="sub-cal-day outside">${d}</span></div>`;
    } else {
      const dayNum = i - firstDow + 1;
      const cellDateISO = `${subMonth}-${String(dayNum).padStart(2, '0')}`;
      const isToday = cellDateISO === todayStr;
      const daySubs = byDay[dayNum] || [];
      if (daySubs.length > 0) {
        const primary = daySubs[0];
        const iconObj = SUB_ICONS[primary.iconKey] || SUB_ICONS.custom;
        const allPaid = daySubs.every((s) => s.isPaid);
        gridHtml += `
          <div class="sub-cal-cell">
            <button type="button" class="sub-cal-tile ${isToday ? 'is-today' : ''}" style="background:${esc(primary.color || iconObj.color)}" data-open-sub="${primary.id}" aria-label="${esc(primary.name)} día ${dayNum}">
              ${iconObj.svg}
              <span class="sub-day-badge">${dayNum}</span>
              ${allPaid ? `<span class="sub-paid-badge" aria-label="Pagado"><svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg></span>` : ''}
            </button>
          </div>`;
      } else {
        gridHtml += `<div class="sub-cal-cell"><span class="sub-cal-day ${isToday ? 'today' : ''}">${dayNum}</span></div>`;
      }
    }
  }

  const flipClass = subFlipDir === 'next' ? 'flip-next' : subFlipDir === 'prev' ? 'flip-prev' : '';
  subFlipDir = '';

  const sortedItems = [...summary.items].sort((a, b) => {
    if (subSortBy === 'amount') return b.amountPEN - a.amountPEN;
    if (a.isPaid !== b.isPaid) return a.isPaid ? 1 : -1;
    return a.day - b.day;
  });

  const ringsHtml = Array.from({ length: 12 })
    .map(() => `<span class="spiral-ring"><span class="spiral-wire"></span><span class="spiral-hole"></span></span>`)
    .join('');

  return `
    <div class="sub-topbar-row">
      <span class="kpi-sub">${summary.items.length} activas</span>
      <button type="button" class="btn btn-sm btn-ink" id="addSubBtn">+ Agregar</button>
    </div>

    <section class="sub-hero">
      <div class="sub-hero-amount ${hide ? 'balance-masked' : ''}" ${hide ? '' : `data-count-to="${heroVal}"`}>${maskAmount(fmt(heroVal), hide, state)}</div>
      <div class="sub-hero-sub">${esc(heroSub)}</div>
    </section>

    <section class="sub-calendar-wrap">
      <div class="spiral-rings" aria-hidden="true">${ringsHtml}</div>
      <div class="sub-calendar-card">
        <div class="sub-calendar-sheet ${flipClass}">
          <div class="sub-cal-header">
            <div class="sub-cal-title">${esc(capMonth)} <span>${y}</span></div>
            <div class="sub-cal-nav">
              <button type="button" id="subPrevMonth" aria-label="Mes anterior">‹</button>
              <button type="button" id="subNextMonth" aria-label="Mes siguiente">›</button>
            </div>
          </div>
          <div class="sub-cal-weekdays">
            <span>Lun</span><span>Mar</span><span>Mié</span><span>Jue</span><span>Vie</span><span>Sáb</span><span>Dom</span>
          </div>
          <div class="sub-cal-grid">${gridHtml}</div>
        </div>
      </div>
    </section>

    <section>
      <div class="sub-upcoming-head">
        <h3>Próximas</h3>
        <button type="button" class="sub-sort-pill" id="subSortBtn">${subSortBy === 'amount' ? 'Monto ⌄' : 'Fecha ⌄'}</button>
      </div>
      ${
        sortedItems.length === 0
          ? `<div class="card" style="text-align:center;padding:24px 16px">
              <p class="kpi-sub" style="margin-bottom:12px">Agrega celular, streaming o pagos fijos.</p>
              <button type="button" class="btn btn-ink btn-sm" id="addSubEmptyBtn">+ Agregar</button>
            </div>`
          : `<div class="sub-list">
              ${sortedItems
                .map((s) => {
                  const iconObj = SUB_ICONS[s.iconKey] || SUB_ICONS.custom;
                  const amtDisplay =
                    s.currency === 'USD'
                      ? `$ ${s.amount.toFixed(2)} (${fmt(s.amountPEN)})`
                      : fmt(s.amountPEN);
                  return `
                    <div class="sub-row" data-open-sub="${s.id}">
                      <div class="sub-row-left">
                        <div class="sub-row-icon" style="background:${esc(s.color || iconObj.color)}">
                          ${iconObj.svg}
                          ${s.isPaid ? `<span class="sub-paid-badge"><svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg></span>` : ''}
                        </div>
                        <div style="min-width:0">
                          <div class="sub-row-name">${esc(s.name)}</div>
                          <div class="sub-row-sub ${s.isPaid ? 'paid' : ''}">${esc(formatRelativeDueDate(s.dateISO, s.isPaid))}</div>
                        </div>
                      </div>
                      <div class="sub-row-amount ${hide ? 'balance-masked' : ''}">${maskAmount(amtDisplay, hide, state)}</div>
                    </div>`;
                })
                .join('')}
            </div>`
      }
    </section>
  `;
}

// ---------- VIEW 4: ASESOR (CFO) ----------

function getSortedPaydays() {
  const list = Array.isArray(state.paydays) ? state.paydays : [];
  return list
    .filter((p) => Number.isFinite(Number(p.day)) && Number(p.day) >= 1 && Number(p.day) <= 31)
    .map((p, idx) => ({
      ...p,
      id: p.id ? String(p.id) : `pay-${p.day}-${idx}`,
      day: Math.min(31, Math.max(1, Math.round(Number(p.day)))),
      amount: Math.max(0, Number(p.amount) || 0),
      label: String(p.label || `Cobro día ${p.day}`).trim()
    }))
    .sort((a, b) => a.day - b.day);
}

function getNextUpcomingPayday(paydays) {
  if (!paydays.length) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let best = paydays[0];
  let bestDiff = 999;
  paydays.forEach((p) => {
    const dimThis = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
    let cand = new Date(today.getFullYear(), today.getMonth(), Math.min(dimThis, p.day));
    if (cand < today) {
      const dimNext = new Date(today.getFullYear(), today.getMonth() + 2, 0).getDate();
      cand = new Date(today.getFullYear(), today.getMonth() + 1, Math.min(dimNext, p.day));
    }
    const diff = Math.round((cand - today) / 86400000);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = p;
    }
  });
  return best;
}

function buildSplitViewData(plan) {
  const bills = Array.isArray(plan?.billItems) ? plan.billItems : [];
  const pct = plan?.pct || { bills: 0, essentials: 50, emergency: 20, free: 30 };
  if (plan?.mode === 'obligations') {
    const covered = bills
      .map((b) => String(b.name || b.label || '').replace(/^Tarjeta\s+/i, '').trim())
      .filter(Boolean)
      .slice(0, 4)
      .join(', ');
    return {
      coveredText: covered ? `Cubre: ${covered}` : '',
      segments: [
        { key: 's1', label: 'Pagos y tarjetas', pct: Number(pct.bills) || 0, amount: Number(plan.bills) || 0, color: 'var(--primary)' },
        { key: 's2', label: 'Ahorro emergencia', pct: Number(pct.emergency) || 0, amount: Number(plan.emergency) || 0, color: 'var(--warn)' },
        { key: 's3', label: 'Disponible', pct: Number(pct.free) || 0, amount: Number(plan.free) || 0, color: 'var(--accent)' }
      ]
    };
  }
  return {
    coveredText: 'Regla 50 / 20 / 30 sin vencimientos cercanos',
    segments: [
      { key: 's1', label: 'Esenciales', pct: Number(pct.essentials) || 0, amount: Number(plan.essentials) || 0, color: 'var(--primary)' },
      { key: 's2', label: 'Ahorro emergencia', pct: Number(pct.emergency) || 0, amount: Number(plan.emergency) || 0, color: 'var(--warn)' },
      { key: 's3', label: 'Libre', pct: Number(pct.free) || 0, amount: Number(plan.free) || 0, color: 'var(--accent)' }
    ]
  };
}

function renderSplitRowsAndMeta(data, hide) {
  const mask = (v) => maskAmount(fmt(v), hide, state);
  return `
    ${data.coveredText ? `<p class="kpi-sub" style="margin:4px 0 6px">${esc(data.coveredText)}</p>` : ''}
    <div class="split-rows">
      ${data.segments
        .map(
          (seg) => `
        <div class="split-row">
          <span style="display:inline-flex;align-items:center;gap:8px;min-width:0">
            <span class="split-dot" style="background:${seg.color}"></span>
            <span style="font-weight:600;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(seg.label)}</span>
            <span class="kpi-sub tabular" style="flex-shrink:0">${seg.pct}%</span>
          </span>
          <span class="split-amt tabular">${mask(seg.amount)}</span>
        </div>`
        )
        .join('')}
    </div>
  `;
}

function renderIncomeSplitCard(hide) {
  const paydays = getSortedPaydays();
  if (paydays.length === 0) {
    return `
      <section class="card" id="incomeSplitCard">
        <div class="card-header">
          <h3 class="card-title">¿Cómo usar tu próximo cobro?</h3>
          <span class="badge badge-neutral">Plan</span>
        </div>
        <p class="kpi-sub" style="margin-bottom:12px">Agrega tus días de cobro para repartir tu ingreso automáticamente según tus pagos.</p>
        <button type="button" class="btn btn-ink btn-sm btn-full" id="openPaydaysFromCfo">Configurar mis cobros</button>
      </section>
    `;
  }

  let activePayday = paydays.find((p) => p.id === selectedSplitPaydayId);
  if (!activePayday) {
    activePayday = getNextUpcomingPayday(paydays) || paydays[0];
    selectedSplitPaydayId = activePayday.id;
  }

  const plan = getIncomeSplitPlan(state, activePayday);
  const data = buildSplitViewData(plan);
  const mask = (v) => maskAmount(fmt(v), hide, state);

  return `
    <section class="card" id="incomeSplitCard">
      <div class="card-header">
        <h3 class="card-title">¿Cómo usar tu próximo cobro?</h3>
        <span class="badge badge-accent tabular" id="splitTotalBadge">${plan.total > 0 ? mask(plan.total) : 'Sin monto'}</span>
      </div>

      ${
        paydays.length > 1
          ? `<div class="split-tabs" role="tablist" aria-label="Elegir cobro">
              ${paydays
                .map(
                  (p) =>
                    `<button type="button" role="tab" aria-selected="${p.id === activePayday.id}" class="split-tab ${p.id === activePayday.id ? 'active' : ''}" data-split-payday="${esc(p.id)}">Día ${p.day}</button>`
                )
                .join('')}
             </div>`
          : `<div class="kpi-sub" style="margin-bottom:10px;font-weight:600">Día ${activePayday.day} · ${esc(activePayday.label)}</div>`
      }

      <div class="split-bar-track" aria-hidden="true">
        ${data.segments
          .map(
            (seg, i) =>
              `<div class="split-bar-seg" data-split-seg="${i}" style="flex-grow:${Math.max(0, seg.pct)};background:${seg.color};opacity:${seg.pct > 0 ? 1 : 0}"></div>`
          )
          .join('')}
      </div>

      <div id="splitDynamicBody">
        ${
          plan.total > 0
            ? renderSplitRowsAndMeta(data, hide)
            : `<p class="kpi-sub" style="margin-top:10px">Agrega el monto estimado a "${esc(activePayday.label)}" para calcular el reparto.</p>`
        }
      </div>

      <div class="split-actions">
        <button type="button" class="btn btn-ink btn-sm" id="regSplitPaydayBtn" data-payday-id="${esc(activePayday.id)}">Registrar cobro</button>
        <button type="button" class="btn btn-ghost btn-sm" id="editSplitPaydaysBtn">Editar</button>
      </div>
    </section>
  `;
}

function updateIncomeSplitCard(paydayId) {
  const paydays = getSortedPaydays();
  const activePayday = paydays.find((p) => p.id === paydayId);
  if (!activePayday) return;
  selectedSplitPaydayId = activePayday.id;

  const hide = !!state.hideBalance;
  const plan = getIncomeSplitPlan(state, activePayday);
  const data = buildSplitViewData(plan);
  const mask = (v) => maskAmount(fmt(v), hide, state);

  document.querySelectorAll('.split-tab').forEach((btn) => {
    const active = btn.dataset.splitPayday === activePayday.id;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });

  const badge = document.getElementById('splitTotalBadge');
  if (badge) badge.textContent = plan.total > 0 ? mask(plan.total) : 'Sin monto';

  data.segments.forEach((seg, i) => {
    const el = document.querySelector(`[data-split-seg="${i}"]`);
    if (el) {
      el.style.flexGrow = String(Math.max(0, seg.pct));
      el.style.background = seg.color;
      el.style.opacity = seg.pct > 0 ? '1' : '0';
    }
  });

  const body = document.getElementById('splitDynamicBody');
  if (body) {
    body.innerHTML =
      plan.total > 0
        ? renderSplitRowsAndMeta(data, hide)
        : `<p class="kpi-sub" style="margin-top:10px">Agrega el monto estimado a "${esc(activePayday.label)}" para calcular el reparto.</p>`;
  }

  const regBtn = document.getElementById('regSplitPaydayBtn');
  if (regBtn) regBtn.dataset.paydayId = activePayday.id;
}

function renderCFO() {
  const m = getMetrics(state);
  const hide = !!state.hideBalance;
  const mask = (v) => maskAmount(fmt(v), hide, state);
  const sym = curSym();
  const estSaved = m.estMonthlyInterestSaved || 0;
  const estMinCost6m = (m.liquidateDebtPEN || 0) * 0.065 * 6;
  const initialSim = 80;
  const simRes = evaluatePurchase(state, 'Simulación', initialSim);
  const dailyRef = Number(state.dailyWorkRef) || 0;
  const liquidateCards = state.accounts
    .filter((a) => a.kind === 'credit' && a.strategy === 'liquidate')
    .sort((a, b) => (a.dueDay || 31) - (b.dueDay || 31));
  const rate = state.usdRate || USD_RATE_EST;

  const roadmapHtml =
    liquidateCards.length === 0
      ? `<div class="tx-row">
           <div><strong>Sin tarjetas por cerrar</strong><div class="tx-sub">Tu crédito está bajo control.</div></div>
           <span class="badge badge-accent">Al día</span>
         </div>`
      : liquidateCards
          .map((c) => {
            const totalDue = (Number(c.balance) || 0) + (Number(c.usdDebt) || 0) * rate;
            return `
              <div class="tx-row">
                <div>
                  <strong>${esc(c.name.replace(/^Tarjeta\s+/i, ''))}</strong> · Día ${c.dueDay || '—'}
                  <div class="tx-sub">${totalDue > 0 ? mask(totalDue) : 'Saldo en 0'}</div>
                </div>
                <span class="badge ${totalDue > 0 ? 'badge-danger' : 'badge-accent'}">${totalDue > 0 ? 'Cerrar' : 'Lista'}</span>
              </div>`;
          })
          .join('') +
        `<div class="tx-row">
           <div><strong>Tope diario</strong> · ${mask(m.dailySafeCap)}/día</div>
           <span class="badge badge-warn">Sin crédito</span>
         </div>`;

  const ioShortName = m.ioCard ? m.ioCard.name.replace(/^Tarjeta\s+/i, '') : '';

  return `
    <div class="cfo-stage">
      <section class="hero-balance" style="padding-top:4px">
        <span class="hero-label">Puedes gastar hoy</span>
        ${
          hide
            ? `<div class="hero-amount text-primary tabular asesor-hero-masked">${mask(m.dailySafeCap)}</div>`
            : `<div class="hero-amount text-primary tabular" data-count-to="${m.dailySafeCap}">${fmt(m.dailySafeCap)}</div>`
        }
        <div class="hero-sub-pills">
          <span class="badge badge-neutral">${m.daysToPayday}d al cobro</span>
          <span class="badge badge-accent">Reservado: ${mask(m.fixedReserve)}</span>
          <span class="badge badge-primary">Ahorras/mes: ${hide ? mask(estSaved) : `+${fmt(estSaved)}`}</span>
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <h3 class="card-title">Evita intereses</h3>
          <span class="badge ${m.liquidateDebtPEN > 0 ? 'badge-danger' : 'badge-accent'}">${m.liquidateDebtPEN > 0 ? `Por cerrar: ${mask(m.liquidateDebtPEN)}` : 'Sin deudas'}</span>
        </div>
        <div class="cfo-compare-grid">
          <div class="cfo-compare-box bad">
            <span class="cfo-compare-label">Pago mínimo (6m)</span>
            <span class="cfo-compare-val tabular">${mask(estMinCost6m)}</span>
          </div>
          <div class="cfo-compare-box good">
            <span class="cfo-compare-label">Pago total</span>
            <span class="cfo-compare-val tabular">${mask(0)}</span>
          </div>
        </div>
        <div class="tcea-compare-bar" style="margin-top:10px">
          <div style="width:${m.liquidateDebtPEN > 0 ? 78 : 0}%;background:var(--danger)"></div>
          <div style="width:${m.liquidateDebtPEN > 0 ? 22 : 100}%;background:var(--accent)"></div>
        </div>
      </section>

      ${
        m.ioCard
          ? `<section class="card">
              ${renderBulletGraph({
                title: `Uso de ${esc(ioShortName)}`,
                valueLabel: `${mask(m.ioCard.balance)} / ${mask(m.ioCard.limit)}`,
                fillPct: m.ioUtilPct,
                targetPct: 30,
                safeZonePct: 30,
                color: m.ioUtilPct > 30 ? 'var(--danger)' : 'var(--accent)',
                leftLegend: `Meta ≤ 30% (${mask(m.ioMaxAllowed)})`,
                rightLegend: 'Paga todo al corte'
              })}
            </section>`
          : ''
      }

      <section class="grid-2">
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">¿Me alcanza?</h3>
            ${
              dailyRef > 0
                ? `<span class="badge badge-primary">1 día = ${mask(dailyRef)}</span>`
                : `<span class="badge badge-neutral">${state.currency || 'PEN'}</span>`
            }
          </div>

          <div style="text-align:center;padding:6px 0">
            <div class="mono tabular" id="simLiveAmount" style="font-size:2.05rem;font-weight:700">${hide ? mask(initialSim) : fmt(initialSim)}</div>
            <input type="range" min="10" max="800" step="5" value="${initialSim}" id="simRange" class="sim-slider" aria-label="Monto a simular" />
            <div class="quick-presets" style="justify-content:center;margin-top:4px">
              <button type="button" class="chip" data-sim-val="25">${sym} 25</button>
              <button type="button" class="chip" data-sim-val="50">${sym} 50</button>
              <button type="button" class="chip" data-sim-val="100">${sym} 100</button>
              <button type="button" class="chip" data-sim-val="250">${sym} 250</button>
              <button type="button" class="chip" data-sim-val="500">${sym} 500</button>
            </div>
          </div>

          <div id="cfoAuditOutput">
            ${simRes ? renderAuditVerdict(simRes) : ''}
          </div>
        </div>

        ${renderIncomeSplitCard(hide)}
      </section>

      <section class="card">
        <div class="card-header">
          <h3 class="card-title">Plan de cierre</h3>
          <span class="badge badge-accent">${estSaved > 0 ? `Ahorras ~${mask(estSaved)}/mes` : 'Control activo'}</span>
        </div>
        <div class="list-stack">
          ${roadmapHtml}
        </div>
        <details class="apple-disclosure">
          <summary>Cómo cerrar sin cobros extra</summary>
          <p class="kpi-sub" style="margin-top:8px">
            Paga el total facturado, espera 48h, pide cierre definitivo y guarda la constancia.
          </p>
        </details>
      </section>
    </div>
  `;
}

// ---------- VIEW 5: REPORTES & AJUSTES ----------

const AI_IMPORT_PROMPT = `Convierte mi archivo Excel/CSV bancario al formato JSON de Mi Wallet.
Responde ÚNICAMENTE con un JSON válido (sin texto adicional) con esta estructura:

{
  "transactions": [
    {
      "type": "expense",
      "amount": 25.50,
      "date": "2026-12-20",
      "desc": "Almuerzo",
      "accountId": "debit-main",
      "targetAccountId": null,
      "category": "Comida",
      "channel": "card",
      "counterparty": ""
    }
  ]
}

Reglas:
- type: "expense" (gasto/cargo), "income" (ingreso/abono), "transfer" o "payment".
- amount: número positivo con hasta 2 decimales.
- date: formato YYYY-MM-DD.
- category: usa una de estas si aplica: Comida, Transporte, Servicios, Casa, Salud, Ocio, Pequeños gastos, Otros, Sueldo, Trabajo extra, Propinas, Bono, Otros ingresos.
- channel: "yape", "plin", "card", "cash", "transfer" o "deposit".
- accountId: "debit-main" (débito) o el id de tu tarjeta.
- Aquí tienes mis movimientos:
[PEGA TU CSV / EXCEL AQUÍ]`;

function renderCategoryDonut(monthKey, hide) {
  const donut = getCategoryDonutData(state, monthKey);
  lastDonutData = donut;
  const segments = Array.isArray(donut?.segments) ? donut.segments : [];
  const total = Number(donut?.total) || 0;
  const mask = (v) => maskAmount(fmt(v), hide, state);

  if (segments.length === 0 || total <= 0) {
    return `<p class="kpi-sub">Registra gastos para ver tu resumen.</p>`;
  }

  if (selectedDonutCategory && !segments.some((s) => s.category === selectedDonutCategory)) {
    selectedDonutCategory = null;
  }

  const r = 64;
  const c = 2 * Math.PI * r;
  let offset = 0;
  const circles = segments
    .map((seg) => {
      const pct = Math.max(0, Number(seg.pct) || 0);
      const len = Math.max(2, (pct / 100) * c);
      const dashOffset = -offset;
      offset += (pct / 100) * c;
      const isDim = selectedDonutCategory && selectedDonutCategory !== seg.category;
      const isSel = selectedDonutCategory === seg.category;
      return `<circle
        class="${isSel ? 'active' : ''}"
        cx="90" cy="90" r="${r}"
        fill="none"
        stroke="${esc(seg.color)}"
        stroke-width="${isSel ? 22 : 17}"
        stroke-dasharray="${len.toFixed(2)} ${Math.max(0, c - len).toFixed(2)}"
        stroke-dashoffset="${dashOffset.toFixed(2)}"
        opacity="${isDim ? 0.28 : 1}"
        data-donut-cat="${esc(seg.category)}"
      />`;
    })
    .join('');

  const activeSeg = selectedDonutCategory
    ? segments.find((s) => s.category === selectedDonutCategory)
    : null;
  const centerLabel = activeSeg ? activeSeg.category : 'Total';
  const centerVal = activeSeg ? activeSeg.amount : total;

  return `
    <div class="donut-wrap">
      <div class="donut-svg-box">
        <svg viewBox="0 0 180 180" class="donut-svg" role="img" aria-label="Gastos por categoría">
          <circle cx="90" cy="90" r="${r}" fill="none" stroke="var(--border)" stroke-width="17" opacity="0.4" />
          ${circles}
        </svg>
        <div class="donut-center" id="donutCenterText">
          <span class="donut-center-label">${esc(centerLabel)}</span>
          <span class="donut-center-val tabular ${hide ? 'balance-masked' : ''}">${mask(centerVal)}</span>
        </div>
      </div>
      <div class="donut-legend">
        ${segments
          .map((seg) => {
            const isSel = selectedDonutCategory === seg.category;
            return `
              <button type="button" class="donut-row ${isSel ? 'active' : ''}" data-donut-cat="${esc(seg.category)}">
                <span class="donut-row-left">
                  <span class="donut-dot" style="background:${esc(seg.color)}"></span>
                  <span class="donut-row-name">${esc(seg.category)}</span>
                </span>
                <span class="donut-row-pct">${Number(seg.pct).toFixed(0)}%</span>
                <span class="donut-row-val ${hide ? 'balance-masked' : ''}">${mask(seg.amount)}</span>
              </button>`;
          })
          .join('')}
      </div>
    </div>
  `;
}

function updateDonutHighlight(category) {
  selectedDonutCategory = selectedDonutCategory === category ? null : category;
  const donut = lastDonutData;
  if (!donut) return;
  const hide = !!state.hideBalance;
  const mask = (v) => maskAmount(fmt(v), hide, state);
  const activeSeg = selectedDonutCategory
    ? donut.segments.find((s) => s.category === selectedDonutCategory)
    : null;

  document.querySelectorAll('circle[data-donut-cat]').forEach((circle) => {
    const isSel = selectedDonutCategory === circle.dataset.donutCat;
    const isDim = selectedDonutCategory && !isSel;
    circle.setAttribute('stroke-width', isSel ? '22' : '17');
    circle.setAttribute('opacity', isDim ? '0.28' : '1');
    circle.classList.toggle('active', isSel);
  });
  document.querySelectorAll('.donut-row[data-donut-cat]').forEach((row) => {
    row.classList.toggle('active', selectedDonutCategory === row.dataset.donutCat);
  });

  const center = document.getElementById('donutCenterText');
  if (center) {
    center.innerHTML = `
      <span class="donut-center-label">${esc(activeSeg ? activeSeg.category : 'Total')}</span>
      <span class="donut-center-val tabular ${hide ? 'balance-masked' : ''}">${mask(activeSeg ? activeSeg.amount : donut.total)}</span>
    `;
  }
}

function renderReports() {
  const m = getMetrics(state);
  const hide = !!state.hideBalance;
  const mask = (v) => maskAmount(fmt(v), hide, state);
  const sym = curSym();
  const monthlyTceaSaved = m.estMonthlyInterestSaved || 0;
  const annualTceaSaved = monthlyTceaSaved * 12;
  const monthKey = selectedMonth || todayISO().slice(0, 7);

  const byCat = {};
  state.transactions
    .filter((t) => t.type === 'expense' && t.date.startsWith(monthKey))
    .forEach((t) => {
      byCat[t.category] = (byCat[t.category] || 0) + t.amount;
    });
  const budgets = state.categoryBudgets || {};
  const budgetCats = Object.keys(budgets);
  const groupSummary = getGroupSummary(state);

  const { token, gistId, lastSync } = state.syncConfig || {};
  const themePref = state.theme || 'light';
  const curAccent = state.accent || 'blue';
  const walletsEnabled = state.enableWallets !== false;
  const curCurrency = state.currency === 'USD' ? 'USD' : 'PEN';
  const usersCount = getUsers().length;
  const catList = getCategoriesFor(state, catTab);
  const protectedCat = catTab === 'income' ? 'Otros ingresos' : 'Otros';

  return `
    <section class="hero-balance" style="padding-top:4px">
      <span class="hero-label">Ahorro anual</span>
      <div class="hero-amount text-accent tabular ${hide ? 'balance-masked' : ''}" ${hide ? '' : `data-count-to="${annualTceaSaved}"`}>${mask(annualTceaSaved)}</div>
      <div class="hero-sub-pills">
        <span class="badge badge-accent">~${fmt(monthlyTceaSaved)}/mes</span>
        <span class="badge badge-neutral">Emergencia: ${mask(m.emergencyFund)} / ${fmt(state.emergencyGoal)}</span>
      </div>
    </section>

    <section class="card">
      <div class="card-header">
        <h3 class="card-title">Personalización</h3>
        <span class="badge badge-primary">${curCurrency}</span>
      </div>

      <div style="display:flex;flex-direction:column;gap:14px">
        <div>
          <div class="kpi-sub" style="margin-bottom:6px;font-weight:600">Tema</div>
          <div class="segmented" id="themeSegmented">
            <button type="button" class="seg-btn ${themePref === 'light' ? 'active' : ''}" data-set-theme="light">Claro</button>
            <button type="button" class="seg-btn ${themePref === 'dark' ? 'active' : ''}" data-set-theme="dark">Oscuro</button>
            <button type="button" class="seg-btn ${themePref === 'system' ? 'active' : ''}" data-set-theme="system">Sistema</button>
          </div>
        </div>

        <div>
          <div class="kpi-sub" style="margin-bottom:6px;font-weight:600">Color de acento</div>
          <div class="accent-picker" role="group" aria-label="Color de acento">
            ${ACCENT_OPTIONS.map(
              (a) =>
                `<button type="button" class="accent-swatch ${curAccent === a.id ? 'active' : ''}" data-accent-choice="${a.id}" aria-label="${esc(a.label)}" aria-pressed="${curAccent === a.id}" title="${esc(a.label)}"></button>`
            ).join('')}
          </div>
        </div>

        <div class="toggle-row">
          <div class="toggle-row-text">
            <span class="toggle-row-title">Billeteras Yape / Plin</span>
            <span class="toggle-row-sub">Mostrar tarjeta y accesos rápidos en Inicio</span>
          </div>
          <input type="checkbox" class="ios-switch" id="toggleWalletsSwitch" ${walletsEnabled ? 'checked' : ''} aria-label="Activar billeteras Yape y Plin" />
        </div>

        <form id="cfoParamsForm" class="form-stack">
          <div class="form-row">
            <label class="field">
              <span>Moneda principal</span>
              <select id="paramCurrency">
                <option value="PEN" ${curCurrency === 'PEN' ? 'selected' : ''}>S/ Soles (PEN)</option>
                <option value="USD" ${curCurrency === 'USD' ? 'selected' : ''}>$ Dólares (USD)</option>
              </select>
            </label>
            <label class="field">
              <span>Tipo de cambio (S/)</span>
              <input type="number" step="0.01" min="0.5" id="paramUsd" value="${state.usdRate}" inputmode="decimal" />
            </label>
          </div>
          <div class="form-row">
            <label class="field">
              <span>Meta emergencia (${sym})</span>
              <input type="number" step="50" min="0" id="paramGoal" value="${state.emergencyGoal}" inputmode="decimal" />
            </label>
            <label class="field">
              <span>Referencia diaria (${sym})</span>
              <input type="number" step="10" min="0" id="paramDailyRef" value="${Number(state.dailyWorkRef) || 0}" inputmode="decimal" placeholder="0 = desactivada" />
            </label>
          </div>
          <div class="form-row">
            <label class="field">
              <span>Reserva fija (${sym})</span>
              <input type="number" step="10" min="0" id="paramFixed" value="${state.fixedCommitmentsRemaining}" inputmode="decimal" />
            </label>
            <div style="display:flex;align-items:flex-end">
              <button type="submit" class="btn btn-ink btn-sm btn-full">Guardar</button>
            </div>
          </div>
          <span class="kpi-sub">Referencia diaria en 0 desactiva el cálculo de equivalencia en días.</span>
        </form>
      </div>
    </section>

    <section class="card">
      <div class="card-header">
        <h3 class="card-title">Categorías personalizadas</h3>
        <span class="badge badge-neutral">${catList.length}</span>
      </div>
      <div class="segmented" style="margin-bottom:12px">
        <button type="button" class="seg-btn ${catTab === 'expense' ? 'active' : ''}" data-cat-tab="expense">Gastos</button>
        <button type="button" class="seg-btn ${catTab === 'income' ? 'active' : ''}" data-cat-tab="income">Ingresos</button>
      </div>
      <div class="cat-chip-list" style="margin-bottom:12px">
        ${catList
          .map((cat) => {
            const isProtected = cat.toLowerCase() === protectedCat.toLowerCase();
            return `
              <span class="cat-chip">
                <span>${esc(cat)}</span>
                ${
                  isProtected
                    ? ''
                    : `<button type="button" class="cat-chip-del" data-del-cat="${esc(cat)}" aria-label="Eliminar ${esc(cat)}">×</button>`
                }
              </span>`;
          })
          .join('')}
      </div>
      <form id="addCustomCatForm" class="cat-add-row">
        <input type="text" id="newCatInput" maxlength="28" placeholder="Nueva categoría de ${catTab === 'income' ? 'ingresos' : 'gastos'}" aria-label="Nueva categoría" />
        <button type="submit" class="btn btn-ink btn-sm">+ Agregar</button>
      </form>
    </section>

    <section class="card">
      <div class="card-header">
        <h3 class="card-title">Topes (${esc(monthKey)})</h3>
        <span class="kpi-sub">Toca para editar</span>
      </div>
      <div style="display:flex;flex-direction:column;gap:8px">
        ${
          budgetCats.length === 0
            ? `<p class="kpi-sub">Sin topes definidos aún.</p>`
            : budgetCats
                .map((cat) => {
                  const limit = Number(budgets[cat]) || 0;
                  const spent = byCat[cat] || 0;
                  const pct = limit > 0 ? Math.min(100, Math.round((spent / limit) * 100)) : 0;
                  const over = limit > 0 && spent > limit;
                  return `
                    <div class="tx-row-tap" data-edit-budget="${esc(cat)}" style="padding:8px 10px">
                      <div class="list-head">
                        <span style="font-size:0.85rem;font-weight:600">${esc(cat)}</span>
                        <span class="tabular ${over ? 'text-danger' : ''}" style="font-size:0.82rem;font-weight:700">${mask(spent)} / ${fmt(limit)} (${pct}%)</span>
                      </div>
                      <div class="progress-track" style="margin-top:6px">
                        <div class="progress-fill" style="width:${pct}%;background:${over ? 'var(--danger)' : pct > 80 ? 'var(--warn)' : 'var(--primary)'}"></div>
                      </div>
                    </div>
                  `;
                })
                .join('')
        }
      </div>
    </section>

    <section class="grid-2">
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Últimos 28 días</h3>
          <span class="badge badge-neutral" id="heatTapPill">Toca un día</span>
        </div>
        ${render28DayHeatmap(m.dailySafeCap)}

        <hr style="border:none;border-top:1px solid var(--border);margin:16px 0" />
        <div class="card-header">
          <h3 class="card-title">Por categoría</h3>
          <button class="btn btn-sm btn-ghost" id="exportCsvBtn">CSV</button>
        </div>
        ${renderCategoryDonut(monthKey, hide)}
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Grupos de gasto</h3>
          <button type="button" class="btn btn-sm btn-ghost" id="addGroupFromReportsBtn">+ Grupo</button>
        </div>
        ${
          groupSummary.length === 0
            ? `<p class="kpi-sub">Crea un grupo (ej. "Viaje Cusco") para agrupar gastos y ver el total acumulado.</p>`
            : `<div class="list-stack">
                ${groupSummary
                  .map(
                    (g) => `
                  <div class="tx-row">
                    <div class="tx-left">
                      <span class="donut-dot" style="background:${esc(g.color || '#2F5D8C')};width:12px;height:12px;flex-shrink:0"></span>
                      <div class="tx-meta">
                        <div class="tx-desc">${esc(g.name)}</div>
                        <div class="tx-sub">${g.count} ${g.count === 1 ? 'movimiento' : 'movimientos'}</div>
                      </div>
                    </div>
                    <div class="tx-right" style="gap:8px">
                      <span class="tx-amount tabular ${hide ? 'balance-masked' : ''}">${mask(g.total)}</span>
                      <button type="button" class="tx-del" data-del-group="${esc(g.id)}" aria-label="Eliminar grupo ${esc(g.name)}">${SVG.trash}</button>
                    </div>
                  </div>`
                  )
                  .join('')}
              </div>`
        }

        <hr style="border:none;border-top:1px solid var(--border);margin:16px 0" />
        <details class="apple-disclosure">
          <summary>Importar con IA (Prompt copiable)</summary>
          <p class="kpi-sub" style="margin:8px 0">Copia este prompt y pégalo en ChatGPT, Claude o Gemini junto a tu Excel/CSV bancario.</p>
          <pre class="prompt-code-box" id="aiImportPromptBox">${esc(AI_IMPORT_PROMPT)}</pre>
          <button type="button" class="btn btn-ink btn-sm btn-full" id="copyAiPromptBtn" style="margin-top:8px">Copiar prompt</button>
        </details>

        <hr style="border:none;border-top:1px solid var(--border);margin:16px 0" />
        <div class="card-header">
          <h3 class="card-title">Cuenta (${usersCount})</h3>
          <span class="badge badge-primary">@${esc(activeUser())}</span>
        </div>
        <button type="button" class="btn btn-ink btn-sm btn-full" id="openUsersFromSettings">
          ${session?.role === 'admin' ? 'Gestionar usuarios' : 'Seguridad y sesión'}
        </button>

        <hr style="border:none;border-top:1px solid var(--border);margin:16px 0" />
        <div class="card-header">
          <h3 class="card-title">Respaldo nube</h3>
          <span class="badge ${token && gistId ? 'badge-accent' : 'badge-warn'}">${token && gistId ? 'Conectado' : 'Local'}</span>
        </div>
        <form id="syncForm" class="form-stack">
          <label class="field">
            <span>Token GitHub</span>
            <input type="password" id="syncToken" value="${token || ''}" placeholder="ghp_..." />
          </label>
          <label class="field">
            <span>ID respaldo</span>
            <input type="text" id="syncGistId" value="${gistId || ''}" placeholder="Automático" />
          </label>
          <div style="display:flex;flex-wrap:wrap;gap:8px">
            <button type="button" class="btn btn-ink btn-sm" id="pushGistBtn">Subir</button>
            <button type="button" class="btn btn-accent btn-sm" id="pullGistBtn">Bajar</button>
          </div>
          <div class="sync-inline-msg" id="syncInlineMsg" hidden></div>
          ${lastSync ? `<span class="kpi-sub">Último: ${new Date(lastSync).toLocaleTimeString('es-PE')}</span>` : ''}
        </form>

        <hr style="border:none;border-top:1px solid var(--border);margin:16px 0" />
        <div style="display:flex;flex-wrap:wrap;gap:8px">
          <button class="btn btn-ghost btn-sm" id="exportJsonBtn">Exportar</button>
          <label class="btn btn-ghost btn-sm" style="cursor:pointer">
            Importar
            <input type="file" id="importJsonInput" accept=".json" hidden />
          </label>
          <button class="btn btn-danger btn-sm" id="resetDataBtn">Reiniciar</button>
        </div>
      </div>
    </section>
  `;
}

// ---------- TACTILE NUMPAD & SHEET MODAL ----------

function sanitizeDecimalInput(raw) {
  let clean = String(raw || '').replace(/,/g, '.').replace(/[^0-9.]/g, '');
  const parts = clean.split('.');
  if (parts.length > 2) clean = parts[0] + '.' + parts.slice(1).join('');
  const [intPart, decPart] = clean.split('.');
  if (decPart !== undefined) {
    clean = `${intPart.slice(0, 7)}.${decPart.slice(0, 2)}`;
  } else {
    clean = intPart.slice(0, 7);
  }
  return clean;
}

function setNumpadValue(valStr) {
  numpadRaw = sanitizeDecimalInput(valStr);
  const num = Number(numpadRaw) || 0;
  document.getElementById('txAmount').value = num > 0 ? num.toFixed(2) : '';
  const inputEl = document.getElementById('numpadInput');
  if (inputEl && inputEl.value !== numpadRaw) {
    inputEl.value = numpadRaw;
  }

  const curEl = document.querySelector('#txModal .amount-currency');
  if (curEl) curEl.textContent = curSym();
  if (inputEl) inputEl.setAttribute('aria-label', `Monto en ${curSym()}`);

  const pill = document.getElementById('txRatePill');
  if (!pill) return;
  if (currentTxType === 'expense') {
    const ref = Number(state.dailyWorkRef) || 0;
    if (ref > 0) {
      pill.textContent =
        num > 0 ? `Equivale a ${(num / ref).toFixed(1)} días` : `Ref. diaria: ${fmt(ref)}`;
    } else {
      pill.textContent = state.currency === 'USD' ? 'Monto en dólares ($)' : 'Monto en soles (S/)';
    }
  } else if (currentTxType === 'payment') {
    pill.textContent = `1 USD = S/ ${(state.usdRate || USD_RATE_EST).toFixed(2)}`;
  } else if (currentTxType === 'transfer') {
    pill.textContent = 'Entre tus cuentas';
  } else {
    pill.textContent = 'Ingreso directo';
  }
}

function haptic(ms = 8) {
  try {
    if (navigator.vibrate && navigator.userActivation?.hasBeenActive) {
      navigator.vibrate(ms);
    }
  } catch {
    // sin soporte de vibración
  }
}

function handleNumpadKey(key) {
  haptic();
  if (key === 'back') {
    setNumpadValue(numpadRaw.slice(0, -1));
    return;
  }
  if (key === '.') {
    if (numpadRaw.includes('.')) return;
    setNumpadValue(numpadRaw === '' ? '0.' : numpadRaw + '.');
    return;
  }
  if (numpadRaw.includes('.')) {
    const [, dec] = numpadRaw.split('.');
    if (dec && dec.length >= 2) return;
  }
  if (numpadRaw.length >= 8) return;
  const next = numpadRaw === '0' ? key : numpadRaw + key;
  setNumpadValue(next);
}

function updateAccountHint() {
  const accId = document.getElementById('txAccount').value;
  const acc = state.accounts.find((a) => a.id === accId);
  const hint = document.getElementById('txAccountBalanceHint');
  if (acc && hint) {
    hint.textContent = `${acc.kind === 'credit' ? 'Deuda' : 'Saldo'}: ${fmt(acc.balance)}`;
  }

  const alertBox = document.getElementById('txCfoAlert');
  if (currentTxType === 'expense' && acc && acc.frozen) {
    alertBox.hidden = false;
    alertBox.textContent = `Congelada: ${acc.name}. Actívala en Cuentas.`;
  } else if (currentTxType === 'expense' && acc && acc.strategy === 'liquidate') {
    alertBox.hidden = false;
    alertBox.textContent = `${acc.name}: en cierre, evita usarla.`;
  } else if (currentTxType === 'expense' && acc && acc.kind === 'credit' && acc.limit > 0 && acc.strategy === 'active') {
    alertBox.hidden = false;
    alertBox.textContent = `${accountDisplayName(acc)}: mantén bajo ${fmt(acc.limit * 0.3)} (30%).`;
  } else {
    alertBox.hidden = true;
  }
}

function populateTxGroups(selectedGroupId = '') {
  const sel = document.getElementById('txGroup');
  if (!sel) return;
  const groups = Array.isArray(state.groups) ? state.groups : [];
  sel.innerHTML =
    `<option value="">Sin grupo</option>` +
    groups.map((g) => `<option value="${esc(g.id)}">${esc(g.name)}</option>`).join('');
  sel.value = selectedGroupId && groups.some((g) => g.id === selectedGroupId) ? selectedGroupId : '';
}

function updateInstallmentsVisibility() {
  const wrap = document.getElementById('txInstallmentsWrap');
  const sel = document.getElementById('txInstallments');
  const isEditing = !!document.getElementById('txEditId')?.value;
  if (wrap) wrap.hidden = currentTxType !== 'expense' || isEditing;
  if (sel && (currentTxType !== 'expense' || isEditing)) sel.value = '1';
}

function openTxModal(presetType = 'expense', presetData = {}) {
  currentTxType = presetType;
  const modal = document.getElementById('txModal');
  modal.hidden = false;
  const editEl = document.getElementById('txEditId');
  if (editEl) editEl.value = presetData.editId || '';
  lastAutoSuggestedCat = '';
  resetPendingReceipt();

  const receiptBtn = document.getElementById('txReceiptBtn');
  if (receiptBtn) {
    const supported = hasReceiptSupport();
    receiptBtn.disabled = !supported;
    receiptBtn.title = supported ? 'Adjuntar imagen o PDF' : 'IndexedDB no disponible';
  }

  const titles = {
    expense: presetData.editId ? 'Editar gasto' : 'Gasto',
    income: presetData.editId ? 'Editar ingreso' : 'Ingreso',
    payment: presetData.editId ? 'Editar pago' : 'Pagar tarjeta',
    transfer: presetData.editId ? 'Editar movimiento' : 'Mover dinero'
  };
  document.getElementById('txModalTitle').textContent = titles[currentTxType] || 'Registrar';

  document.querySelectorAll('#txTypeTabs .seg-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.type === currentTxType);
  });

  document.getElementById('txDate').value = presetData.date || todayISO();
  document.getElementById('txDesc').value = presetData.desc || '';
  document.getElementById('txCounterparty').value = presetData.counterparty || '';
  document.getElementById('txPasteText').value = '';
  const pasteWrap = document.getElementById('txPasteWrap');
  const walletsEnabled = state.enableWallets !== false;
  if (pasteWrap) {
    pasteWrap.hidden = !walletsEnabled;
    pasteWrap.open = walletsEnabled && !!presetData.p2p;
  }
  const instSel = document.getElementById('txInstallments');
  if (instSel) instSel.value = '1';
  populateTxGroups(presetData.groupId || '');
  txChannel = null;
  setNumpadValue(presetData.amount ? String(presetData.amount) : '');
  refreshTxFormFields(presetData);
  updateInstallmentsVisibility();
  if (window.matchMedia('(max-width: 768px), (pointer: coarse)').matches && !presetData.p2p) {
    setTimeout(() => {
      const inp = document.getElementById('numpadInput');
      if (inp) inp.focus();
    }, 90);
  }
}

function defaultTxDesc() {
  if (currentTxType === 'payment') return 'Pago tarjeta';
  if (currentTxType === 'transfer') {
    const t = state.accounts.find((a) => a.id === document.getElementById('txTargetAccount').value);
    return t ? `Mover a ${accountDisplayName(t)}` : 'Movimiento entre cuentas';
  }
  const cp = document.getElementById('txCounterparty').value.trim();
  if ((txChannel === 'yape' || txChannel === 'plin') && cp) {
    const label = CHANNELS[txChannel].label;
    return currentTxType === 'income' ? `${label} de ${cp}` : `${label} a ${cp}`;
  }
  return document.getElementById('txCategory').value || 'Movimiento';
}

function fillTransferTargets(preferred) {
  const sourceId = document.getElementById('txAccount').value;
  const targets = state.accounts.filter((a) => a.kind === 'debit' && a.id !== sourceId);
  const sel = document.getElementById('txTargetAccount');
  const current = preferred || sel.value;
  sel.innerHTML = targets
    .map((a) => `<option value="${a.id}">${esc(accountDisplayName(a))} (${fmt(a.balance)})</option>`)
    .join('');
  if (current && targets.some((a) => a.id === current)) sel.value = current;
}

function renderChannelChips(preferred) {
  const wrap = document.getElementById('txChannels');
  const cpWrap = document.getElementById('txCounterpartyWrap');
  const contactsWrap = document.getElementById('txContacts');
  const acc = state.accounts.find((a) => a.id === document.getElementById('txAccount').value);
  const walletsEnabled = state.enableWallets !== false;
  const rawOpts = currentTxType === 'payment' ? [] : channelOptionsFor(acc, currentTxType);
  const opts = walletsEnabled ? rawOpts : rawOpts.filter((c) => c !== 'yape' && c !== 'plin');

  if (preferred && opts.includes(preferred)) txChannel = preferred;
  else if (!opts.includes(txChannel)) txChannel = opts[0] || null;

  wrap.hidden = opts.length === 0;
  wrap.innerHTML = opts
    .map(
      (c) =>
        `<button type="button" class="chip channel-chip ${c === txChannel ? 'active' : ''}" data-channel="${c}" style="--ch:${CHANNELS[c].color}">${CHANNELS[c].label}</button>`
    )
    .join('');

  const isP2P =
    (txChannel === 'yape' || txChannel === 'plin') &&
    (currentTxType === 'expense' || currentTxType === 'income');
  cpWrap.hidden = !isP2P;
  document.getElementById('txCounterpartyPrefix').textContent =
    currentTxType === 'income' ? 'De' : 'Para';

  const contacts = isP2P ? getFrequentContacts(state, 5) : [];
  contactsWrap.hidden = contacts.length === 0;
  contactsWrap.innerHTML = contacts
    .map((c) => `<button type="button" class="chip" data-contact="${esc(c.name)}">${esc(c.name)}</button>`)
    .join('');
}

function onTxAccountChange() {
  if (currentTxType === 'transfer') fillTransferTargets();
  renderChannelChips();
  updateAccountHint();
}

function applyPastedMessage() {
  const parsed = parseWalletMessage(document.getElementById('txPasteText').value);
  if (!parsed) {
    showToast('Sin monto detectado.');
    return;
  }
  currentTxType = parsed.direction;
  document.querySelectorAll('#txTypeTabs .seg-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.type === currentTxType);
  });
  document.getElementById('txModalTitle').textContent =
    currentTxType === 'income' ? 'Ingreso' : 'Gasto';
  const walletAcc = parsed.channel
    ? state.accounts.find((a) => isOperating(a) && a.wallet === parsed.channel)
    : null;
  refreshTxFormFields({ accountId: walletAcc ? walletAcc.id : undefined, channel: parsed.channel || undefined });
  setNumpadValue(String(parsed.amount));
  document.getElementById('txCounterparty').value = parsed.counterparty || '';
  document.getElementById('txPasteWrap').open = false;
  haptic(12);
  showToast(
    `Detectado: ${fmt(parsed.amount)}${parsed.channel ? ` · ${CHANNELS[parsed.channel].label}` : ''}`
  );
}

function refreshTxFormFields(presetData = {}) {
  baseRefreshTxFormFields(presetData);

  const accountSel = document.getElementById('txAccount');
  const targetWrap = document.getElementById('txTargetWrap');
  const targetLabel = document.getElementById('txTargetLabel');
  const catSel = document.getElementById('txCategory');
  const presetsWrap = document.getElementById('txPresets');

  if (currentTxType === 'transfer') {
    const debits = state.accounts.filter((a) => a.kind === 'debit');
    const keep = presetData.accountId || accountSel.value;
    accountSel.innerHTML = debits
      .map((a) => `<option value="${a.id}">${esc(accountDisplayName(a))}</option>`)
      .join('');
    if (keep && debits.some((a) => a.id === keep)) accountSel.value = keep;
    fillTransferTargets(presetData.targetAccountId);
    targetWrap.hidden = false;
    catSel.hidden = true;
    targetLabel.textContent = 'Hacia';
    presetsWrap.innerHTML = '';
  } else if (currentTxType === 'payment') {
    targetLabel.textContent = 'Tarjeta destino';
  }

  renderChannelChips(presetData.channel);
  updateInstallmentsVisibility();
  updateAccountHint();
}

function baseRefreshTxFormFields(presetData = {}) {
  const accountSel = document.getElementById('txAccount');
  const targetWrap = document.getElementById('txTargetWrap');
  const targetSel = document.getElementById('txTargetAccount');
  const catSel = document.getElementById('txCategory');
  const presetsWrap = document.getElementById('txPresets');

  if (currentTxType === 'payment') {
    targetWrap.hidden = false;
    catSel.hidden = true;
    accountSel.innerHTML = state.accounts
      .filter((a) => a.kind === 'debit')
      .map((a) => `<option value="${a.id}">${a.name.replace(' (Sueldo + Grati)', '')}</option>`)
      .join('');
    targetSel.innerHTML = state.accounts
      .filter((a) => a.kind === 'credit' && a.strategy !== 'cancelled')
      .map((a) => `<option value="${a.id}">${esc(accountDisplayName(a))} (${fmt(a.balance)}${a.usdDebt ? ` + $${a.usdDebt.toFixed(2)}` : ''})</option>`)
      .join('');
    if (presetData.targetAccountId) targetSel.value = presetData.targetAccountId;
    presetsWrap.innerHTML = '';
  } else {
    targetWrap.hidden = true;
    catSel.hidden = false;

    const eligibleAccounts =
      currentTxType === 'income'
        ? state.accounts.filter((a) => a.kind === 'debit')
        : state.accounts.filter((a) => a.strategy !== 'cancelled');

    accountSel.innerHTML = eligibleAccounts
      .map((a) => `<option value="${a.id}">${esc(a.name.replace('Tarjeta ', '').replace(' (Sueldo + Grati)', ''))}</option>`)
      .join('');
    if (presetData.accountId) accountSel.value = presetData.accountId;

    const baseCats = getCategoriesFor(state, currentTxType) || [];
    const catList =
      presetData.category && !baseCats.includes(presetData.category)
        ? [presetData.category, ...baseCats]
        : baseCats;
    catSel.innerHTML = catList.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
    if (presetData.category) catSel.value = presetData.category;

    const sym = curSym();
    if (currentTxType === 'income') {
      const paydayChips = (Array.isArray(state.paydays) ? state.paydays : [])
        .filter((p) => Number(p.amount) > 0)
        .slice(0, 2)
        .map((p) => {
          const payload = JSON.stringify({ amount: Number(p.amount), desc: p.label, cat: 'Sueldo' });
          return `<button type="button" class="chip" data-preset='${esc(payload)}'>${esc(p.label)} (${sym} ${Number(p.amount).toLocaleString('es-PE')})</button>`;
        })
        .join('');
      const hasTips = state.accounts.some((a) => a.id === 'debit-tips');
      const tipChip = hasTips
        ? `<button type="button" class="chip" data-preset='{"amount":20,"desc":"Propina","cat":"Propinas","acc":"debit-tips"}'>Propina (${sym} 20)</button>`
        : '';
      presetsWrap.innerHTML = `
        ${paydayChips}
        <button type="button" class="chip" data-preset='{"amount":100,"desc":"Extra","cat":"Trabajo extra"}'>Extra (${sym} 100)</button>
        ${tipChip}
      `;
    } else {
      presetsWrap.innerHTML = `
        <button type="button" class="chip" data-preset='{"amount":15,"desc":"Menú","cat":"Comida"}'>Menú ${sym}15</button>
        <button type="button" class="chip" data-preset='{"amount":6,"desc":"Pasaje","cat":"Transporte"}'>Pasaje ${sym}6</button>
      `;
    }
  }
  updateAccountHint();
}

function openCardModal(cardId = null, presetKind = 'credit') {
  const modal = document.getElementById('cardModal');
  modal.hidden = false;
  const card = cardId ? state.accounts.find((a) => a.id === cardId) : null;

  document.getElementById('cardId').value = card ? card.id : '';
  document.getElementById('cardName').value = card ? card.name : '';
  document.getElementById('cardKind').value = card ? card.kind : presetKind;
  document.getElementById('cardBalance').value = card ? card.balance : 0;
  document.getElementById('cardLimit').value = card ? card.limit : 0;
  document.getElementById('cardDueDay').value = card?.dueDay || 12;
  document.getElementById('cardUsdDebt').value = card?.usdDebt || 0;
  document.getElementById('cardStrategy').value = card?.strategy || 'active';
  document.getElementById('cardBank').value = card?.bank || '';
  document.getElementById('cardWallet').value = card?.wallet || '';
  const incAvailEl = document.getElementById('cardIncludeAvailable');
  if (incAvailEl) incAvailEl.checked = card ? card.includeInAvailable !== false : true;

  const presetsWrap = document.getElementById('cardQuickPresets');
  if (presetsWrap) {
    presetsWrap.hidden = !!card;
    if (!card) {
      presetsWrap.innerHTML = CARD_QUICK_PRESETS.map(
        (p, i) => `<button type="button" class="chip" data-card-preset="${i}">${esc(p.label)}</button>`
      ).join('');
      presetsWrap.querySelectorAll('[data-card-preset]').forEach((btn) => {
        btn.onclick = () => {
          const p = CARD_QUICK_PRESETS[Number(btn.dataset.cardPreset)];
          if (!p) return;
          document.getElementById('cardName').value = p.name;
          document.getElementById('cardKind').value = p.kind;
          document.getElementById('cardBank').value = p.bank || '';
          document.getElementById('cardWallet').value = p.wallet || '';
          toggleCardFields();
          haptic();
          document.getElementById('cardBalance')?.focus();
        };
      });
    }
  }

  toggleCardFields();
}

function toggleCardFields() {
  const isCredit = document.getElementById('cardKind').value === 'credit';
  const sym = curSym();
  document.getElementById('cardLimitWrap').hidden = !isCredit;
  document.getElementById('cardCreditExtras').hidden = !isCredit;
  document.getElementById('cardStatusWrap').hidden = !isCredit;
  document.getElementById('cardBankExtras').hidden = isCredit;
  document.getElementById('cardBalanceLabel').textContent = isCredit ? `Deuda (${sym})` : `Saldo (${sym})`;
  const limitLabel = document.querySelector('#cardLimitWrap span');
  if (limitLabel) limitLabel.textContent = `Línea (${sym})`;
}

// ---------- RENDER & EVENTS ----------

function render() {
  applyTheme(state.theme, false);
  updateSyncStatusUI();

  const firstName = (session?.displayName || session?.username || 'Usuario').split(' ')[0];
  viewTitle.textContent =
    currentView === 'dashboard' ? `Hola, ${firstName}` : VIEW_TITLES[currentView] || 'Mi Wallet';

  const privBtn = document.getElementById('topbarPrivacyBtn');
  if (privBtn) privBtn.innerHTML = state.hideBalance ? SVG.eyeOff : SVG.eye;

  const bellDot = document.getElementById('bellDot');
  if (bellDot) bellDot.hidden = getPaymentRadar(state).urgentCount <= 0;

  if (currentView === 'dashboard') viewContainer.innerHTML = renderDashboard();
  else if (currentView === 'transactions') viewContainer.innerHTML = renderTransactions();
  else if (currentView === 'cards') viewContainer.innerHTML = renderCards();
  else if (currentView === 'cfo') {
    viewContainer.innerHTML = `
      <div class="segmented" style="margin-bottom:4px">
        <button type="button" class="seg-btn active" data-goto="cfo">Asesor</button>
        <button type="button" class="seg-btn" data-goto="subscriptions">Suscripciones</button>
        <button type="button" class="seg-btn" data-goto="reports">Resumen</button>
      </div>
      ${renderCFO()}
    `;
  } else if (currentView === 'subscriptions') {
    viewContainer.innerHTML = `
      <div class="segmented" style="margin-bottom:4px">
        <button type="button" class="seg-btn" data-goto="cfo">Asesor</button>
        <button type="button" class="seg-btn active" data-goto="subscriptions">Suscripciones</button>
        <button type="button" class="seg-btn" data-goto="reports">Resumen</button>
      </div>
      ${renderSubscriptions()}
    `;
  } else if (currentView === 'reports') {
    viewContainer.innerHTML = `
      <div class="segmented" style="margin-bottom:4px">
        <button type="button" class="seg-btn" data-goto="cfo">Asesor</button>
        <button type="button" class="seg-btn" data-goto="subscriptions">Suscripciones</button>
        <button type="button" class="seg-btn active" data-goto="reports">Resumen</button>
      </div>
      ${renderReports()}
    `;
  }

  animateCounters();
  bindViewEvents();
}

function bindViewEvents() {
  document.querySelectorAll('[data-space-id]').forEach((btn) => {
    btn.onclick = () => {
      const id = btn.dataset.spaceId;
      if (typeof setActiveSpace === 'function') {
        setActiveSpace(state, id, activeUser());
      } else {
        state.activeSpaceId = id;
        saveState(state, activeUser());
      }
      selectedDonutCategory = null;
      lastDonutData = null;
      haptic();
      render();
    };
  });

  const addSpaceBtn = document.getElementById('addSpaceBtn');
  if (addSpaceBtn) {
    addSpaceBtn.onclick = () => {
      const name = prompt('Nombre del nuevo espacio (ej. Viaje, Negocio):');
      const trimmed = String(name || '').trim();
      if (!trimmed) return;
      const res = addSpace(state, trimmed, '#2F5D8C', activeUser());
      const newId = res?.id || (Array.isArray(state.spaces) ? state.spaces[state.spaces.length - 1]?.id : null);
      if (newId && typeof setActiveSpace === 'function') {
        setActiveSpace(state, newId, activeUser());
      }
      selectedDonutCategory = null;
      haptic(12);
      showToast(`Espacio "${trimmed}" creado`);
      render();
    };
  }

  const bentoNewTxBtn = document.getElementById('bentoNewTxBtn');
  if (bentoNewTxBtn) bentoNewTxBtn.onclick = () => openTxModal('expense');

  document.querySelectorAll('[data-donut-cat]').forEach((el) => {
    el.onclick = () => {
      haptic();
      updateDonutHighlight(el.dataset.donutCat);
    };
  });

  const addGroupFromReportsBtn = document.getElementById('addGroupFromReportsBtn');
  if (addGroupFromReportsBtn) {
    addGroupFromReportsBtn.onclick = () => {
      const name = prompt('Nombre del grupo o viaje (ej. Cusco 2026):');
      const trimmed = String(name || '').trim();
      if (!trimmed) return;
      addGroup(state, trimmed, '#2F5D8C', activeUser());
      haptic(12);
      showToast(`Grupo "${trimmed}" creado`);
      render();
    };
  }

  document.querySelectorAll('[data-del-group]').forEach((btn) => {
    btn.onclick = () => {
      const gid = btn.dataset.delGroup;
      const g = (state.groups || []).find((x) => x.id === gid);
      if (!g) return;
      if (confirm(`¿Eliminar el grupo "${g.name}"? Los movimientos se conservan.`)) {
        deleteGroup(state, gid, activeUser());
        haptic();
        showToast('Grupo eliminado');
        render();
      }
    };
  });

  const copyAiPromptBtn = document.getElementById('copyAiPromptBtn');
  if (copyAiPromptBtn) {
    copyAiPromptBtn.onclick = async () => {
      const text = document.getElementById('aiImportPromptBox')?.textContent || AI_IMPORT_PROMPT;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text);
        } else {
          const ta = document.createElement('textarea');
          ta.value = text;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          document.body.removeChild(ta);
        }
        haptic(12);
        showToast('Prompt copiado');
      } catch {
        showToast('No se pudo copiar · selecciona el texto');
      }
    };
  }

  const dismissOnboardingBtn = document.getElementById('dismissOnboardingBtn');
  if (dismissOnboardingBtn) {
    dismissOnboardingBtn.onclick = () => {
      updatePreferences(state, { onboardingDismissed: true }, activeUser());
      haptic();
      render();
    };
  }

  document.querySelectorAll('[data-onboard-step]').forEach((btn) => {
    btn.onclick = () => {
      const step = btn.dataset.onboardStep;
      haptic();
      if (step === 'bank') openCardModal(null, 'debit');
      else if (step === 'card') openCardModal(null, 'credit');
      else if (step === 'payday') openPaydaysModal();
      else if (step === 'tx') openTxModal('expense');
    };
  });

  const openPaydaysFromCfo = document.getElementById('openPaydaysFromCfo');
  if (openPaydaysFromCfo) {
    openPaydaysFromCfo.onclick = () => openPaydaysModal();
  }

  const editSplitPaydaysBtn = document.getElementById('editSplitPaydaysBtn');
  if (editSplitPaydaysBtn) {
    editSplitPaydaysBtn.onclick = () => openPaydaysModal();
  }

  document.querySelectorAll('[data-split-payday]').forEach((btn) => {
    btn.onclick = () => {
      haptic();
      updateIncomeSplitCard(btn.dataset.splitPayday);
    };
  });

  const regSplitPaydayBtn = document.getElementById('regSplitPaydayBtn');
  if (regSplitPaydayBtn) {
    regSplitPaydayBtn.onclick = () => {
      const paydays = getSortedPaydays();
      const pd = paydays.find((p) => p.id === regSplitPaydayBtn.dataset.paydayId) || paydays[0];
      if (!pd) return;
      openTxModal('income', {
        amount: pd.amount > 0 ? pd.amount : undefined,
        desc: pd.label,
        category: 'Sueldo'
      });
    };
  }

  document.querySelectorAll('[data-fc-idx]').forEach((el) => {
    el.addEventListener('click', () => {
      haptic();
      updateForecastSelection(el.dataset.fcIdx);
    });
  });

  document.querySelectorAll('[data-accent-choice]').forEach((btn) => {
    btn.onclick = () => {
      const accent = btn.dataset.accentChoice;
      updatePreferences(state, { accent }, activeUser());
      applyTheme(state.theme, false);
      haptic();
      const found = ACCENT_OPTIONS.find((a) => a.id === accent);
      showToast(`Acento: ${found ? found.label : accent}`);
      render();
    };
  });

  const toggleWalletsSwitch = document.getElementById('toggleWalletsSwitch');
  if (toggleWalletsSwitch) {
    toggleWalletsSwitch.onchange = (e) => {
      const enabled = !!e.target.checked;
      updatePreferences(state, { enableWallets: enabled }, activeUser());
      haptic();
      showToast(enabled ? 'Yape / Plin activado' : 'Yape / Plin ocultado');
      render();
    };
  }

  document.querySelectorAll('[data-cat-tab]').forEach((btn) => {
    btn.onclick = () => {
      catTab = btn.dataset.catTab === 'income' ? 'income' : 'expense';
      haptic();
      render();
    };
  });

  document.querySelectorAll('[data-del-cat]').forEach((btn) => {
    btn.onclick = () => {
      const res = removeCustomCategory(state, catTab, btn.dataset.delCat, activeUser());
      if (!res.ok) {
        showToast(res.reason || 'No se pudo eliminar');
        return;
      }
      haptic();
      showToast('Categoría eliminada');
      render();
    };
  });

  const addCustomCatForm = document.getElementById('addCustomCatForm');
  if (addCustomCatForm) {
    addCustomCatForm.onsubmit = (e) => {
      e.preventDefault();
      const inp = document.getElementById('newCatInput');
      const val = inp ? inp.value.trim() : '';
      const res = addCustomCategory(state, catTab, val, activeUser());
      if (!res.ok) {
        showToast(res.reason || 'Categoría inválida');
        return;
      }
      haptic(12);
      showToast(`Agregada: ${val}`);
      render();
    };
  }

  const shiftMonth = (delta) => {
    const [y, m] = selectedMonth.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    selectedMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    haptic();
    render();
  };
  const prevBtn = document.getElementById('prevMonthBtn');
  if (prevBtn) prevBtn.onclick = () => shiftMonth(-1);
  const nextBtn = document.getElementById('nextMonthBtn');
  if (nextBtn) nextBtn.onclick = () => shiftMonth(1);

  const shiftSubMonth = (delta) => {
    const [y, m] = subMonth.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    subMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    subFlipDir = delta > 0 ? 'next' : 'prev';
    haptic();
    render();
  };
  const subPrevBtn = document.getElementById('subPrevMonth');
  if (subPrevBtn) subPrevBtn.onclick = () => shiftSubMonth(-1);
  const subNextBtn = document.getElementById('subNextMonth');
  if (subNextBtn) subNextBtn.onclick = () => shiftSubMonth(1);

  const subSortBtn = document.getElementById('subSortBtn');
  if (subSortBtn) {
    subSortBtn.onclick = () => {
      subSortBy = subSortBy === 'date' ? 'amount' : 'date';
      haptic();
      render();
    };
  }
  const addSubBtn = document.getElementById('addSubBtn');
  if (addSubBtn) addSubBtn.onclick = () => openSubModal();
  const addSubEmptyBtn = document.getElementById('addSubEmptyBtn');
  if (addSubEmptyBtn) addSubEmptyBtn.onclick = () => openSubModal();

  document.querySelectorAll('[data-open-sub]').forEach((el) => {
    el.onclick = () => openSubDetailModal(el.dataset.openSub);
  });

  const togglePrivacyBtn = document.getElementById('togglePrivacyBtn');
  if (togglePrivacyBtn) {
    togglePrivacyBtn.onclick = () => {
      state.hideBalance = !state.hideBalance;
      saveState(state, activeUser());
      render();
    };
  }

  document.querySelectorAll('[data-filter-account]').forEach((el) => {
    el.onclick = () => {
      const id = el.dataset.filterAccount;
      if (currentView === 'transactions') {
        txAccountFilter = txAccountFilter === id ? 'all' : id;
        saveFilters();
        render();
      } else {
        txAccountFilter = id;
        txChannelFilter = 'all';
        txFilterType = 'all';
        saveFilters();
        switchView('transactions');
      }
    };
  });

  document.querySelectorAll('[data-filter-channel]').forEach((el) => {
    el.onclick = () => {
      const id = el.dataset.filterChannel;
      if (currentView === 'transactions') {
        txChannelFilter = txChannelFilter === id ? 'all' : id;
        saveFilters();
        render();
      } else {
        txChannelFilter = id;
        txAccountFilter = 'all';
        txFilterType = 'all';
        saveFilters();
        switchView('transactions');
      }
    };
  });

  document.querySelectorAll('[data-heat-info]').forEach((cell) => {
    cell.onclick = () => {
      const pill = document.getElementById('heatTapPill');
      if (pill) pill.textContent = cell.dataset.heatInfo;
      haptic();
    };
  });

  const cta = document.getElementById('simRegisterBtn');
  if (cta) {
    cta.onclick = () =>
      openTxModal('expense', { amount: Number(cta.dataset.simRegister) || 0 });
  }

  const qaWallet = document.getElementById('qaWallet');
  if (qaWallet) {
    qaWallet.onclick = () => {
      const w =
        state.accounts.find((a) => isOperating(a) && a.wallet === 'yape') ||
        state.accounts.find((a) => isOperating(a) && a.wallet);
      openTxModal('expense', { accountId: w ? w.id : undefined, p2p: true });
    };
  }

  const qaMove = document.getElementById('qaMove');
  if (qaMove) qaMove.onclick = () => openTxModal('transfer');

  document.querySelectorAll('[data-move-from]').forEach((el) => {
    el.onclick = () => openTxModal('transfer', { accountId: el.dataset.moveFrom });
  });

  const openUsersFromSettings = document.getElementById('openUsersFromSettings');
  if (openUsersFromSettings) openUsersFromSettings.onclick = () => openUsersModal();

  const qaAddExpense = document.getElementById('qaAddExpense');
  if (qaAddExpense) qaAddExpense.onclick = () => openTxModal('expense');

  const qaPayCard = document.getElementById('qaPayCard');
  if (qaPayCard) qaPayCard.onclick = () => openTxModal('payment', { desc: 'Pago tarjeta' });

  const qaAddIncome = document.getElementById('qaAddIncome');
  if (qaAddIncome) qaAddIncome.onclick = () => openTxModal('income');

  const pillAddAccount = document.getElementById('pillAddAccount');
  if (pillAddAccount) pillAddAccount.onclick = () => openCardModal(null);

  document.querySelectorAll('[data-quick-pay]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const card = state.accounts.find((a) => a.id === btn.dataset.quickPay);
      const rate = state.usdRate || USD_RATE_EST;
      const totalDue = +(card.balance + (card.usdDebt || 0) * rate).toFixed(2);
      openTxModal('payment', {
        targetAccountId: card.id,
        amount: totalDue,
        desc: `Pago ${card.name.replace('Tarjeta ', '')}`
      });
    });
  });

  document.querySelectorAll('[data-freeze-card]').forEach((btn) => {
    btn.onclick = () => {
      const card = state.accounts.find((a) => a.id === btn.dataset.freezeCard);
      if (card) {
        card.frozen = !card.frozen;
        saveState(state, activeUser());
        showToast(card.frozen ? `${card.name} congelada` : `${card.name} activa`);
        render();
      }
    };
  });

  const bindTxListRows = (root = document) => {
    root.querySelectorAll('[data-open-tx]').forEach((row) => {
      row.onclick = () => openTxDetail(row.dataset.openTx);
      row.onkeydown = (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          openTxDetail(row.dataset.openTx);
        }
      };
    });
    const emptyClear = root.getElementById
      ? root.getElementById('emptyClearFiltersBtn')
      : root.querySelector('#emptyClearFiltersBtn');
    if (emptyClear) {
      emptyClear.onclick = () => {
        txFilterType = 'all';
        txAccountFilter = 'all';
        txChannelFilter = 'all';
        txSearchQuery = '';
        saveFilters();
        haptic();
        render();
      };
    }
    const emptyAdd = root.getElementById
      ? root.getElementById('emptyAddTxBtn')
      : root.querySelector('#emptyAddTxBtn');
    if (emptyAdd) emptyAdd.onclick = () => openTxModal('expense');
  };
  bindTxListRows(document);

  const openTxFiltersBtn = document.getElementById('openTxFiltersBtn');
  if (openTxFiltersBtn) openTxFiltersBtn.onclick = () => openTxFiltersModal();

  const clearTxFiltersBtn = document.getElementById('clearTxFiltersBtn');
  if (clearTxFiltersBtn) {
    clearTxFiltersBtn.onclick = () => {
      txFilterType = 'all';
      txAccountFilter = 'all';
      txChannelFilter = 'all';
      saveFilters();
      haptic();
      render();
    };
  }

  const openPaydaysBtn = document.getElementById('openPaydaysBtn');
  if (openPaydaysBtn) openPaydaysBtn.onclick = () => openPaydaysModal();

  const radarConfigPaydays = document.getElementById('radarConfigPaydays');
  if (radarConfigPaydays) radarConfigPaydays.onclick = () => openPaydaysModal();

  const radarToggleAllBtn = document.getElementById('radarToggleAllBtn');
  if (radarToggleAllBtn) {
    radarToggleAllBtn.onclick = () => {
      radarShowAll = !radarShowAll;
      haptic();
      render();
    };
  }

  const radarAlertToggleBtn = document.getElementById('radarAlertToggleBtn');
  if (radarAlertToggleBtn) {
    radarAlertToggleBtn.onclick = () => handleToggleRadarAlerts();
  }

  const radarExportIcsBtn = document.getElementById('radarExportIcsBtn');
  if (radarExportIcsBtn) {
    radarExportIcsBtn.onclick = () => {
      const radar = getPaymentRadar(state);
      exportRadarICS(radar.items, 'mi-wallet-pagos.ics');
    };
  }

  document.querySelectorAll('[data-radar-pay-sub]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const subId = btn.dataset.radarPaySub;
      const monthKey = btn.dataset.radarMonth;
      const subName = btn.dataset.radarName || 'Suscripción';
      const res = toggleSubscriptionPaid(state, subId, monthKey, activeUser());
      haptic(12);
      render();
      if (res.paid) {
        showToast(`${subName} pagado`, () => {
          toggleSubscriptionPaid(state, subId, monthKey, activeUser());
          showToast('Revertido');
          render();
        });
      }
    });
  });

  document.querySelectorAll('[data-edit-budget]').forEach((row) => {
    row.onclick = () => {
      const cat = row.dataset.editBudget;
      const cur = (state.categoryBudgets || {})[cat] || 0;
      const next = prompt(`Tope mensual para "${cat}" (${curSym()}):`, String(cur));
      if (next === null) return;
      const num = Number(next);
      if (!Number.isFinite(num) || num < 0) return;
      state.categoryBudgets = { ...(state.categoryBudgets || {}), [cat]: Math.round(num * 100) / 100 };
      saveState(state, activeUser());
      haptic();
      showToast(`Tope ${cat}: ${fmt(num)}`);
      render();
    };
  });

  document.querySelectorAll('[data-del-tx]').forEach((btn) => {
    btn.addEventListener('click', () => handleDeleteTx(btn.dataset.delTx));
  });

  document.querySelectorAll('[data-goto]').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.goto));
  });

  document.querySelectorAll('[data-set-theme]').forEach((btn) => {
    btn.addEventListener('click', () => {
      applyTheme(btn.dataset.setTheme, true);
      showToast(`Tema: ${btn.textContent.trim()}`);
      render();
    });
  });

  const simRange = document.getElementById('simRange');
  if (simRange) {
    simRange.addEventListener('input', (e) => updateSimulator(e.target.value));
  }
  document.querySelectorAll('[data-sim-val]').forEach((chip) => {
    chip.onclick = () => updateSimulator(chip.dataset.simVal);
  });

  const txSearch = document.getElementById('txSearch');
  if (txSearch) {
    txSearch.addEventListener('input', (e) => {
      txSearchQuery = e.target.value;
      saveFilters();
      const list = getFilteredTransactions(txSearchQuery);
      const countEl = document.getElementById('txCountLabel');
      if (countEl) countEl.textContent = `Movimientos (${list.length})`;
      const container = document.getElementById('txFullList');
      if (container) {
        container.innerHTML = renderGroupedTransactions(list);
        bindTxListRows(container);
      }
    });
  }

  const addNewCardBtn = document.getElementById('addNewCardBtn');
  if (addNewCardBtn) addNewCardBtn.onclick = () => openCardModal(null);

  const quickTransferEF = document.getElementById('quickTransferEF');
  if (quickTransferEF) {
    quickTransferEF.onclick = () =>
      openTxModal('income', {
        amount: 100,
        desc: 'Aporte Emergencia',
        accountId: 'debit-emergency',
        category: 'Otros ingresos'
      });
  }

  document.querySelectorAll('[data-edit-card]').forEach((b) => {
    b.onclick = () => openCardModal(b.dataset.editCard);
  });

  document.querySelectorAll('[data-cancel-card]').forEach((b) => {
    b.onclick = () => {
      const card = state.accounts.find((a) => a.id === b.dataset.cancelCard);
      if (card && confirm(`¿Cerrar ${card.name}?`)) {
        card.strategy = 'cancelled';
        card.balance = 0;
        card.usdDebt = 0;
        saveState(state, activeUser());
        showToast(`${card.name} cerrada`);
        render();
      }
    };
  });

  const cfoParamsForm = document.getElementById('cfoParamsForm');
  if (cfoParamsForm) {
    cfoParamsForm.onsubmit = (e) => {
      e.preventDefault();
      const currency = document.getElementById('paramCurrency')?.value === 'USD' ? 'USD' : 'PEN';
      const usdRate = Number(document.getElementById('paramUsd').value) || USD_RATE_EST;
      const emergencyGoal = Math.max(0, Number(document.getElementById('paramGoal').value) || 0);
      const dailyWorkRef = Math.max(0, Number(document.getElementById('paramDailyRef')?.value) || 0);
      state.fixedCommitmentsRemaining = Math.max(0, Number(document.getElementById('paramFixed').value) || 0);
      updatePreferences(state, { currency, usdRate, emergencyGoal, dailyWorkRef }, activeUser());
      haptic(12);
      showToast('Preferencias guardadas');
      render();
    };
  }

  const pushBtn = document.getElementById('pushGistBtn');
  const pullBtn = document.getElementById('pullGistBtn');
  const runSync = async (direction) => {
    const token = document.getElementById('syncToken').value.trim();
    const gistId = document.getElementById('syncGistId').value.trim();
    const msgEl = document.getElementById('syncInlineMsg');
    if (!token) {
      if (msgEl) {
        msgEl.hidden = false;
        msgEl.className = 'sync-inline-msg error';
        msgEl.textContent = 'Ingresa tu token primero.';
      }
      return;
    }
    const activeBtn = direction === 'push' ? pushBtn : pullBtn;
    const origText = activeBtn.textContent;
    pushBtn.disabled = true;
    pullBtn.disabled = true;
    activeBtn.innerHTML = `${SVG.spinner} <span>${direction === 'push' ? 'Subiendo...' : 'Bajando...'}</span>`;
    if (msgEl) msgEl.hidden = true;
    try {
      state.syncConfig.token = token;
      state.syncConfig.gistId = gistId;
      if (direction === 'push') saveState(state, activeUser());
      state = await syncWithGist(state, direction, activeUser());
      showToast(direction === 'push' ? 'Sincronizado en GitHub' : 'Actualizado desde GitHub');
      render();
    } catch (err) {
      if (msgEl) {
        msgEl.hidden = false;
        msgEl.className = 'sync-inline-msg error';
        msgEl.textContent = err.message || 'Error al sincronizar';
      }
      pushBtn.disabled = false;
      pullBtn.disabled = false;
      activeBtn.textContent = origText;
    }
  };
  if (pushBtn) pushBtn.onclick = () => runSync('push');
  if (pullBtn) pullBtn.onclick = () => runSync('pull');

  const exportCsvBtn = document.getElementById('exportCsvBtn');
  if (exportCsvBtn) {
    exportCsvBtn.onclick = () => {
      const rows = [['Fecha', 'Tipo', 'Monto', 'Descripcion', 'Categoria', 'Cuenta']];
      state.transactions.forEach((t) => {
        const acc = state.accounts.find((a) => a.id === t.accountId)?.name || '';
        rows.push([t.date, t.type, t.amount, `"${t.desc}"`, `"${t.category}"`, `"${acc}"`]);
      });
      downloadFile(`mi-wallet-${activeUser()}-${todayISO()}.csv`, rows.map((r) => r.join(',')).join('\n'), 'text/csv');
    };
  }

  const exportJsonBtn = document.getElementById('exportJsonBtn');
  if (exportJsonBtn) {
    exportJsonBtn.onclick = () => {
      downloadFile(`mi-wallet-${activeUser()}-${todayISO()}.json`, JSON.stringify(state, null, 2), 'application/json');
    };
  }

  const importJsonInput = document.getElementById('importJsonInput');
  if (importJsonInput) {
    importJsonInput.onchange = (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          if (!parsed.accounts || !parsed.transactions) throw new Error('Archivo inválido');
          state = parsed;
          saveState(state, activeUser());
          showToast('Restaurado');
          render();
        } catch (err) {
          alert(err.message);
        }
      };
      reader.readAsText(file);
    };
  }

  const resetDataBtn = document.getElementById('resetDataBtn');
  if (resetDataBtn) {
    resetDataBtn.onclick = () => {
      if (confirm('¿Reiniciar los datos de esta cuenta?')) {
        state =
          activeUser() === 'pcavero'
            ? createInitialState()
            : createBlankUserState(session?.displayName || activeUser(), 0, state.currency || 'PEN');
        saveState(state, activeUser());
        showToast('Datos reiniciados');
        render();
      }
    };
  }
}

function updateSimulator(val) {
  const amt = Number(val) || 0;
  const simRange = document.getElementById('simRange');
  if (simRange) simRange.value = amt;
  const lbl = document.getElementById('simLiveAmount');
  if (lbl) lbl.textContent = state.hideBalance ? maskFmt(amt) : fmt(amt);
  const res = evaluatePurchase(state, 'Simulación', amt);
  const out = document.getElementById('cfoAuditOutput');
  if (res && out) {
    out.innerHTML = renderAuditVerdict(res);
    const cta = document.getElementById('simRegisterBtn');
    if (cta) {
      cta.onclick = () => openTxModal('expense', { amount: Number(cta.dataset.simRegister) || 0 });
    }
  }
}

function renderAuditVerdict(res) {
  const m = getMetrics(state);
  const hide = !!state.hideBalance;
  const remaining = Math.max(0, m.freeCashAfterUrgent - (Number(res.amount) || 0));
  const showDays = Number(state.dailyWorkRef) > 0 && res.mozoDays > 0;
  const verdictLabels = {
    approved: 'Sí te alcanza',
    defer: 'Mejor espera',
    rejected: 'No te conviene'
  };
  const verdictText = verdictLabels[res.cssClass] || res.verdict;
  const safeReason = hide
    ? res.cssClass === 'approved'
      ? 'No afecta tus pagos ni tu reserva.'
      : res.cssClass === 'defer'
      ? 'Supera tu ritmo diario con deudas por cerrar.'
      : 'Dejaría tu margen libre muy ajustado.'
    : res.reason;

  return `
    <div class="verdict-box ${res.cssClass}">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
        <strong style="font-size:0.92rem;display:inline-flex;align-items:center;gap:7px">
          <span class="verdict-dot ${res.cssClass}" aria-hidden="true"></span>
          <span>${esc(verdictText)}</span>
        </strong>
        ${showDays ? `<span class="badge badge-neutral mono">${res.mozoDays.toFixed(1)} días</span>` : ''}
      </div>
      <p class="kpi-sub" style="margin-top:6px">${esc(safeReason)}</p>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-top:8px;padding-top:8px;border-top:1px solid var(--border)">
        <div>
          <span class="kpi-sub">Te quedan</span>
          <div class="tabular" style="font-weight:700;font-size:0.88rem">${maskFmt(remaining)}</div>
        </div>
        <div style="text-align:right">
          <span class="kpi-sub">Nuevo límite</span>
          <div class="tabular" style="font-weight:700;font-size:0.88rem">${maskFmt(res.newDailyCap)}/día</div>
        </div>
      </div>
      ${
        res.cssClass !== 'rejected'
          ? `<button type="button" class="btn btn-sm btn-ink" id="simRegisterBtn" data-sim-register="${res.amount}" style="margin-top:10px;width:100%">Registrar gasto</button>`
          : ''
      }
    </div>
  `;
}

function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

// ---------- GLOBAL EVENTS ----------

document.querySelectorAll('.nav-item, .bottom-item').forEach((btn) => {
  btn.addEventListener('click', () => switchView(btn.dataset.view));
});

const desktopAddBtn = document.getElementById('desktopAddBtn');
if (desktopAddBtn) desktopAddBtn.onclick = () => openTxModal('expense');

const userMenuBtn = document.getElementById('userMenuBtn');
if (userMenuBtn) userMenuBtn.onclick = () => openUsersModal();

const desktopUsersBtn = document.getElementById('desktopUsersBtn');
if (desktopUsersBtn) desktopUsersBtn.onclick = () => openUsersModal();

const topbarPrivacyBtn = document.getElementById('topbarPrivacyBtn');
if (topbarPrivacyBtn) {
  topbarPrivacyBtn.onclick = () => {
    state.hideBalance = !state.hideBalance;
    saveState(state, activeUser());
    haptic();
    render();
  };
}

const topbarBoltBtn = document.getElementById('topbarBoltBtn');
if (topbarBoltBtn) {
  topbarBoltBtn.onclick = () => {
    if (state.enableWallets === false) {
      openTxModal('expense');
      return;
    }
    const w =
      state.accounts.find((a) => isOperating(a) && a.wallet === 'yape') ||
      state.accounts.find((a) => isOperating(a) && a.wallet);
    openTxModal('expense', { accountId: w ? w.id : undefined, p2p: true });
  };
}

const topbarAlertBtn = document.getElementById('topbarAlertBtn');
if (topbarAlertBtn) {
  topbarAlertBtn.onclick = () => {
    const radar = getPaymentRadar(state);
    switchView(radar.urgentCount > 0 ? 'cards' : 'cfo');
  };
}

const mobileFabBtn = document.getElementById('mobileFabBtn');
if (mobileFabBtn) mobileFabBtn.onclick = () => openTxModal('expense');

document.getElementById('themeToggleBtn').onclick = () => {
  const next = resolveTheme(state.theme) === 'light' ? 'dark' : 'light';
  applyTheme(next, true);
  showToast(next === 'light' ? 'Tema Claro' : 'Tema Oscuro');
  if (currentView === 'reports') render();
};

document.querySelectorAll('.modal-backdrop').forEach((bd) => {
  bd.addEventListener('click', (e) => {
    if (e.target === bd) {
      bd.hidden = true;
      if (bd.id === 'txModal') resetPendingReceipt();
      if (bd.id === 'txDetailModal') {
        activeDetailTxId = null;
        revokeActiveReceiptUrl();
      }
    }
  });
});

document.querySelectorAll('[data-close-modal]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const id = btn.dataset.closeModal;
    document.getElementById(id).hidden = true;
    if (id === 'txModal') resetPendingReceipt();
    if (id === 'txDetailModal') {
      activeDetailTxId = null;
      revokeActiveReceiptUrl();
    }
  });
});

document.querySelectorAll('#txTypeTabs .seg-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    currentTxType = btn.dataset.type;
    document.querySelectorAll('#txTypeTabs .seg-btn').forEach((b) => {
      b.classList.toggle('active', b === btn);
    });
    setNumpadValue(numpadRaw);
    refreshTxFormFields();
  });
});

document.getElementById('numpadInput')?.addEventListener('input', (e) => {
  const clean = sanitizeDecimalInput(e.target.value);
  if (e.target.value !== clean) e.target.value = clean;
  setNumpadValue(clean);
});

document.getElementById('numpad').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-key]');
  if (!btn) return;
  handleNumpadKey(btn.dataset.key);
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    const openModals = Array.from(document.querySelectorAll('.modal-backdrop:not([hidden])'));
    if (openModals.length > 0) {
      const top = openModals[openModals.length - 1];
      top.hidden = true;
      if (top.id === 'txModal') resetPendingReceipt();
      if (top.id === 'txDetailModal') {
        activeDetailTxId = null;
        revokeActiveReceiptUrl();
      }
      e.preventDefault();
    }
    return;
  }
  const modal = document.getElementById('txModal');
  if (modal.hidden) return;
  const activeTag = document.activeElement?.tagName;
  if (activeTag === 'INPUT' || activeTag === 'SELECT' || activeTag === 'TEXTAREA') return;
  if (/^[0-9]$/.test(e.key)) {
    e.preventDefault();
    handleNumpadKey(e.key);
  } else if (e.key === '.' || e.key === ',') {
    e.preventDefault();
    handleNumpadKey('.');
  } else if (e.key === 'Backspace') {
    e.preventDefault();
    handleNumpadKey('back');
  }
});

document.getElementById('txPresets').addEventListener('click', (e) => {
  const chip = e.target.closest('[data-preset]');
  if (!chip) return;
  const p = JSON.parse(chip.dataset.preset);
  setNumpadValue(String(p.amount));
  document.getElementById('txDesc').value = p.desc;
  if (p.cat) document.getElementById('txCategory').value = p.cat;
  if (p.acc) {
    document.getElementById('txAccount').value = p.acc;
    updateAccountHint();
  }
});

document.getElementById('txAccount').addEventListener('change', onTxAccountChange);

document.getElementById('txChannels').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-channel]');
  if (!btn) return;
  txChannel = btn.dataset.channel;
  haptic();
  renderChannelChips();
});

document.getElementById('txContacts').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-contact]');
  if (!btn) return;
  document.getElementById('txCounterparty').value = btn.dataset.contact;
  haptic();
});

document.getElementById('txPasteParseBtn').addEventListener('click', applyPastedMessage);

document.getElementById('txDesc')?.addEventListener('input', (e) => {
  if (document.getElementById('txEditId')?.value) return;
  if (currentTxType !== 'expense' && currentTxType !== 'income') return;
  const val = String(e.target.value || '').trim();
  if (val.length < 2) return;
  const suggested = suggestCategory(state, val);
  if (!suggested) return;
  const catSel = document.getElementById('txCategory');
  if (!catSel) return;
  const hasOption = Array.from(catSel.options).some((opt) => opt.value === suggested);
  if (hasOption && catSel.value !== suggested) {
    catSel.value = suggested;
    if (lastAutoSuggestedCat !== suggested) {
      lastAutoSuggestedCat = suggested;
      showToast(`Categoría sugerida: ${suggested}`);
    }
  }
});

document.getElementById('txAddGroupBtn')?.addEventListener('click', () => {
  const name = prompt('Nombre del grupo o viaje (ej. Cusco 2026):');
  const trimmed = String(name || '').trim();
  if (!trimmed) return;
  const res = addGroup(state, trimmed, '#2F5D8C', activeUser());
  const newId = res?.id || (Array.isArray(state.groups) ? state.groups[state.groups.length - 1]?.id : '');
  populateTxGroups(newId);
  haptic(12);
  showToast(`Grupo "${trimmed}" creado`);
});

document.getElementById('txReceiptBtn')?.addEventListener('click', () => {
  document.getElementById('txReceiptInput')?.click();
});

document.getElementById('txReceiptInput')?.addEventListener('change', (e) => {
  const file = e.target.files?.[0] || null;
  pendingReceiptFile = file;
  const nameEl = document.getElementById('txReceiptName');
  if (nameEl) {
    nameEl.textContent = file
      ? (file.name.length > 22 ? `${file.name.slice(0, 19)}…` : file.name)
      : '';
  }
});

document.getElementById('txForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const amount = Number(document.getElementById('txAmount').value);
  if (!amount || amount <= 0) {
    showToast('Ingresa un monto mayor a 0');
    return;
  }
  const acc = state.accounts.find((a) => a.id === document.getElementById('txAccount').value);
  if (currentTxType === 'expense' && acc?.frozen) {
    showToast('Tarjeta congelada · actívala primero');
    return;
  }
  if (
    acc &&
    acc.kind === 'debit' &&
    ['expense', 'payment', 'transfer'].includes(currentTxType) &&
    amount > acc.balance + 0.005
  ) {
    showToast(`Saldo insuficiente en ${accountDisplayName(acc)}`);
    haptic(30);
    return;
  }
  if (currentTxType === 'transfer') {
    const targetId = document.getElementById('txTargetAccount').value;
    if (!targetId || targetId === (acc ? acc.id : '')) {
      showToast('Elige otra cuenta destino');
      return;
    }
  }
  const isP2P =
    (txChannel === 'yape' || txChannel === 'plin') &&
    (currentTxType === 'expense' || currentTxType === 'income');
  const selectedGroupId = document.getElementById('txGroup')?.value || null;
  const tx = {
    type: currentTxType,
    amount,
    date: document.getElementById('txDate').value || todayISO(),
    desc: document.getElementById('txDesc').value.trim() || defaultTxDesc(),
    accountId: document.getElementById('txAccount').value,
    targetAccountId:
      currentTxType === 'payment' || currentTxType === 'transfer'
        ? document.getElementById('txTargetAccount').value
        : null,
    category:
      currentTxType === 'payment'
        ? 'Pago de tarjeta'
        : document.getElementById('txCategory').value,
    channel: currentTxType === 'payment' ? null : txChannel,
    counterparty: isP2P ? document.getElementById('txCounterparty').value.trim() : '',
    groupId: selectedGroupId || undefined
  };
  haptic(12);
  const editId = document.getElementById('txEditId')?.value || '';
  const fileToSave = pendingReceiptFile;
  let savedTxId = null;
  let toastMsg = 'Guardado';

  if (editId) {
    updateTransaction(state, editId, tx, activeUser());
    document.getElementById('txEditId').value = '';
    savedTxId = editId;
    toastMsg = 'Actualizado';
  } else {
    const installments =
      currentTxType === 'expense'
        ? Number(document.getElementById('txInstallments')?.value) || 1
        : 1;
    if (installments > 1 && typeof createInstallmentTransactions === 'function') {
      const createdList = createInstallmentTransactions(state, tx, installments, activeUser());
      savedTxId = Array.isArray(createdList) && createdList[0]?.id ? createdList[0].id : state.transactions[0]?.id || null;
      toastMsg = `Guardado en ${installments} cuotas`;
    } else {
      const created = applyTransaction(state, tx, activeUser());
      savedTxId = created?.id || state.transactions[0]?.id || null;
      toastMsg = 'Guardado';
    }
  }

  resetPendingReceipt();
  document.getElementById('txModal').hidden = true;
  render();

  if (fileToSave && savedTxId) {
    try {
      await saveReceipt(savedTxId, fileToSave);
      const savedTx = state.transactions.find((t) => t.id === savedTxId);
      if (savedTx) {
        savedTx.hasReceipt = true;
        saveState(state, activeUser());
        render();
      }
      showToast(`${toastMsg} · comprobante listo`);
    } catch (err) {
      showToast(err?.message || 'No se pudo guardar comprobante');
    }
  } else {
    showToast(toastMsg);
  }
});

function openTxDetail(txId) {
  const tx = state.transactions.find((t) => t.id === txId);
  if (!tx) return;
  const modal = document.getElementById('txDetailModal');
  const titleEl = document.getElementById('txDetailTitle');
  const contentEl = document.getElementById('txDetailContent');
  if (!modal || !contentEl) return;

  const acc = state.accounts.find((a) => a.id === tx.accountId);
  const target = tx.targetAccountId ? state.accounts.find((a) => a.id === tx.targetAccountId) : null;
  const typeLabel =
    tx.type === 'income'
      ? 'Ingreso'
      : tx.type === 'payment'
      ? 'Pago tarjeta'
      : tx.type === 'transfer'
      ? 'Entre cuentas'
      : 'Gasto';
  const sign = tx.type === 'income' ? '+' : tx.type === 'transfer' ? '' : '-';
  const colorClass =
    tx.type === 'income' ? 'text-accent' : tx.type === 'expense' ? 'text-danger' : 'text-primary';

  revokeActiveReceiptUrl();
  activeDetailTxId = tx.id;

  const groupObj = tx.groupId ? (state.groups || []).find((g) => g.id === tx.groupId) : null;
  const detailBadges = [];
  if (tx.installmentTotal > 1) {
    detailBadges.push(`<span class="badge badge-primary">Cuota ${tx.installmentIndex || 1}/${tx.installmentTotal}</span>`);
  }
  if (groupObj) {
    detailBadges.push(`<span class="badge badge-accent">${esc(groupObj.name)}</span>`);
  }

  titleEl.textContent = tx.desc || typeLabel;
  contentEl.innerHTML = `
    <div style="text-align:center;padding:8px 0 4px">
      <div class="balance-hero tabular ${colorClass}" style="font-size:2rem;font-weight:800;letter-spacing:-0.04em">${maskAmount(`${sign}${fmt(tx.amount)}`, state.hideBalance, state)}</div>
      <div class="kpi-sub">${esc(tx.date)} · ${esc(typeLabel)}</div>
      ${detailBadges.length ? `<div style="display:flex;justify-content:center;gap:6px;flex-wrap:wrap;margin-top:8px">${detailBadges.join('')}</div>` : ''}
    </div>
    <div class="wallet-card" style="padding:12px 14px;display:flex;flex-direction:column;gap:6px;font-size:0.84rem">
      <div class="list-head"><span class="kpi-sub">Cuenta</span><strong>${esc(acc ? accountDisplayName(acc) : '—')}</strong></div>
      ${target ? `<div class="list-head"><span class="kpi-sub">Destino</span><strong>${esc(accountDisplayName(target))}</strong></div>` : ''}
      <div class="list-head"><span class="kpi-sub">Categoría</span><strong>${esc(tx.category || '—')}</strong></div>
      ${groupObj ? `<div class="list-head"><span class="kpi-sub">Grupo</span><strong>${esc(groupObj.name)}</strong></div>` : ''}
      ${tx.channel ? `<div class="list-head"><span class="kpi-sub">Canal</span><strong>${esc(CHANNELS[tx.channel]?.label || tx.channel)}</strong></div>` : ''}
      ${tx.counterparty ? `<div class="list-head"><span class="kpi-sub">Contacto</span><strong>${esc(tx.counterparty)}</strong></div>` : ''}
    </div>
    ${tx.hasReceipt ? `<div id="txDetailReceiptBox" style="text-align:center"><span class="kpi-sub">Cargando comprobante...</span></div>` : ''}
    <div class="form-row">
      <button type="button" class="btn btn-ink btn-full" id="txDetailEdit">Editar</button>
      <button type="button" class="btn btn-ghost btn-full" id="txDetailDup">Duplicar</button>
    </div>
    <button type="button" class="btn btn-danger btn-full" id="txDetailDelete">Eliminar</button>
  `;
  modal.hidden = false;

  if (tx.hasReceipt) {
    getReceipt(tx.id)
      .then((rec) => {
        if (modal.hidden || activeDetailTxId !== tx.id) return;
        const box = document.getElementById('txDetailReceiptBox');
        if (!box) return;
        if (!rec || !rec.blob) {
          box.innerHTML = `<span class="kpi-sub">Comprobante no disponible en este dispositivo</span>`;
          return;
        }
        const url = URL.createObjectURL(rec.blob);
        activeReceiptObjectUrl = url;
        if (String(rec.mime || '').startsWith('image/')) {
          box.innerHTML = `<img src="${url}" alt="${esc(rec.name || 'Comprobante')}" class="receipt-preview-img" />`;
        } else {
          box.innerHTML = `<a href="${url}" download="${esc(rec.name || 'comprobante.pdf')}" target="_blank" rel="noopener" class="receipt-pdf-pill">${SVG.clip} <span>${esc(rec.name || 'Ver comprobante PDF')}</span></a>`;
        }
      })
      .catch(() => {
        if (modal.hidden || activeDetailTxId !== tx.id) return;
        const box = document.getElementById('txDetailReceiptBox');
        if (box) box.innerHTML = `<span class="kpi-sub">No se pudo cargar el comprobante</span>`;
      });
  }

  document.getElementById('txDetailEdit').onclick = () => {
    modal.hidden = true;
    activeDetailTxId = null;
    revokeActiveReceiptUrl();
    openTxModal(tx.type, {
      editId: tx.id,
      amount: tx.amount,
      date: tx.date,
      desc: tx.desc,
      category: tx.category,
      accountId: tx.accountId,
      targetAccountId: tx.targetAccountId,
      channel: tx.channel,
      counterparty: tx.counterparty,
      groupId: tx.groupId || ''
    });
  };
  document.getElementById('txDetailDup').onclick = () => {
    modal.hidden = true;
    activeDetailTxId = null;
    revokeActiveReceiptUrl();
    openTxModal(tx.type, {
      amount: tx.amount,
      date: todayISO(),
      desc: tx.desc,
      category: tx.category,
      accountId: tx.accountId,
      targetAccountId: tx.targetAccountId,
      channel: tx.channel,
      counterparty: tx.counterparty,
      groupId: tx.groupId || ''
    });
  };
  document.getElementById('txDetailDelete').onclick = () => {
    modal.hidden = true;
    activeDetailTxId = null;
    revokeActiveReceiptUrl();
    handleDeleteTx(tx.id);
  };
}

function openTxFiltersModal() {
  const modal = document.getElementById('txFiltersModal');
  const content = document.getElementById('txFiltersContent');
  if (!modal || !content) return;

  let draftType = txFilterType;
  let draftAccount = txAccountFilter;
  let draftChannel = txChannelFilter;

  const activeAccounts = state.accounts.filter((a) => a.strategy !== 'cancelled');
  const channelKeys = ['yape', 'plin', 'card', 'cash', 'transfer', 'deposit'];
  const typeOptions = [
    { key: 'all', label: 'Todos' },
    { key: 'expense', label: 'Gastos' },
    { key: 'income', label: 'Ingresos' },
    { key: 'payment', label: 'Tarjetas' },
    { key: 'transfer', label: 'Mover' }
  ];

  const paint = () => {
    content.innerHTML = `
      <div class="filter-sheet-group">
        <span class="filter-sheet-label">Tipo</span>
        <div class="filter-bar" style="margin-bottom:0">
          ${typeOptions
            .map(
              (o) =>
                `<button type="button" class="chip ${draftType === o.key ? 'active' : ''}" data-draft-type="${o.key}">${o.label}</button>`
            )
            .join('')}
        </div>
      </div>

      <div class="filter-sheet-group">
        <span class="filter-sheet-label">Cuenta</span>
        <div class="filter-bar" style="margin-bottom:0">
          <button type="button" class="chip ${draftAccount === 'all' ? 'active' : ''}" data-draft-acc="all">Todas</button>
          ${activeAccounts
            .map(
              (a) =>
                `<button type="button" class="chip ${draftAccount === a.id ? 'active' : ''}" data-draft-acc="${a.id}">${esc(bankMeta(a) ? bankMeta(a).name : accountDisplayName(a))}</button>`
            )
            .join('')}
        </div>
      </div>

      <div class="filter-sheet-group">
        <span class="filter-sheet-label">Canal</span>
        <div class="filter-bar" style="margin-bottom:0">
          <button type="button" class="chip ${draftChannel === 'all' ? 'active' : ''}" data-draft-ch="all">Todos</button>
          ${channelKeys
            .map(
              (c) =>
                `<button type="button" class="chip channel-chip ${draftChannel === c ? 'active' : ''}" style="--ch:${CHANNELS[c].color}" data-draft-ch="${c}">${CHANNELS[c].label}</button>`
            )
            .join('')}
        </div>
      </div>

      <div class="form-row" style="margin-top:6px">
        <button type="button" class="btn btn-ghost btn-full" id="txFiltersResetBtn">Limpiar</button>
        <button type="button" class="btn btn-ink btn-full" id="txFiltersApplyBtn">Aplicar</button>
      </div>
    `;

    content.querySelectorAll('[data-draft-type]').forEach((b) => {
      b.onclick = () => {
        draftType = b.dataset.draftType;
        haptic();
        paint();
      };
    });
    content.querySelectorAll('[data-draft-acc]').forEach((b) => {
      b.onclick = () => {
        draftAccount = b.dataset.draftAcc;
        haptic();
        paint();
      };
    });
    content.querySelectorAll('[data-draft-ch]').forEach((b) => {
      b.onclick = () => {
        draftChannel = b.dataset.draftCh;
        haptic();
        paint();
      };
    });
    document.getElementById('txFiltersResetBtn').onclick = () => {
      txFilterType = 'all';
      txAccountFilter = 'all';
      txChannelFilter = 'all';
      saveFilters();
      modal.hidden = true;
      haptic();
      render();
    };
    document.getElementById('txFiltersApplyBtn').onclick = () => {
      txFilterType = draftType;
      txAccountFilter = draftAccount;
      txChannelFilter = draftChannel;
      saveFilters();
      modal.hidden = true;
      haptic();
      render();
    };
  };

  paint();
  modal.hidden = false;
}

function openPaydaysModal() {
  const modal = document.getElementById('paydaysModal');
  const content = document.getElementById('paydaysModalContent');
  if (!modal || !content) return;

  let draft = Array.isArray(state.paydays)
    ? state.paydays.map((p) => ({ ...p }))
    : [];
  if (draft.length === 0) {
    draft.push({ id: `pay-${Date.now()}`, label: 'Sueldo', day: 15, amount: '' });
  }

  const syncDraftFromInputs = () => {
    const rows = content.querySelectorAll('[data-payday-idx]');
    rows.forEach((row) => {
      const idx = Number(row.dataset.paydayIdx);
      if (!draft[idx]) return;
      draft[idx].label = row.querySelector('[data-pd-label]')?.value || '';
      draft[idx].day = row.querySelector('[data-pd-day]')?.value || '';
      draft[idx].amount = row.querySelector('[data-pd-amount]')?.value || '';
    });
  };

  const paint = () => {
    content.innerHTML = `
      <p class="kpi-sub">Ingresa cuándo cobras para planificar tus pagos.</p>
      <form id="paydaysForm" class="form-stack">
        <div class="form-stack" id="paydaysRowsWrap">
          ${
            draft.length === 0
              ? `<p class="kpi-sub" style="text-align:center;padding:8px 0">Sin cobros configurados.</p>`
              : draft
                  .map(
                    (p, i) => `
                  <div class="payday-row" data-payday-idx="${i}">
                    <div class="payday-row-top">
                      <input type="text" data-pd-label value="${esc(p.label)}" placeholder="Ej. Quincena" maxlength="40" aria-label="Nombre del cobro" />
                      <button type="button" class="payday-del-btn" data-pd-del="${i}" aria-label="Quitar">${SVG.trash}</button>
                    </div>
                    <div class="payday-row-grid">
                      <label class="field">
                        <span>Día (1–31)</span>
                        <input type="number" min="1" max="31" required data-pd-day value="${esc(p.day)}" inputmode="numeric" placeholder="15" />
                      </label>
                      <label class="field">
                        <span>Monto (${curSym()})</span>
                        <input type="number" step="0.01" min="0" data-pd-amount value="${esc(p.amount)}" inputmode="decimal" placeholder="1200" />
                      </label>
                    </div>
                  </div>
                `
                  )
                  .join('')
          }
        </div>
        <button type="button" class="btn btn-ghost btn-full" id="addPaydayRowBtn">+ Agregar cobro</button>
        <button type="submit" class="btn btn-ink btn-full" style="min-height:48px">Guardar</button>
      </form>
    `;

    content.querySelectorAll('[data-pd-del]').forEach((btn) => {
      btn.onclick = () => {
        syncDraftFromInputs();
        draft.splice(Number(btn.dataset.pdDel), 1);
        haptic();
        paint();
      };
    });

    const addBtn = document.getElementById('addPaydayRowBtn');
    if (addBtn) {
      addBtn.onclick = () => {
        syncDraftFromInputs();
        if (draft.length >= 8) {
          showToast('Máximo 8 fechas de cobro');
          return;
        }
        draft.push({ id: `pay-${Date.now()}-${draft.length}`, label: '', day: 30, amount: '' });
        haptic();
        paint();
      };
    }

    const form = document.getElementById('paydaysForm');
    if (form) {
      form.onsubmit = (e) => {
        e.preventDefault();
        syncDraftFromInputs();
        savePaydays(state, draft, activeUser());
        modal.hidden = true;
        haptic(12);
        showToast('Cobros guardados');
        render();
      };
    }
  };

  paint();
  modal.hidden = false;
}

document.getElementById('cardKind').addEventListener('change', toggleCardFields);

document.getElementById('cardForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const id = document.getElementById('cardId').value;
  const isCredit = document.getElementById('cardKind').value === 'credit';
  const data = {
    id: id || `${isCredit ? 'cc' : 'debit'}-${Date.now()}`,
    name: document.getElementById('cardName').value.trim(),
    kind: document.getElementById('cardKind').value,
    balance: Number(document.getElementById('cardBalance').value),
    limit: isCredit ? Number(document.getElementById('cardLimit').value) : 0,
    dueDay: isCredit ? Number(document.getElementById('cardDueDay').value) : null,
    dueDate: null,
    usdDebt: isCredit ? Number(document.getElementById('cardUsdDebt').value) : 0,
    strategy: isCredit ? document.getElementById('cardStrategy').value : 'active',
    bank: isCredit ? undefined : document.getElementById('cardBank').value || undefined,
    wallet: isCredit ? undefined : document.getElementById('cardWallet').value || undefined,
    includeInAvailable: isCredit
      ? undefined
      : (document.getElementById('cardIncludeAvailable') ? !!document.getElementById('cardIncludeAvailable').checked : true),
    frozen: state.accounts.find((a) => a.id === id)?.frozen || false
  };

  const idx = state.accounts.findIndex((a) => a.id === data.id);
  if (idx >= 0) state.accounts[idx] = { ...state.accounts[idx], ...data };
  else state.accounts.push(data);

  saveState(state, activeUser());
  document.getElementById('cardModal').hidden = true;
  showToast('Guardado');
  render();
});

function openSubModal(subId = null) {
  const modal = document.getElementById('subModal');
  modal.hidden = false;
  const sub = subId ? (state.subscriptions || []).find((s) => s.id === subId) : null;

  document.getElementById('subModalTitle').textContent = sub ? 'Editar suscripción' : 'Nueva suscripción';
  document.getElementById('subId').value = sub ? sub.id : '';
  document.getElementById('subName').value = sub ? sub.name : '';
  document.getElementById('subAmount').value = sub ? sub.amount : '';
  document.getElementById('subCurrency').value = sub ? sub.currency : 'PEN';
  document.getElementById('subBillingDay').value = sub ? sub.billingDay : new Date().getDate();
  document.getElementById('subCycle').value = sub ? sub.cycle : 'monthly';

  const accSel = document.getElementById('subAccount');
  accSel.innerHTML = state.accounts
    .filter((a) => a.strategy !== 'cancelled')
    .map((a) => `<option value="${a.id}">${esc(accountDisplayName(a))}</option>`)
    .join('');
  accSel.value = sub?.accountId || state.accounts[0]?.id || 'debit-main';

  const catSel = document.getElementById('subCategory');
  const expCats = getCategoriesFor(state, 'expense');
  const subCats =
    sub?.category && !expCats.includes(sub.category)
      ? [sub.category, ...expCats]
      : expCats;
  catSel.innerHTML = subCats.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
  catSel.value = sub?.category || (expCats.includes('Servicios') ? 'Servicios' : expCats[0] || 'Otros');

  const activeIcon = sub?.iconKey || 'phone';
  const activeColor = sub?.color || SUB_ICONS[activeIcon]?.color || '#2563eb';
  document.getElementById('subIconKey').value = activeIcon;
  document.getElementById('subColor').value = activeColor;

  const presetsWrap = document.getElementById('subQuickPresets');
  presetsWrap.hidden = !!sub;
  presetsWrap.innerHTML = SUB_PRESETS.map(
    (p, i) => `<button type="button" class="chip" data-sub-preset="${i}">${esc(p.name)}</button>`
  ).join('');
  presetsWrap.querySelectorAll('[data-sub-preset]').forEach((btn) => {
    btn.onclick = () => {
      const p = SUB_PRESETS[Number(btn.dataset.subPreset)];
      document.getElementById('subName').value = p.name;
      document.getElementById('subAmount').value = p.amount;
      document.getElementById('subCurrency').value = p.currency;
      document.getElementById('subCategory').value = p.category;
      selectSubIcon(p.iconKey, p.color);
      haptic();
    };
  });

  const renderIconPicker = (selKey) => {
    const picker = document.getElementById('subIconPicker');
    picker.innerHTML = Object.entries(SUB_ICONS)
      .map(
        ([key, obj]) =>
          `<button type="button" class="sub-icon-opt ${key === selKey ? 'active' : ''}" data-sub-icon="${key}" style="background:${obj.color}" title="${obj.label}">${obj.svg}</button>`
      )
      .join('');
    picker.querySelectorAll('[data-sub-icon]').forEach((b) => {
      b.onclick = () => {
        const k = b.dataset.subIcon;
        selectSubIcon(k, SUB_ICONS[k].color);
      };
    });
  };
  const selectSubIcon = (k, col) => {
    document.getElementById('subIconKey').value = k;
    document.getElementById('subColor').value = col;
    renderIconPicker(k);
  };
  renderIconPicker(activeIcon);
}

function openSubDetailModal(subId) {
  const summary = getSubscriptionsForMonth(state, subMonth);
  const sub = summary.items.find((s) => s.id === subId);
  if (!sub) return;
  const modal = document.getElementById('subDetailModal');
  const titleEl = document.getElementById('subDetailTitle');
  const contentEl = document.getElementById('subDetailContent');
  const acc = state.accounts.find((a) => a.id === sub.accountId);
  const iconObj = SUB_ICONS[sub.iconKey] || SUB_ICONS.custom;

  const hide = !!state.hideBalance;
  const subAmtLabel = sub.currency === 'USD' ? `$ ${sub.amount.toFixed(2)}` : fmt(sub.amount);

  titleEl.textContent = sub.name;
  contentEl.innerHTML = `
    <div style="display:flex;flex-direction:column;align-items:center;gap:6px;padding:6px 0">
      <div class="sub-row-icon" style="width:52px;height:52px;border-radius:16px;background:${esc(sub.color || iconObj.color)}">${iconObj.svg}</div>
      <div class="balance-hero tabular ${hide ? 'balance-masked' : ''}" style="font-size:2rem;margin-top:4px">${maskAmount(subAmtLabel, hide, state)}</div>
      <div class="kpi-sub">${esc(formatRelativeDueDate(sub.dateISO, sub.isPaid))} · Día ${sub.billingDay}</div>
    </div>
    <div class="wallet-card" style="padding:12px 14px;display:flex;flex-direction:column;gap:6px;font-size:0.84rem">
      <div class="list-head"><span class="kpi-sub">Cuenta</span><strong>${esc(acc ? accountDisplayName(acc) : '—')}</strong></div>
      <div class="list-head"><span class="kpi-sub">Categoría</span><strong>${esc(sub.category)}</strong></div>
      <div class="list-head"><span class="kpi-sub">Estado (${esc(subMonth)})</span><strong class="${sub.isPaid ? 'text-accent' : ''}">${sub.isPaid ? 'Pagado' : 'Pendiente'}</strong></div>
    </div>
    <button type="button" class="btn ${sub.isPaid ? 'btn-ghost' : 'btn-ink'} btn-full" id="subTogglePaidBtn" style="min-height:46px">
      ${sub.isPaid ? 'Marcar pendiente' : `Marcar pagado${hide ? '' : ` (${fmt(sub.amountPEN)})`}`}
    </button>
    <button type="button" class="btn btn-ghost btn-full" id="subExportIcsBtn">
      ${SVG.calendar} <span>${sub.isPaid ? 'Recordar próximo (.ics · 48h)' : 'Recordar (.ics · 48h)'}</span>
    </button>
    <div class="form-row">
      <button type="button" class="btn btn-ghost btn-full" id="subEditActionBtn">Editar</button>
      <button type="button" class="btn btn-danger btn-full" id="subDeleteActionBtn">Eliminar</button>
    </div>
  `;
  modal.hidden = false;

  document.getElementById('subTogglePaidBtn').onclick = () => {
    const res = toggleSubscriptionPaid(state, sub.id, subMonth, activeUser());
    modal.hidden = true;
    haptic(12);
    showToast(res.paid ? `${sub.name} pagado` : 'Marcado pendiente');
    render();
  };
  document.getElementById('subExportIcsBtn').onclick = () => {
    const todayStr = todayISO();
    const [ty, tm, td] = todayStr.split('-').map(Number);
    const todayMid = new Date(ty, tm - 1, td);
    let targetISO = sub.dateISO;
    let targetDateObj = null;

    if (sub.isPaid) {
      // Schedule reminder for the NEXT unpaid billing cycle instead of the already-paid date
      const [sy, sm] = sub.dateISO.split('-').map(Number);
      let nextY = sub.cycle === 'yearly' ? sy + 1 : sy;
      let nextM = sub.cycle === 'yearly' ? sm : sm + 1;
      if (nextM > 12) {
        nextY += 1;
        nextM = 1;
      }
      const nextDaysInMonth = new Date(nextY, nextM, 0).getDate();
      const clampedDay = Math.min(nextDaysInMonth, Math.max(1, Number(sub.billingDay) || 1));
      targetDateObj = new Date(nextY, nextM - 1, clampedDay);
      // If viewing an older historical month, advance until >= today
      while (targetDateObj < todayMid) {
        if (sub.cycle === 'yearly') nextY += 1;
        else {
          nextM += 1;
          if (nextM > 12) {
            nextY += 1;
            nextM = 1;
          }
        }
        const dim = new Date(nextY, nextM, 0).getDate();
        targetDateObj = new Date(nextY, nextM - 1, Math.min(dim, Math.max(1, Number(sub.billingDay) || 1)));
      }
      targetISO = `${targetDateObj.getFullYear()}-${String(targetDateObj.getMonth() + 1).padStart(2, '0')}-${String(targetDateObj.getDate()).padStart(2, '0')}`;
    } else {
      const [sy, sm, sd] = sub.dateISO.split('-').map(Number);
      targetDateObj = new Date(sy, sm - 1, sd);
    }

    const diffDays = Math.round((targetDateObj - todayMid) / 86400000);
    const slug = String(sub.name || 'pago').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'pago';
    exportRadarICS(
      [
        {
          id: sub.id,
          kind: 'subscription',
          name: sub.name,
          amount: sub.amountPEN,
          dueDateISO: targetISO,
          hasDueDay: true,
          daysUntilDue: diffDays,
          advice: `Cargo en ${acc ? accountDisplayName(acc) : 'tu cuenta'}`,
          adviceMasked: 'Pago fijo programado'
        }
      ],
      `mi-wallet-${slug}.ics`
    );
  };
  document.getElementById('subEditActionBtn').onclick = () => {
    modal.hidden = true;
    openSubModal(sub.id);
  };
  document.getElementById('subDeleteActionBtn').onclick = () => {
    modal.hidden = true;
    deleteSubscription(state, sub.id, activeUser());
    haptic();
    showToast('Suscripción eliminada');
    render();
  };
}

document.getElementById('subForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const data = {
    id: document.getElementById('subId').value || null,
    name: document.getElementById('subName').value.trim(),
    amount: Number(document.getElementById('subAmount').value),
    currency: document.getElementById('subCurrency').value,
    billingDay: Number(document.getElementById('subBillingDay').value),
    cycle: document.getElementById('subCycle').value,
    accountId: document.getElementById('subAccount').value,
    category: document.getElementById('subCategory').value,
    iconKey: document.getElementById('subIconKey').value,
    color: document.getElementById('subColor').value
  };
  if (!data.name || !Number.isFinite(data.amount) || data.amount <= 0) return;
  upsertSubscription(state, data, activeUser());
  document.getElementById('subModal').hidden = true;
  haptic(12);
  showToast('Suscripción guardada');
  render();
});

if ('serviceWorker' in navigator) {
  let refreshing = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (refreshing) return;
    refreshing = true;
    window.location.reload();
  });
  navigator.serviceWorker.addEventListener('message', (event) => {
    if (event.data?.type === 'OPEN_RADAR' && session) {
      switchView('cards');
    }
  });
  navigator.serviceWorker
    .register('./sw.js', { updateViaCache: 'none' })
    .then((reg) => reg.update().catch(() => {}))
    .catch(() => {});
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    checkAndNotifyRadarAlerts({ silent: true });
  }
});

bootApp();
