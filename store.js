import { isOperating } from './peru.js?v=22';

const DEFAULT_SPACE = { id: 'personal', name: 'Personal', color: '#2F5D8C' };
const DONUT_PALETTE = [
  '#123A63',
  '#2F5D8C',
  '#0E7490',
  '#16A34A',
  '#D97706',
  '#4A7EB0',
  '#64748B',
  '#7C3AED',
  '#DC2626',
  '#0B1F3B'
];

function isAvailableOperating(acc) {
  return isOperating(acc) && acc.includeInAvailable !== false;
}

function normalizeDescKey(desc) {
  return String(desc || '')
    .trim()
    .toLowerCase()
    .replace(/\s*\(cuota\s+\d+\/\d+\)\s*$/i, '')
    .replace(/\s+/g, ' ');
}

function shouldRememberDesc(norm) {
  return Boolean(norm) && norm !== 'movimiento' && norm !== 'saldo inicial';
}

function ensureTamboFields(state) {
  if (!state || typeof state !== 'object') return state;
  if (!Array.isArray(state.spaces) || state.spaces.length === 0) {
    state.spaces = [{ ...DEFAULT_SPACE }];
  } else if (!state.spaces.some((s) => s && s.id === 'personal')) {
    state.spaces.unshift({ ...DEFAULT_SPACE });
  }
  if (
    !state.activeSpaceId ||
    (state.activeSpaceId !== 'all' && !state.spaces.some((s) => s && s.id === state.activeSpaceId))
  ) {
    state.activeSpaceId = 'personal';
  }
  if (!state.merchantMemory || typeof state.merchantMemory !== 'object' || Array.isArray(state.merchantMemory)) {
    state.merchantMemory = {};
  }
  if (!Array.isArray(state.groups)) {
    state.groups = [];
  }
  if (Array.isArray(state.accounts)) {
    state.accounts.forEach((acc) => {
      if (acc && acc.kind === 'debit' && acc.includeInAvailable === undefined) {
        acc.includeInAvailable = true;
      }
    });
  }
  return state;
}

const LEGACY_STORAGE_KEY = 'cfo_tesoreria_pro_v1';

function vaultKey(username = 'pcavero') {
  return `cfo_vault_${username}`;
}

export const USD_RATE_EST = 3.85;

export const DEFAULT_PCAVERO_PAYDAYS = [
  { id: 'pay-7', label: 'Sueldo 65%', day: 7, amount: 1170 },
  { id: 'pay-22', label: 'Sueldo 35%', day: 22, amount: 630 }
];

export const CATEGORIES = {
  expense: [
    'Comida',
    'Transporte',
    'Servicios',
    'Casa',
    'Salud',
    'Ocio',
    'Pequeños gastos',
    'Otros'
  ],
  income: [
    'Sueldo',
    'Trabajo extra',
    'Propinas',
    'Bono',
    'Otros ingresos'
  ],
  payment: ['Pago de tarjeta', 'Cierre de tarjeta'],
  transfer: ['Entre cuentas']
};

export function createDefaultRadarAlerts() {
  return {
    enabled: false,
    leadHours: 48,
    notifiedMap: {}
  };
}

export const VALID_ACCENTS = ['blue', 'emerald', 'indigo', 'slate', 'coral'];

const PROTECTED_CATEGORIES = {
  expense: 'Otros',
  income: 'Otros ingresos'
};

function normalizeCustomCategories(raw) {
  const baseExpense = [...CATEGORIES.expense];
  const baseIncome = [...CATEGORIES.income];
  const exp =
    Array.isArray(raw?.expense) && raw.expense.length > 0
      ? raw.expense.map((c) => String(c || '').trim()).filter(Boolean)
      : baseExpense;
  const inc =
    Array.isArray(raw?.income) && raw.income.length > 0
      ? raw.income.map((c) => String(c || '').trim()).filter(Boolean)
      : baseIncome;
  return {
    expense: exp.length > 0 ? exp : baseExpense,
    income: inc.length > 0 ? inc : baseIncome
  };
}

export function createInitialState() {
  return {
    version: 7,
    peruV7: true,
    theme: 'light',
    currency: 'PEN',
    accent: 'blue',
    enableWallets: true,
    dailyWorkRef: 100,
    onboardingDismissed: true,
    customCategories: {
      expense: [...CATEGORIES.expense],
      income: [...CATEGORIES.income]
    },
    hideBalance: false,
    updatedAt: new Date().toISOString(),
    usdRate: USD_RATE_EST,
    emergencyGoal: 1000,
    fixedCommitmentsRemaining: 300,
    categoryBudgets: {
      Comida: 350,
      Transporte: 150,
      'Pequeños gastos': 100
    },
    subscriptions: [],
    paydays: DEFAULT_PCAVERO_PAYDAYS.map((p) => ({ ...p })),
    radarAlerts: createDefaultRadarAlerts(),
    spaces: [{ ...DEFAULT_SPACE }],
    activeSpaceId: 'personal',
    merchantMemory: {},
    groups: [],
    accounts: [
      {
        id: 'debit-main',
        name: 'Scotiabank · Cuenta Sueldo',
        kind: 'debit',
        bank: 'scotiabank',
        wallet: 'plin',
        subtype: 'Cuenta Sueldo',
        balance: 1812.08,
        limit: 0,
        dueDay: null,
        dueDate: null,
        usdDebt: 0,
        strategy: 'active',
        includeInAvailable: true
      },
      {
        id: 'bank-interbank',
        name: 'Interbank · Débito',
        kind: 'debit',
        bank: 'interbank',
        wallet: 'plin',
        subtype: 'Débito',
        balance: 0,
        limit: 0,
        dueDay: null,
        dueDate: null,
        usdDebt: 0,
        strategy: 'active',
        includeInAvailable: true
      },
      {
        id: 'bank-bcp',
        name: 'BCP · Débito',
        kind: 'debit',
        bank: 'bcp',
        wallet: 'yape',
        subtype: 'Débito',
        balance: 0,
        limit: 0,
        dueDay: null,
        dueDate: null,
        usdDebt: 0,
        strategy: 'active',
        includeInAvailable: true
      },
      {
        id: 'debit-emergency',
        name: 'Ahorro emergencia',
        kind: 'debit',
        balance: 0,
        limit: 0,
        dueDay: null,
        dueDate: null,
        usdDebt: 0,
        strategy: 'active',
        includeInAvailable: true
      },
      {
        id: 'debit-tips',
        name: 'Propinas',
        kind: 'debit',
        balance: 0,
        limit: 0,
        dueDay: null,
        dueDate: null,
        usdDebt: 0,
        strategy: 'active',
        includeInAvailable: true
      },
      {
        id: 'cc-ripley',
        name: 'Tarjeta Ripley',
        kind: 'credit',
        balance: 553.45,
        limit: 500,
        dueDay: 20,
        dueDate: '2026-12-20',
        usdDebt: 0,
        strategy: 'liquidate'
      },
      {
        id: 'cc-amex',
        name: 'Tarjeta AMEX',
        kind: 'credit',
        balance: 625.5,
        limit: 700,
        dueDay: 21,
        dueDate: '2026-12-21',
        usdDebt: 10.37,
        strategy: 'liquidate'
      },
      {
        id: 'cc-cmr',
        name: 'Tarjeta CMR',
        kind: 'credit',
        balance: 963.68,
        limit: 900,
        dueDay: 10,
        dueDate: '2027-01-10',
        usdDebt: 0,
        strategy: 'liquidate'
      },
      {
        id: 'cc-io',
        name: 'Tarjeta iO',
        kind: 'credit',
        balance: 584.78,
        limit: 900,
        dueDay: 12,
        dueDate: '2027-01-12',
        usdDebt: 0,
        strategy: 'active'
      }
    ],
    transactions: [
      {
        id: 'tx-init-1',
        type: 'income',
        amount: 1812.08,
        date: '2026-12-18',
        desc: 'Saldo inicial',
        accountId: 'debit-main',
        targetAccountId: null,
        category: 'Bono',
        channel: 'deposit',
        counterparty: ''
      }
    ],
    syncConfig: {
      token: '',
      gistId: '',
      lastSync: null
    }
  };
}

export function createBlankUserState(displayName = 'Usuario', initialBalance = 0, currency = 'PEN') {
  const bal = Number(initialBalance) || 0;
  return {
    version: 7,
    peruV7: true,
    theme: 'light',
    currency: currency === 'USD' ? 'USD' : 'PEN',
    accent: 'blue',
    enableWallets: true,
    dailyWorkRef: 0,
    onboardingDismissed: false,
    customCategories: {
      expense: [...CATEGORIES.expense],
      income: [...CATEGORIES.income]
    },
    hideBalance: false,
    updatedAt: new Date().toISOString(),
    usdRate: USD_RATE_EST,
    emergencyGoal: 1000,
    fixedCommitmentsRemaining: 0,
    categoryBudgets: {},
    subscriptions: [],
    paydays: [],
    radarAlerts: createDefaultRadarAlerts(),
    spaces: [{ ...DEFAULT_SPACE }],
    activeSpaceId: 'personal',
    merchantMemory: {},
    groups: [],
    accounts: [
      {
        id: 'debit-main',
        name: `Cuenta principal`,
        kind: 'debit',
        balance: bal,
        limit: 0,
        dueDay: null,
        dueDate: null,
        usdDebt: 0,
        strategy: 'active',
        frozen: false,
        includeInAvailable: true
      },
      {
        id: 'debit-emergency',
        name: 'Ahorro emergencia',
        kind: 'debit',
        balance: 0,
        limit: 0,
        dueDay: null,
        dueDate: null,
        usdDebt: 0,
        strategy: 'active',
        frozen: false,
        includeInAvailable: true
      }
    ],
    transactions: bal > 0
      ? [
          {
            id: `tx-init-${Date.now()}`,
            type: 'income',
            amount: bal,
            date: new Date().toISOString().slice(0, 10),
            desc: 'Saldo inicial',
            accountId: 'debit-main',
            targetAccountId: null,
            category: 'Otros ingresos'
          }
        ]
      : [],
    syncConfig: {
      token: '',
      gistId: '',
      lastSync: null
    }
  };
}

export function loadState(username = 'pcavero', userMeta = null) {
  const key = vaultKey(username);
  try {
    let raw = localStorage.getItem(key);
    // Seamless migration for @pcavero from v1-v5 legacy storage
    if (!raw && username === 'pcavero') {
      raw = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (raw) localStorage.setItem(key, raw);
    }
    if (!raw) {
      const fresh =
        username === 'pcavero'
          ? createInitialState()
          : createBlankUserState(
              userMeta?.displayName || username,
              userMeta?.initialBalance || 0,
              userMeta?.currency || 'PEN'
            );
      localStorage.setItem(key, JSON.stringify(fresh));
      return fresh;
    }
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.accounts)) {
      return username === 'pcavero'
        ? createInitialState()
        : createBlankUserState(
            userMeta?.displayName || username,
            userMeta?.initialBalance || 0,
            userMeta?.currency || 'PEN'
          );
    }
    if (parsed.emergencyGoal === undefined) parsed.emergencyGoal = 1000;
    if (parsed.fixedCommitmentsRemaining === undefined) {
      parsed.fixedCommitmentsRemaining = username === 'pcavero' ? 300 : 0;
    }
    if (!parsed.theme) parsed.theme = 'light';
    if (!parsed.miWalletV10) {
      parsed.miWalletV10 = true;
      parsed.theme = 'light';
    }
    if (parsed.currency !== 'USD' && parsed.currency !== 'PEN') {
      parsed.currency = userMeta?.currency === 'USD' ? 'USD' : 'PEN';
    }
    if (!VALID_ACCENTS.includes(parsed.accent)) {
      parsed.accent = 'blue';
    }
    if (typeof parsed.enableWallets !== 'boolean') {
      parsed.enableWallets = true;
    }
    if (
      parsed.dailyWorkRef === undefined ||
      parsed.dailyWorkRef === null ||
      parsed.dailyWorkRef === '' ||
      !Number.isFinite(Number(parsed.dailyWorkRef)) ||
      Number(parsed.dailyWorkRef) < 0
    ) {
      parsed.dailyWorkRef = username === 'pcavero' ? 100 : 0;
    } else {
      parsed.dailyWorkRef = Number(parsed.dailyWorkRef);
    }
    if (typeof parsed.onboardingDismissed !== 'boolean') {
      parsed.onboardingDismissed = username === 'pcavero';
    }
    parsed.customCategories = normalizeCustomCategories(parsed.customCategories);
    if (parsed.hideBalance === undefined) parsed.hideBalance = false;
    if (!parsed.categoryBudgets) parsed.categoryBudgets = {};
    if (!Array.isArray(parsed.subscriptions)) parsed.subscriptions = [];
    if (!Array.isArray(parsed.paydays)) {
      parsed.paydays = username === 'pcavero' ? DEFAULT_PCAVERO_PAYDAYS.map((p) => ({ ...p })) : [];
    }
    if (!parsed.radarAlerts || typeof parsed.radarAlerts !== 'object') {
      parsed.radarAlerts = createDefaultRadarAlerts();
    } else {
      if (typeof parsed.radarAlerts.enabled !== 'boolean') parsed.radarAlerts.enabled = false;
      if (!Number.isFinite(Number(parsed.radarAlerts.leadHours))) parsed.radarAlerts.leadHours = 48;
      if (!parsed.radarAlerts.notifiedMap || typeof parsed.radarAlerts.notifiedMap !== 'object') {
        parsed.radarAlerts.notifiedMap = {};
      }
    }
    migratePeruAccounts(parsed, username);
    ensureTamboFields(parsed);
    return parsed;
  } catch {
    return username === 'pcavero'
      ? createInitialState()
      : createBlankUserState(
          userMeta?.displayName || username,
          userMeta?.initialBalance || 0,
          userMeta?.currency || 'PEN'
        );
  }
}

// Migración v7 (solo @pcavero): convierte la cuenta débito existente en Scotiabank
// y agrega Interbank y BCP. El saldo existente se conserva en Scotiabank; el usuario
// puede repartirlo con "Mover" para dejar trazabilidad.
export function migratePeruAccounts(state, username) {
  if (state.peruV7) return state;
  state.peruV7 = true;
  state.version = 7;
  if (username !== 'pcavero') return state;

  const main = state.accounts.find((a) => a.id === 'debit-main');
  if (main) {
    main.name = 'Scotiabank · Cuenta Sueldo';
    main.bank = 'scotiabank';
    main.wallet = 'plin';
    main.subtype = 'Cuenta Sueldo';
  }
  const base = { kind: 'debit', balance: 0, limit: 0, dueDay: null, dueDate: null, usdDebt: 0, strategy: 'active', includeInAvailable: true };
  const extra = [];
  if (!state.accounts.some((a) => a.id === 'bank-interbank')) {
    extra.push({ ...base, id: 'bank-interbank', name: 'Interbank · Débito', bank: 'interbank', wallet: 'plin', subtype: 'Débito' });
  }
  if (!state.accounts.some((a) => a.id === 'bank-bcp')) {
    extra.push({ ...base, id: 'bank-bcp', name: 'BCP · Débito', bank: 'bcp', wallet: 'yape', subtype: 'Débito' });
  }
  const mainIdx = state.accounts.findIndex((a) => a.id === 'debit-main');
  state.accounts.splice(mainIdx >= 0 ? mainIdx + 1 : 0, 0, ...extra);
  return state;
}

export function saveState(state, username = 'pcavero') {
  state.updatedAt = new Date().toISOString();
  localStorage.setItem(vaultKey(username), JSON.stringify(state));
  if (username === 'pcavero') {
    localStorage.setItem(LEGACY_STORAGE_KEY, JSON.stringify(state));
  }
}

export function currencySymbol(state) {
  return state?.currency === 'USD' ? '$' : 'S/';
}

export function formatMoney(num, state) {
  const val = Number(num) || 0;
  return `${currencySymbol(state)} ${val.toLocaleString('es-PE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

export function formatPEN(num) {
  const val = Number(num) || 0;
  return `S/ ${val.toLocaleString('es-PE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

export function maskAmount(formattedStr, hideBalance, state) {
  return hideBalance ? `${currencySymbol(state)} ••••` : formattedStr;
}

export function getCategoriesFor(state, type) {
  if (type === 'expense' || type === 'income') {
    const custom = state?.customCategories?.[type];
    if (Array.isArray(custom) && custom.length > 0) {
      return custom;
    }
    return CATEGORIES[type];
  }
  return CATEGORIES[type] || [];
}

export function updatePreferences(state, patch = {}, username = 'pcavero') {
  if (!state || typeof state !== 'object') return state;
  if (patch && typeof patch === 'object') {
    if (patch.currency === 'PEN' || patch.currency === 'USD') {
      state.currency = patch.currency;
    }
    if (patch.usdRate !== undefined) {
      const rate = Number(patch.usdRate);
      if (Number.isFinite(rate) && rate > 0) {
        state.usdRate = Math.round(rate * 10000) / 10000;
      }
    }
    if (typeof patch.accent === 'string' && VALID_ACCENTS.includes(patch.accent)) {
      state.accent = patch.accent;
    }
    if (typeof patch.enableWallets === 'boolean') {
      state.enableWallets = patch.enableWallets;
    }
    if (patch.emergencyGoal !== undefined) {
      const goal = Number(patch.emergencyGoal);
      if (Number.isFinite(goal) && goal >= 0) {
        state.emergencyGoal = Math.round(goal * 100) / 100;
      }
    }
    if (patch.dailyWorkRef !== undefined) {
      const ref = Number(patch.dailyWorkRef);
      if (Number.isFinite(ref) && ref >= 0) {
        state.dailyWorkRef = Math.round(ref * 100) / 100;
      }
    }
    if (typeof patch.onboardingDismissed === 'boolean') {
      state.onboardingDismissed = patch.onboardingDismissed;
    }
  }
  saveState(state, username);
  return state;
}

export function addCustomCategory(state, type, name, username = 'pcavero') {
  if (type !== 'expense' && type !== 'income') {
    return { ok: false, reason: 'Tipo de categoría inválido.' };
  }
  const trimmed = String(name || '').trim();
  if (!trimmed) {
    return { ok: false, reason: 'Escribe un nombre de categoría.' };
  }
  state.customCategories = normalizeCustomCategories(state.customCategories);
  const list = state.customCategories[type];
  const lower = trimmed.toLowerCase();
  if (list.some((c) => c.toLowerCase() === lower)) {
    return { ok: false, reason: 'Esa categoría ya existe.' };
  }
  const protectedName = PROTECTED_CATEGORIES[type];
  const insertIdx = list.findIndex((c) => c.toLowerCase() === protectedName.toLowerCase());
  if (insertIdx >= 0) {
    list.splice(insertIdx, 0, trimmed);
  } else {
    list.push(trimmed);
  }
  saveState(state, username);
  return { ok: true, categories: [...list] };
}

export function removeCustomCategory(state, type, name, username = 'pcavero') {
  if (type !== 'expense' && type !== 'income') {
    return { ok: false, reason: 'Tipo de categoría inválido.' };
  }
  const trimmed = String(name || '').trim();
  state.customCategories = normalizeCustomCategories(state.customCategories);
  const list = state.customCategories[type];
  const protectedName = PROTECTED_CATEGORIES[type];
  if (trimmed.toLowerCase() === protectedName.toLowerCase()) {
    return { ok: false, reason: `No puedes eliminar "${protectedName}".` };
  }
  const idx = list.findIndex((c) => c.toLowerCase() === trimmed.toLowerCase());
  if (idx === -1) {
    return { ok: false, reason: 'Categoría no encontrada.' };
  }
  if (list.length <= 1) {
    return { ok: false, reason: 'Debe quedar al menos una categoría.' };
  }
  list.splice(idx, 1);
  saveState(state, username);
  return { ok: true, categories: [...list] };
}

export function getSpaceTransactions(state) {
  const list = Array.isArray(state?.transactions) ? state.transactions : [];
  const activeId = state?.activeSpaceId || 'personal';
  if (activeId === 'all') return list;
  return list.filter((tx) => (tx.spaceId || 'personal') === activeId);
}

export function getMonthlySnapshot(state, yearMonth) {
  const [yStr, mStr] = yearMonth.split('-');
  const y = Number(yStr);
  const m = Number(mStr); // 1-12
  const scopedTx = getSpaceTransactions(state);
  const monthTx = scopedTx.filter((t) => String(t.date).startsWith(yearMonth));

  const income = monthTx
    .filter((t) => t.type === 'income')
    .reduce((s, t) => s + t.amount, 0);
  const expenses = monthTx
    .filter((t) => t.type === 'expense')
    .reduce((s, t) => s + t.amount, 0);
  const balance = income - expenses;
  const savingsRate = income > 0 ? Math.round((balance / income) * 100) : 0;

  const now = new Date();
  const isCurrentMonth = now.getFullYear() === y && now.getMonth() + 1 === m;
  const daysInMonth = new Date(y, m, 0).getDate();
  const daysActive = isCurrentMonth ? Math.max(1, now.getDate()) : daysInMonth;

  const dailyAvg = expenses / daysActive;
  const weeklyAvg = dailyAvg * 7;

  // Previous month comparison
  const prevDate = new Date(y, m - 2, 1);
  const prevYM = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;
  const prevExpenses = scopedTx
    .filter((t) => String(t.date).startsWith(prevYM) && t.type === 'expense')
    .reduce((s, t) => s + t.amount, 0);

  const vsPrevPct =
    prevExpenses > 0 ? Math.round(((expenses - prevExpenses) / prevExpenses) * 100) : null;

  const rawMonthLabel = new Date(y, m - 1, 1).toLocaleDateString('es-PE', {
    month: 'long',
    year: 'numeric'
  });
  const monthLabel = rawMonthLabel.charAt(0).toUpperCase() + rawMonthLabel.slice(1);

  return {
    monthLabel,
    income,
    expenses,
    balance,
    savingsRate,
    daysActive,
    dailyAvg,
    weeklyAvg,
    vsPrevPct
  };
}

function formatISODate(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function clampedDate(year, monthIndex, dayOfMonth) {
  const lastDay = new Date(year, monthIndex + 1, 0).getDate();
  return new Date(year, monthIndex, Math.min(lastDay, Math.max(1, Math.round(dayOfMonth))));
}

function nextOccurrenceOfDay(dayOfMonth, fromDate, strictlyFuture = false) {
  const dNum = Number(dayOfMonth);
  if (!Number.isFinite(dNum) || dNum < 1) return null;
  const today = new Date(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate());
  let candidate = clampedDate(today.getFullYear(), today.getMonth(), dNum);
  if (strictlyFuture ? candidate <= today : candidate < today) {
    candidate = clampedDate(today.getFullYear(), today.getMonth() + 1, dNum);
  }
  const days = Math.round((candidate - today) / 86400000);
  return { date: candidate, days };
}

function daysUntilDueDay(dueDay, fromDate) {
  const occ = nextOccurrenceOfDay(dueDay, fromDate, false);
  return occ ? occ.days : 999;
}

export function savePaydays(state, paydays, username = 'pcavero') {
  const list = Array.isArray(paydays) ? paydays : [];
  const cleaned = list
    .map((p, idx) => {
      const dNum = Number(p.day);
      if (!Number.isFinite(dNum) || dNum < 1) return null;
      const day = Math.min(31, Math.max(1, Math.round(dNum)));
      const amount = Math.max(0, Math.round((Number(p.amount) || 0) * 100) / 100);
      const label = String(p.label || '').trim() || `Cobro día ${day}`;
      return {
        id: p.id ? String(p.id) : `pay-${Date.now()}-${idx}`,
        label: label.slice(0, 40),
        day,
        amount
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.day - b.day);

  state.paydays = cleaned;
  saveState(state, username);
  return cleaned;
}

export function getPaymentRadar(state, referenceDate = new Date()) {
  const today = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  const y = today.getFullYear();
  const m = today.getMonth() + 1;
  const currentMonthKey = `${y}-${String(m).padStart(2, '0')}`;
  const rate = state.usdRate || USD_RATE_EST;

  const cashAvailable = +state.accounts
    .filter(isAvailableOperating)
    .reduce((s, a) => s + (Number(a.balance) || 0), 0)
    .toFixed(2);

  const rawPaydays = Array.isArray(state.paydays) ? state.paydays : [];
  const upcomingPaydays = rawPaydays
    .filter((p) => Number.isFinite(Number(p.day)) && Number(p.day) >= 1 && Number(p.day) <= 31)
    .map((p) => {
      const occ = nextOccurrenceOfDay(p.day, today, false);
      return {
        ...p,
        day: Math.min(31, Math.max(1, Math.round(Number(p.day)))),
        amount: Math.max(0, Number(p.amount) || 0),
        daysUntil: occ ? occ.days : 999
      };
    })
    .sort((a, b) => a.daysUntil - b.daysUntil);

  const nextPayday = upcomingPaydays.length > 0 ? upcomingPaydays[0] : null;

  // 1. Active credit cards with balance > 0.01
  const cardObligations = state.accounts
    .filter((a) => a.kind === 'credit' && a.strategy !== 'cancelled')
    .map((c) => {
      const totalPEN = +((Number(c.balance) || 0) + (Number(c.usdDebt) || 0) * rate).toFixed(2);
      if (totalPEN <= 0.01) return null;
      const occ = c.dueDay ? nextOccurrenceOfDay(c.dueDay, today, false) : null;
      const dueDateObj = occ ? occ.date : new Date(y, m - 1, today.getDate() + 30);
      return {
        id: c.id,
        kind: 'credit',
        name: String(c.name || 'Tarjeta').replace(/^Tarjeta\s+/i, ''),
        fullName: c.name,
        amount: totalPEN,
        usdDebt: Number(c.usdDebt) || 0,
        dueDay: c.dueDay || null,
        dueDateISO: formatISODate(dueDateObj),
        hasDueDay: Boolean(c.dueDay),
        daysUntilDue: occ ? occ.days : 30,
        strategy: c.strategy || 'active',
        frozen: !!c.frozen,
        accountId: c.id
      };
    })
    .filter(Boolean);

  // 2. Unpaid subscriptions for current month (including overdue ones this month)
  const subSummary = getSubscriptionsForMonth(state, currentMonthKey);
  const subObligations = subSummary.items
    .filter((s) => !s.isPaid)
    .map((s) => {
      const dueDateObj = new Date(y, m - 1, s.day);
      const daysUntilDue = Math.round((dueDateObj - today) / 86400000);
      return {
        id: s.id,
        kind: 'subscription',
        name: s.name,
        fullName: s.name,
        amount: s.amountPEN,
        origAmount: s.amount,
        currency: s.currency,
        dueDay: s.day,
        dueDateISO: formatISODate(dueDateObj),
        hasDueDay: true,
        daysUntilDue,
        monthKey: currentMonthKey,
        accountId: s.accountId,
        color: s.color,
        iconKey: s.iconKey
      };
    });

  const sorted = [...cardObligations, ...subObligations].sort((a, b) => {
    if (a.daysUntilDue !== b.daysUntilDue) return a.daysUntilDue - b.daysUntilDue;
    const prioA = a.kind === 'credit' && a.strategy === 'liquidate' ? 0 : 1;
    const prioB = b.kind === 'credit' && b.strategy === 'liquidate' ? 0 : 1;
    if (prioA !== prioB) return prioA - prioB;
    return b.amount - a.amount;
  });

  // 3. Simulate cash + per-payday bucket cascade obligation by obligation
  let runningCash = cashAvailable;
  const paydayPool = upcomingPaydays.map((p) => ({ ...p, remaining: p.amount }));

  const items = sorted.map((item) => {
    const level =
      item.daysUntilDue <= 3 ? 'danger' : item.daysUntilDue <= 10 ? 'warn' : 'ok';

    let dueTag = `Día ${item.dueDay || '—'}`;
    if (item.daysUntilDue < 0) dueTag = `Vencido ${Math.abs(item.daysUntilDue)}d`;
    else if (item.daysUntilDue === 0) dueTag = 'Hoy';
    else if (item.daysUntilDue === 1) dueTag = 'Mañana';
    else if (item.daysUntilDue <= 10) dueTag = `En ${item.daysUntilDue}d`;

    const canPayNow = runningCash >= item.amount - 0.005;
    const eligiblePaydays = paydayPool.filter(
      (p) => p.daysUntil >= 0 && p.daysUntil <= item.daysUntilDue
    );
    const fundedPaydays = eligiblePaydays.filter((p) => p.remaining > 0.005);
    const remainingWindowPayday = +fundedPaydays
      .reduce((s, p) => s + p.remaining, 0)
      .toFixed(2);

    let actionCode = 'reserve';
    let advice = '';
    let adviceMasked = '';

    if (canPayNow) {
      runningCash = +Math.max(0, runningCash - item.amount).toFixed(2);
      if (item.daysUntilDue <= 3) {
        actionCode = 'pay_now';
        advice = `Paga hoy · quedan ${formatPEN(runningCash)}`;
        adviceMasked = 'Paga hoy · tienes saldo';
      } else if (item.kind === 'credit' && item.strategy === 'liquidate') {
        actionCode = 'pay_now';
        advice = 'Cierra hoy y ahorra intereses';
        adviceMasked = advice;
      } else {
        actionCode = 'reserve';
        advice = `Reserva ${formatPEN(item.amount)}`;
        adviceMasked = 'Reserva este monto';
      }
    } else if (fundedPaydays.length > 0) {
      const availableWithPayday = +(runningCash + remainingWindowPayday).toFixed(2);
      if (availableWithPayday >= item.amount - 0.005) {
        let stillNeeded = +(item.amount - Math.min(runningCash, item.amount)).toFixed(2);
        runningCash = +Math.max(0, runningCash - Math.min(runningCash, item.amount)).toFixed(2);
        let coveringPayday = fundedPaydays[0];
        for (const p of fundedPaydays) {
          if (stillNeeded <= 0.005) break;
          const take = Math.min(p.remaining, stillNeeded);
          p.remaining = +Math.max(0, p.remaining - take).toFixed(2);
          stillNeeded = +Math.max(0, stillNeeded - take).toFixed(2);
          coveringPayday = p;
        }
        actionCode = 'wait_payday';
        advice =
          coveringPayday.daysUntil === 0
            ? 'Cubre con cobro de hoy'
            : `Cubre con cobro día ${coveringPayday.day}`;
        adviceMasked = advice;
      } else {
        const gap = +(item.amount - availableWithPayday).toFixed(2);
        const lastPayday = fundedPaydays[fundedPaydays.length - 1];
        for (const p of fundedPaydays) {
          p.remaining = 0;
        }
        runningCash = 0;
        actionCode = 'shortfall';
        advice = `Con cobro día ${lastPayday.day} faltan ${formatPEN(gap)}`;
        adviceMasked = `Con cobro día ${lastPayday.day} falta saldo`;
      }
    } else if (eligiblePaydays.some((p) => p.amount === 0)) {
      const zeroPayday = eligiblePaydays.find((p) => p.amount === 0);
      const gap = +(item.amount - runningCash).toFixed(2);
      runningCash = 0;
      actionCode = 'shortfall';
      advice = `Faltan ${formatPEN(gap)} · pon monto al día ${zeroPayday.day}`;
      adviceMasked = `Falta saldo · pon monto al día ${zeroPayday.day}`;
    } else {
      const gap = +(item.amount - runningCash).toFixed(2);
      runningCash = 0;
      actionCode = 'shortfall';
      advice = `Faltan ${formatPEN(gap)} · prioriza saldo`;
      adviceMasked = 'Saldo insuficiente';
    }

    return {
      ...item,
      level,
      dueTag,
      actionCode,
      advice,
      adviceMasked
    };
  });

  const totalDue = +items.reduce((s, i) => s + i.amount, 0).toFixed(2);
  const balanceAfterDue = +(cashAvailable - totalDue).toFixed(2);
  const urgentItems = items.filter((i) => i.daysUntilDue <= 3);
  const urgentTotal = +urgentItems.reduce((s, i) => s + i.amount, 0).toFixed(2);
  const shortfallItems = items.filter((i) => i.actionCode === 'shortfall');
  const nextPayAmountSuffix =
    nextPayday && nextPayday.amount > 0 ? ` (${formatPEN(nextPayday.amount)})` : '';

  let tone = 'ok';
  let headline = '';
  let headlineMasked = '';
  let subtext = '';
  let subtextMasked = '';

  if (items.length === 0) {
    tone = 'ok';
    headline = 'Todo al día';
    headlineMasked = headline;
    subtext = nextPayday
      ? `${formatPEN(cashAvailable)} libres · cobro día ${nextPayday.day}.`
      : `Sin pagos pendientes · ${formatPEN(cashAvailable)} libres.`;
    subtextMasked = nextPayday
      ? `Sin pendientes · cobro día ${nextPayday.day}.`
      : 'Sin pagos pendientes.';
  } else if (shortfallItems.length > 0) {
    const first = shortfallItems[0];
    const gapTotal = Math.max(0, +(totalDue - cashAvailable).toFixed(2));
    tone = 'danger';
    headline = `Prioriza ${first.name} (${first.dueTag.toLowerCase()})`;
    headlineMasked = headline;
    subtext = nextPayday
      ? `Faltan ${formatPEN(gapTotal)} · cobro día ${nextPayday.day}${nextPayAmountSuffix}.`
      : `Faltan ${formatPEN(gapTotal)} · agrega tus días de cobro.`;
    subtextMasked = nextPayday
      ? `Saldo ajustado · cobro día ${nextPayday.day}.`
      : 'Saldo ajustado · agrega tus cobros.';
  } else if (urgentItems.length > 0) {
    const first = urgentItems[0];
    const hasImmediate = urgentItems.some((i) => i.daysUntilDue <= 0);
    tone = hasImmediate ? 'danger' : 'warn';
    headline =
      urgentItems.length === 1
        ? `Paga ${first.name} (${formatPEN(first.amount)})`
        : `${urgentItems.length} pagos urgentes (${formatPEN(urgentTotal)})`;
    headlineMasked =
      urgentItems.length === 1
        ? `Paga ${first.name}`
        : `${urgentItems.length} pagos urgentes`;
    subtext =
      balanceAfterDue >= 0
        ? `Te sobran ${formatPEN(balanceAfterDue)} tras pagar todo.`
        : `Cubres lo urgente${nextPayday ? ` · resto día ${nextPayday.day}` : ''}.`;
    subtextMasked =
      balanceAfterDue >= 0
        ? 'Tu saldo cubre todos los pagos.'
        : `Urgente cubierto${nextPayday ? ` · resto día ${nextPayday.day}` : ''}.`;
  } else if (balanceAfterDue < 0) {
    const first = items[0];
    tone = 'warn';
    headline = nextPayday
      ? `Reserva saldo · cobro día ${nextPayday.day}`
      : `Faltan ${formatPEN(Math.abs(balanceAfterDue))} para cubrir todo`;
    headlineMasked = nextPayday
      ? `Reserva saldo · cobro día ${nextPayday.day}`
      : 'Planifica tus próximos pagos';
    subtext = `Siguiente: ${first.name} (${first.dueTag.toLowerCase()}) · ${formatPEN(first.amount)}.`;
    subtextMasked = `Siguiente: ${first.name} (${first.dueTag.toLowerCase()}).`;
  } else {
    const first = items[0];
    tone = 'ok';
    headline = `Todo cubierto · sigue ${first.name}`;
    headlineMasked = headline;
    subtext = `Te quedan ${formatPEN(balanceAfterDue)} libres${nextPayday ? ` · cobro día ${nextPayday.day}` : ''}.`;
    subtextMasked = `Pagos cubiertos${nextPayday ? ` · cobro día ${nextPayday.day}` : ''}.`;
  }

  return {
    items,
    totalDue,
    cashAvailable,
    balanceAfterDue,
    urgentCount: urgentItems.length,
    nextPayday,
    hasPaydays: upcomingPaydays.length > 0,
    referenceDateISO: formatISODate(today),
    tone,
    headline,
    headlineMasked,
    subtext,
    subtextMasked
  };
}

// ---------- RADAR ALERTS (48H LOCAL NOTIFICATIONS + RFC 5545 .ICS) ----------

export function setRadarAlertsEnabled(state, enabled, username = 'pcavero') {
  if (!state.radarAlerts || typeof state.radarAlerts !== 'object') {
    state.radarAlerts = createDefaultRadarAlerts();
  }
  state.radarAlerts.enabled = !!enabled;
  saveState(state, username);
  return state.radarAlerts;
}

export function getDueRadarAlerts(state, { referenceDate = new Date(), force = false } = {}) {
  const alertsCfg = state.radarAlerts || createDefaultRadarAlerts();
  const leadHours = Math.max(1, Number(alertsCfg.leadHours) || 48);
  const leadDays = Math.ceil(leadHours / 24);
  const notifiedMap = alertsCfg.notifiedMap || {};
  const radar = getPaymentRadar(state, referenceDate);
  const hide = !!state.hideBalance;

  return radar.items
    .filter((item) => item.hasDueDay !== false && item.daysUntilDue <= leadDays)
    .map((item) => {
      const alertKey = `${item.kind}:${item.id}:${item.dueDateISO}`;
      const alreadyNotified = Boolean(notifiedMap[alertKey]);
      const amtText = hide ? '' : ` · ${formatPEN(item.amount)}`;
      let timing = `Vence en ${item.daysUntilDue} días`;
      if (item.daysUntilDue < 0) timing = `Vencido hace ${Math.abs(item.daysUntilDue)}d`;
      else if (item.daysUntilDue === 0) timing = 'Vence hoy';
      else if (item.daysUntilDue === 1) timing = 'Vence mañana';
      else if (item.daysUntilDue === 2) timing = 'Vence en 48h';

      return {
        alertKey,
        alreadyNotified,
        item,
        title: `${item.name}${amtText}`,
        body: `${timing} · ${hide ? item.adviceMasked : item.advice}`
      };
    })
    .filter((entry) => force || !entry.alreadyNotified);
}

export function markRadarAlertsNotified(state, alertKeys, username = 'pcavero', now = new Date()) {
  if (!state.radarAlerts || typeof state.radarAlerts !== 'object') {
    state.radarAlerts = createDefaultRadarAlerts();
  }
  const map = { ...(state.radarAlerts.notifiedMap || {}) };
  const nowIso = now.toISOString();
  const cutoffMs = now.getTime() - 45 * 86400000;

  // Prune entries older than 45 days to keep localStorage lean
  for (const [k, ts] of Object.entries(map)) {
    const parsed = Date.parse(ts);
    if (!Number.isFinite(parsed) || parsed < cutoffMs) {
      delete map[k];
    }
  }
  (Array.isArray(alertKeys) ? alertKeys : []).forEach((k) => {
    if (k) map[k] = nowIso;
  });

  state.radarAlerts.notifiedMap = map;
  saveState(state, username);
  return map;
}

function escapeICS(text) {
  return String(text ?? '')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function foldICSLine(line) {
  const encoder = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;
  const maxBytes = 75;
  const str = String(line || '');
  if (!encoder) {
    if (str.length <= maxBytes) return str;
    const chunks = [];
    for (let i = 0; i < str.length; i += 74) {
      chunks.push((i === 0 ? '' : ' ') + str.slice(i, i + 74));
    }
    return chunks.join('\r\n');
  }
  if (encoder.encode(str).length <= maxBytes) return str;

  const out = [];
  let current = '';
  let currentBytes = 0;
  let limit = maxBytes;

  for (const ch of str) {
    const chBytes = encoder.encode(ch).length;
    if (currentBytes + chBytes > limit && current.length > 0) {
      out.push(current);
      current = ' ' + ch;
      currentBytes = 1 + chBytes;
      limit = maxBytes;
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }
  if (current.length > 0) out.push(current);
  return out.join('\r\n');
}

function formatUTCTimestamp(dateObj) {
  const pad = (n) => String(n).padStart(2, '0');
  return (
    `${dateObj.getUTCFullYear()}${pad(dateObj.getUTCMonth() + 1)}${pad(dateObj.getUTCDate())}` +
    `T${pad(dateObj.getUTCHours())}${pad(dateObj.getUTCMinutes())}${pad(dateObj.getUTCSeconds())}Z`
  );
}

export function buildRadarCalendarICS(items, options = {}) {
  const list = (Array.isArray(items) ? items : []).filter(
    (item) =>
      item &&
      item.hasDueDay !== false &&
      typeof item.dueDateISO === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(item.dueDateISO)
  );
  if (list.length === 0) return null;

  const hide = !!options.hideBalance;
  const leadHours = Math.max(1, Math.round(Number(options.leadHours) || 48));
  const now = options.now instanceof Date ? options.now : new Date();
  const todayStr = formatISODate(new Date(now.getFullYear(), now.getMonth(), now.getDate()));
  const dtStamp = formatUTCTimestamp(now);

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Mi Wallet//Radar de Pagos//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Mi Wallet · Pagos'
  ];

  list.forEach((item, idx) => {
    const isOverdue = typeof item.daysUntilDue === 'number' && item.daysUntilDue < 0;
    const isTodayDue = typeof item.daysUntilDue === 'number' && item.daysUntilDue === 0;
    const eventISO = isOverdue ? todayStr : item.dueDateISO;
    const ymd = eventISO.replace(/-/g, '');
    const safeId = String(item.id || '').replace(/[^a-zA-Z0-9_-]/g, '') || `item-${idx}`;
    const uid = `mi-wallet-${item.kind || 'pay'}-${safeId}-${item.dueDateISO}@miwallet.local`;
    const amtPart = !hide && Number(item.amount) > 0 ? ` (${formatPEN(item.amount)})` : '';
    const summary = isOverdue
      ? `Pagar hoy: ${item.name}${amtPart}`
      : `Pago ${item.name}${amtPart}`;
    const adviceLine = hide ? item.adviceMasked || '' : item.advice || '';
    const descParts = [
      item.kind === 'credit' ? 'Tarjeta de crédito' : 'Suscripción',
      isOverdue ? `Venció el ${item.dueDateISO}` : `Vence el ${item.dueDateISO}`,
      adviceLine
    ].filter(Boolean);
    const description = descParts.join(' · ');

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${uid}`);
    lines.push(`DTSTAMP:${dtStamp}`);
    lines.push(`DTSTART:${ymd}T090000`);
    lines.push(`DTEND:${ymd}T093000`);
    lines.push(`SUMMARY:${escapeICS(summary)}`);
    lines.push(`DESCRIPTION:${escapeICS(description)}`);
    lines.push('STATUS:CONFIRMED');

    // Primary 48h advance alarm (only for future due dates so we never emit an alarm in the past)
    if (!isOverdue && !isTodayDue) {
      lines.push('BEGIN:VALARM');
      lines.push(`TRIGGER:-PT${leadHours}H`);
      lines.push('ACTION:DISPLAY');
      lines.push(`DESCRIPTION:${escapeICS(`En ${leadHours}h: ${summary}`)}`);
      lines.push('END:VALARM');
    }

    // Same-day morning reminder at 09:00
    lines.push('BEGIN:VALARM');
    lines.push('TRIGGER:PT0M');
    lines.push('ACTION:DISPLAY');
    lines.push(`DESCRIPTION:${escapeICS(`${isOverdue ? 'Pago vencido' : 'Hoy vence'}: ${summary}`)}`);
    lines.push('END:VALARM');

    lines.push('END:VEVENT');
  });

  lines.push('END:VCALENDAR');
  return lines.map(foldICSLine).join('\r\n') + '\r\n';
}

export function getMetrics(state) {
  const rate = state.usdRate || USD_RATE_EST;
  const debits = state.accounts.filter((a) => a.kind === 'debit');
  const credits = state.accounts.filter((a) => a.kind === 'credit');

  const mainLiquid = state.accounts
    .filter(isAvailableOperating)
    .reduce((s, a) => s + (Number(a.balance) || 0), 0);
  const emergencyFund = state.accounts.find((a) => a.id === 'debit-emergency')?.balance || 0;
  const tipsFund = state.accounts.find((a) => a.id === 'debit-tips')?.balance || 0;
  const totalDebit = debits.reduce((s, a) => s + a.balance, 0);
  const activeSpaceId = state.activeSpaceId || 'personal';
  const spaceTransactions = getSpaceTransactions(state);
  const spaceIncome = spaceTransactions
    .filter((t) => t.type === 'income')
    .reduce((s, t) => s + (Number(t.amount) || 0), 0);
  const spaceExpenses = spaceTransactions
    .filter((t) => t.type === 'expense')
    .reduce((s, t) => s + (Number(t.amount) || 0), 0);

  const totalDebtPEN = credits.reduce(
    (s, c) => s + c.balance + (c.usdDebt || 0) * rate,
    0
  );

  const now = new Date();
  const todayMid = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const customPaydays = Array.isArray(state.paydays)
    ? state.paydays.filter((p) => Number.isFinite(Number(p.day)) && Number(p.day) >= 1 && Number(p.day) <= 31)
    : [];
  let daysToPayday = 1;
  if (customPaydays.length > 0) {
    const nextDays = customPaydays
      .map((p) => nextOccurrenceOfDay(p.day, todayMid, true)?.days ?? 30)
      .filter((d) => d > 0);
    daysToPayday = nextDays.length > 0 ? Math.min(...nextDays) : 15;
  } else {
    const day = todayMid.getDate();
    if (day < 7) daysToPayday = 7 - day;
    else if (day < 22) daysToPayday = 22 - day;
    else {
      const nextMonth7 = new Date(todayMid.getFullYear(), todayMid.getMonth() + 1, 7);
      daysToPayday = Math.max(1, Math.round((nextMonth7 - todayMid) / 86400000));
    }
  }

  // Dynamic urgent debt: any non-cancelled credit card with debt due within the current pay cycle (<= daysToPayday + 2)
  const urgentDecDebt = credits
    .filter((c) => {
      if (c.strategy === 'cancelled') return false;
      const debt = c.balance + (c.usdDebt || 0) * rate;
      if (debt <= 0) return false;
      return daysUntilDueDay(c.dueDay, todayMid) <= Math.max(7, daysToPayday + 2);
    })
    .reduce((s, c) => s + c.balance + (c.usdDebt || 0) * rate, 0);

  const janDebt = Math.max(0, totalDebtPEN - urgentDecDebt);

  const ioCard = credits.find((c) => c.id === 'cc-io') || credits.find((c) => c.strategy === 'active');
  const ioMaxAllowed = ioCard ? ioCard.limit * 0.3 : 270;
  const ioUtilPct = ioCard && ioCard.limit > 0 ? (ioCard.balance / ioCard.limit) * 100 : 0;

  const fixedReserve = Number(state.fixedCommitmentsRemaining) || 0;
  const freeCashAfterUrgent = Math.max(0, mainLiquid - urgentDecDebt - fixedReserve);
  const dailySafeCap = freeCashAfterUrgent / Math.max(1, daysToPayday);

  const cancelledCards = credits.filter((c) => c.strategy === 'cancelled').length;
  const liquidationRemaining = credits.filter((c) => c.strategy === 'liquidate').length;
  const liquidateDebtPEN = credits
    .filter((c) => c.strategy === 'liquidate')
    .reduce((s, c) => s + c.balance + (c.usdDebt || 0) * rate, 0);
  // ~6.5% monthly combined revolving TCEA + seguro de desgravamen estimate on retail cards
  const estMonthlyInterestSaved = +(liquidateDebtPEN * 0.065).toFixed(2);

  return {
    mainLiquid,
    emergencyFund,
    tipsFund,
    totalDebit,
    totalDebtPEN,
    urgentDecDebt,
    janDebt,
    fixedReserve,
    freeCashAfterUrgent,
    dailySafeCap,
    daysToPayday,
    ioCard,
    ioMaxAllowed,
    ioUtilPct,
    cancelledCards,
    liquidationRemaining,
    liquidateDebtPEN,
    estMonthlyInterestSaved,
    netWorth: totalDebit - totalDebtPEN,
    activeSpaceId,
    spaceIncome: +spaceIncome.toFixed(2),
    spaceExpenses: +spaceExpenses.toFixed(2),
    spaceNet: +(spaceIncome - spaceExpenses).toFixed(2),
    spaceTxCount: spaceTransactions.length
  };
}

export function getCfoBriefing(state) {
  const m = getMetrics(state);
  const rate = state.usdRate || USD_RATE_EST;
  const liquidateCards = state.accounts.filter(
    (a) => a.kind === 'credit' && a.strategy === 'liquidate' && (a.balance > 0 || (a.usdDebt || 0) > 0)
  );

  if (m.urgentDecDebt > 0 && liquidateCards.length > 0) {
    const names = liquidateCards.map((c) => c.name.replace('Tarjeta ', '')).slice(0, 3).join(', ');
    return {
      level: 'danger',
      title: `Prioridad: cierra ${names}`,
      detail: `Tienes ${formatPEN(m.mainLiquid)} libres. Cubre ${formatPEN(m.urgentDecDebt)} próximos a vencer.`
    };
  }
  if (liquidateCards.length > 0) {
    const rem = liquidateCards.reduce((s, c) => s + c.balance + (c.usdDebt || 0) * rate, 0);
    return {
      level: 'warn',
      title: 'Protege tu caja',
      detail: `Tope diario: ${formatPEN(m.dailySafeCap)}/día · Por cerrar: ${formatPEN(rem)}.`
    };
  }
  return {
    level: 'accent',
    title: 'Finanzas al día',
    detail: `Sin deudas por cerrar. Mantén tu tarjeta bajo ${formatPEN(m.ioMaxAllowed)} (30%).`
  };
}

export function applyTransaction(state, tx, username = 'pcavero') {
  ensureTamboFields(state);
  const amount = Number(tx.amount);
  const rate = state.usdRate || USD_RATE_EST;
  const defaultSpaceId = state.activeSpaceId && state.activeSpaceId !== 'all' ? state.activeSpaceId : 'personal';
  const newTx = {
    ...tx,
    id: tx.id || `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    amount,
    spaceId: tx.spaceId || defaultSpaceId
  };

  if ((newTx.type === 'expense' || newTx.type === 'income') && newTx.category && newTx.desc) {
    const norm = normalizeDescKey(newTx.desc);
    if (shouldRememberDesc(norm)) {
      state.merchantMemory[norm] = newTx.category;
    }
  }

  const acc = state.accounts.find((a) => a.id === newTx.accountId);
  if (acc) {
    if (newTx.type === 'income') {
      acc.balance = +(acc.balance + amount).toFixed(2);
    } else if (newTx.type === 'expense') {
      if (acc.kind === 'debit') {
        const nextBal = Math.max(0, +(acc.balance - amount).toFixed(2));
        newTx._appliedDelta = +(acc.balance - nextBal).toFixed(2);
        acc.balance = nextBal;
      } else {
        acc.balance = +(acc.balance + amount).toFixed(2);
      }
    } else if (newTx.type === 'payment') {
      const nextDebit = Math.max(0, +(acc.balance - amount).toFixed(2));
      newTx._appliedDelta = +(acc.balance - nextDebit).toFixed(2);
      acc.balance = nextDebit;
      const target = state.accounts.find((a) => a.id === newTx.targetAccountId);
      if (target) {
        const penPaid = Math.min(target.balance, amount);
        target.balance = +(target.balance - penPaid).toFixed(2);
        newTx._paidPen = +penPaid.toFixed(2);
        const remainderPen = +(amount - penPaid).toFixed(2);
        if (remainderPen > 0 && (target.usdDebt || 0) > 0) {
          const usdPaid = Math.min(target.usdDebt, +(remainderPen / rate).toFixed(2));
          target.usdDebt = +(target.usdDebt - usdPaid).toFixed(2);
          newTx._paidUsd = +usdPaid.toFixed(2);
        }
      }
    } else if (newTx.type === 'transfer') {
      acc.balance = +(acc.balance - amount).toFixed(2);
      const target = state.accounts.find((a) => a.id === newTx.targetAccountId);
      if (target) target.balance = +(target.balance + amount).toFixed(2);
    }
  }

  state.transactions.unshift(newTx);
  saveState(state, username);
  return newTx;
}

export function updateTransaction(state, txId, updatedFields, username = 'pcavero') {
  const removed = deleteTransaction(state, txId, username);
  if (!removed) return null;
  const merged = {
    ...removed.tx,
    ...updatedFields,
    id: txId
  };
  delete merged._appliedDelta;
  delete merged._paidPen;
  delete merged._paidUsd;
  const applied = applyTransaction(state, merged, username);
  // Restore original list order
  const latest = state.transactions.shift();
  if (latest) {
    state.transactions.splice(Math.min(removed.index, state.transactions.length), 0, latest);
    saveState(state, username);
  }
  return applied;
}

export function deleteTransaction(state, txId, username = 'pcavero') {
  const idx = state.transactions.findIndex((t) => t.id === txId);
  if (idx === -1) return null;
  const tx = state.transactions[idx];
  const amount = Number(tx.amount);
  const acc = state.accounts.find((a) => a.id === tx.accountId);

  if (acc) {
    if (tx.type === 'income') {
      acc.balance = +Math.max(0, acc.balance - amount).toFixed(2);
    } else if (tx.type === 'expense') {
      if (acc.kind === 'debit') {
        const delta = tx._appliedDelta !== undefined ? tx._appliedDelta : amount;
        acc.balance = +(acc.balance + delta).toFixed(2);
      } else {
        acc.balance = +Math.max(0, acc.balance - amount).toFixed(2);
      }
    } else if (tx.type === 'payment') {
      const delta = tx._appliedDelta !== undefined ? tx._appliedDelta : amount;
      acc.balance = +(acc.balance + delta).toFixed(2);
      const target = state.accounts.find((a) => a.id === tx.targetAccountId);
      if (target) {
        const paidPen = tx._paidPen !== undefined ? tx._paidPen : amount;
        target.balance = +(target.balance + paidPen).toFixed(2);
        if (tx._paidUsd) {
          target.usdDebt = +((target.usdDebt || 0) + tx._paidUsd).toFixed(2);
        }
      }
    } else if (tx.type === 'transfer') {
      acc.balance = +(acc.balance + amount).toFixed(2);
      const target = state.accounts.find((a) => a.id === tx.targetAccountId);
      if (target) target.balance = +Math.max(0, target.balance - amount).toFixed(2);
    }
  }

  state.transactions.splice(idx, 1);
  saveState(state, username);
  return { tx, index: idx };
}

export function evaluatePurchase(state, itemName, amount) {
  const m = getMetrics(state);
  const rawDailyRef = Number(state?.dailyWorkRef);
  const mozoDays = Number.isFinite(rawDailyRef) && rawDailyRef > 0 ? amount / rawDailyRef : 0;
  const remainingAfterUrgent = m.freeCashAfterUrgent - amount;
  const activeLiquidationDebt = state.accounts
    .filter((a) => a.kind === 'credit' && a.strategy === 'liquidate')
    .reduce((s, a) => s + a.balance + (a.usdDebt || 0) * (state.usdRate || USD_RATE_EST), 0);

  if (amount <= 0 || Number.isNaN(amount)) return null;

  let verdict = 'Sí puedes';
  let cssClass = 'approved';
  let reason = '';

  if (remainingAfterUrgent < 120) {
    verdict = 'Mejor no';
    cssClass = 'rejected';
    reason = `Solo quedarían ${formatMoney(Math.max(0, remainingAfterUrgent), state)} libres tras pagos y reserva.`;
  } else if (activeLiquidationDebt > 0 && amount > m.dailySafeCap * 1.5) {
    verdict = 'Espera 48h';
    cssClass = 'defer';
    reason = `Supera tu tope (${formatMoney(m.dailySafeCap, state)}/día) y tienes ${formatMoney(activeLiquidationDebt, state)} por cerrar.`;
  } else {
    verdict = 'Sí puedes';
    cssClass = 'approved';
    reason = `Quedan ${formatMoney(remainingAfterUrgent, state)} libres sin afectar tus pagos.`;
  }

  return {
    itemName: itemName || 'Gasto',
    amount,
    mozoDays,
    verdict,
    cssClass,
    reason,
    newDailyCap: Math.max(0, remainingAfterUrgent / Math.max(1, m.daysToPayday))
  };
}

export async function syncWithGist(state, direction = 'push', username = 'pcavero') {
  const { token, gistId } = state.syncConfig || {};
  if (!token) {
    throw new Error('Falta tu token de GitHub.');
  }

  const headers = {
    Authorization: `Bearer ${token.trim()}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json'
  };

  const fileName = username === 'pcavero' ? 'cfo-tesoreria-data.json' : `cfo-vault-${username}.json`;

  if (direction === 'pull') {
    if (!gistId) throw new Error('Ingresa un ID de respaldo.');
    const res = await fetch(`https://api.github.com/gists/${gistId.trim()}`, { headers });
    if (!res.ok) throw new Error(`Error GitHub (${res.status}). Revisa token e ID.`);
    const data = await res.json();
    if (data.files?.['cfo-plasma-users.json']?.content) {
      localStorage.setItem('cfo_plasma_users_v1', data.files['cfo-plasma-users.json'].content);
    }
    const file = data.files?.[fileName] || data.files?.['cfo-tesoreria-data.json'];
    if (!file || !file.content) throw new Error(`Sin respaldo para @${username}.`);
    const remoteState = JSON.parse(file.content);
    remoteState.syncConfig = { token: token.trim(), gistId: gistId.trim(), lastSync: new Date().toISOString() };
    saveState(remoteState, username);
    return remoteState;
  }

  const payloadState = { ...state, syncConfig: { ...state.syncConfig, token: '', lastSync: new Date().toISOString() } };
  const filesPayload = {
    [fileName]: {
      content: JSON.stringify(payloadState, null, 2)
    }
  };
  const usersRaw = localStorage.getItem('cfo_plasma_users_v1');
  if (usersRaw) {
    filesPayload['cfo-plasma-users.json'] = { content: usersRaw };
  }

  const body = JSON.stringify({
    description: 'Mi Wallet · Respaldo',
    public: false,
    files: filesPayload
  });

  const url = gistId
    ? `https://api.github.com/gists/${gistId.trim()}`
    : 'https://api.github.com/gists';
  const method = gistId ? 'PATCH' : 'POST';

  const res = await fetch(url, { method, headers, body });
  if (!res.ok) throw new Error(`Error GitHub (${res.status}).`);
  const result = await res.json();
  state.syncConfig.gistId = result.id;
  state.syncConfig.lastSync = new Date().toISOString();
  saveState(state, username);
  return state;
}

export function upsertSubscription(state, subData, username = 'pcavero') {
  if (!Array.isArray(state.subscriptions)) state.subscriptions = [];
  const day = Math.min(31, Math.max(1, Math.round(Number(subData.billingDay) || 1)));
  const amount = Math.max(0.01, Math.round((Number(subData.amount) || 0) * 100) / 100);
  const existingIdx = subData.id ? state.subscriptions.findIndex((s) => s.id === subData.id) : -1;

  if (existingIdx >= 0) {
    const prev = state.subscriptions[existingIdx];
    state.subscriptions[existingIdx] = {
      ...prev,
      name: String(subData.name || prev.name).trim(),
      amount,
      currency: subData.currency === 'USD' ? 'USD' : 'PEN',
      billingDay: day,
      cycle: subData.cycle === 'yearly' ? 'yearly' : 'monthly',
      billingMonth: subData.billingMonth ? Number(subData.billingMonth) : prev.billingMonth || null,
      accountId: subData.accountId || prev.accountId || 'debit-main',
      category: subData.category || prev.category || 'Servicios',
      iconKey: subData.iconKey || prev.iconKey || 'custom',
      color: subData.color || prev.color || '#2563eb',
      active: subData.active !== false
    };
  } else {
    state.subscriptions.push({
      id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: String(subData.name || 'Suscripción').trim(),
      amount,
      currency: subData.currency === 'USD' ? 'USD' : 'PEN',
      billingDay: day,
      cycle: subData.cycle === 'yearly' ? 'yearly' : 'monthly',
      billingMonth: subData.billingMonth ? Number(subData.billingMonth) : new Date().getMonth() + 1,
      accountId: subData.accountId || 'debit-main',
      category: subData.category || 'Servicios',
      iconKey: subData.iconKey || 'custom',
      color: subData.color || '#2563eb',
      active: true,
      paidMonths: [],
      paidTxMap: {}
    });
  }
  saveState(state, username);
  return state;
}

export function deleteSubscription(state, subId, username = 'pcavero') {
  if (!Array.isArray(state.subscriptions)) return state;
  state.subscriptions = state.subscriptions.filter((s) => s.id !== subId);
  saveState(state, username);
  return state;
}

export function toggleSubscriptionPaid(state, subId, monthKey, username = 'pcavero') {
  if (!Array.isArray(state.subscriptions)) return { state, paid: false };
  const sub = state.subscriptions.find((s) => s.id === subId);
  if (!sub) return { state, paid: false };
  if (!Array.isArray(sub.paidMonths)) sub.paidMonths = [];
  if (!sub.paidTxMap || typeof sub.paidTxMap !== 'object') sub.paidTxMap = {};

  const idx = sub.paidMonths.indexOf(monthKey);
  if (idx >= 0) {
    sub.paidMonths.splice(idx, 1);
    const linkedTxId = sub.paidTxMap[monthKey];
    delete sub.paidTxMap[monthKey];
    if (linkedTxId && state.transactions.some((t) => t.id === linkedTxId)) {
      deleteTransaction(state, linkedTxId, username);
    } else {
      saveState(state, username);
    }
    return { state, paid: false };
  }

  const [y, m] = monthKey.split('-').map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const clampedDay = Math.min(daysInMonth, Math.max(1, sub.billingDay || 1));
  const dueDateISO = `${monthKey}-${String(clampedDay).padStart(2, '0')}`;
  const amountPEN =
    sub.currency === 'USD'
      ? Math.round(sub.amount * (state.usdRate || USD_RATE_EST) * 100) / 100
      : sub.amount;

  const txId = `tx-sub-${Date.now()}`;
  const tx = {
    id: txId,
    type: 'expense',
    amount: amountPEN,
    date: dueDateISO,
    desc: `${sub.name}`,
    accountId: sub.accountId || 'debit-main',
    targetAccountId: null,
    category: sub.category || 'Servicios',
    channel: sub.accountId?.startsWith('cc-') ? 'card' : 'transfer'
  };
  sub.paidMonths.push(monthKey);
  sub.paidTxMap[monthKey] = txId;
  applyTransaction(state, tx, username);
  return { state, paid: true, txId };
}

export function getSubscriptionsForMonth(state, monthKey) {
  const subs = Array.isArray(state.subscriptions) ? state.subscriptions.filter((s) => s.active !== false) : [];
  const [y, m] = monthKey.split('-').map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const usdRate = state.usdRate || USD_RATE_EST;

  const items = subs
    .filter((s) => s.cycle !== 'yearly' || !s.billingMonth || Number(s.billingMonth) === m)
    .map((s) => {
      const day = Math.min(daysInMonth, Math.max(1, Number(s.billingDay) || 1));
      const dateISO = `${monthKey}-${String(day).padStart(2, '0')}`;
      const amountPEN = s.currency === 'USD' ? Math.round(s.amount * usdRate * 100) / 100 : s.amount;
      const isPaid = Array.isArray(s.paidMonths) && s.paidMonths.includes(monthKey);
      return {
        ...s,
        day,
        dateISO,
        amountPEN,
        isPaid
      };
    });

  const totalScheduledPEN = items.reduce((sum, item) => sum + item.amountPEN, 0);
  const paidPEN = items.filter((i) => i.isPaid).reduce((sum, item) => sum + item.amountPEN, 0);
  const remainingPEN = Math.max(0, totalScheduledPEN - paidPEN);

  return {
    monthKey,
    daysInMonth,
    items,
    totalScheduledPEN,
    paidPEN,
    remainingPEN
  };
}

const SHORT_MONTHS_ES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

function formatShortDateES(dateObj) {
  return `${dateObj.getDate()} ${SHORT_MONTHS_ES[dateObj.getMonth()]}`;
}

export function getCashFlowForecast(state, days = 30, referenceDate = new Date()) {
  const safeRef =
    referenceDate instanceof Date && !Number.isNaN(referenceDate.getTime())
      ? referenceDate
      : new Date();
  const today = new Date(safeRef.getFullYear(), safeRef.getMonth(), safeRef.getDate());
  const totalDays = Math.max(1, Math.round(Number(days) || 30));
  const rate = Number(state?.usdRate) || USD_RATE_EST;
  const startCash = +(Number(getMetrics(state).mainLiquid) || 0).toFixed(2);

  const paydays = (Array.isArray(state?.paydays) ? state.paydays : [])
    .map((p) => {
      const rawDay = Number(p?.day);
      const amt = +(Number(p?.amount) || 0).toFixed(2);
      if (!Number.isFinite(rawDay) || rawDay < 1 || amt <= 0) return null;
      return {
        label: String(p?.label || '').trim() || `Cobro día ${Math.min(31, Math.max(1, Math.round(rawDay)))}`,
        day: Math.min(31, Math.max(1, Math.round(rawDay))),
        amount: amt
      };
    })
    .filter(Boolean);

  const activeCards = (Array.isArray(state?.accounts) ? state.accounts : [])
    .filter((a) => a.kind === 'credit' && a.strategy !== 'cancelled')
    .map((c) => {
      const rawDue = Number(c?.dueDay);
      if (!Number.isFinite(rawDue) || rawDue < 1) return null;
      const total = +((Number(c.balance) || 0) + (Number(c.usdDebt) || 0) * rate).toFixed(2);
      if (total <= 0.01) return null;
      return {
        label: String(c.name || 'Tarjeta').replace(/^Tarjeta\s+/i, ''),
        dueDay: Math.min(31, Math.max(1, Math.round(rawDue))),
        amount: total
      };
    })
    .filter(Boolean);

  const subCache = new Map();
  const getSubsForMonthCached = (monthKey) => {
    if (!subCache.has(monthKey)) {
      subCache.set(monthKey, getSubscriptionsForMonth(state, monthKey).items || []);
    }
    return subCache.get(monthKey);
  };

  let runningBalance = startCash;
  const points = [];
  const allEvents = [];

  for (let i = 0; i <= totalDays; i++) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
    const y = d.getFullYear();
    const mIdx = d.getMonth();
    const dayOfMonth = d.getDate();
    const daysInMonth = new Date(y, mIdx + 1, 0).getDate();
    const monthKey = `${y}-${String(mIdx + 1).padStart(2, '0')}`;
    const iso = formatISODate(d);
    const shortDate = formatShortDateES(d);
    const events = [];

    if (i >= 1) {
      for (const p of paydays) {
        const clampedDay = Math.min(daysInMonth, p.day);
        if (clampedDay === dayOfMonth) {
          events.push({ kind: 'in', label: p.label, amount: p.amount });
        }
      }

      for (const c of activeCards) {
        const clampedDue = Math.min(daysInMonth, c.dueDay);
        if (clampedDue === dayOfMonth) {
          events.push({ kind: 'out', label: c.label, amount: c.amount });
        }
      }

      const monthSubs = getSubsForMonthCached(monthKey);
      for (const s of monthSubs) {
        const amt = +(Number(s.amountPEN) || 0).toFixed(2);
        if (!s.isPaid && s.dateISO === iso && amt > 0) {
          events.push({ kind: 'out', label: String(s.name || 'Suscripción').trim(), amount: amt });
        }
      }
    }

    const delta = +events
      .reduce((sum, ev) => sum + (ev.kind === 'in' ? ev.amount : -ev.amount), 0)
      .toFixed(2);

    if (i >= 1) {
      runningBalance = +(runningBalance + delta).toFixed(2);
    }

    points.push({
      idx: i,
      dateISO: iso,
      label: shortDate,
      balance: runningBalance,
      delta,
      events
    });

    events.forEach((ev, order) => {
      if (ev.amount > 0) {
        allEvents.push({
          idx: i,
          order,
          dateISO: iso,
          label: ev.label,
          shortDate,
          kind: ev.kind,
          amount: ev.amount
        });
      }
    });
  }

  let minPoint = points[0];
  let maxPoint = points[0];
  for (const pt of points) {
    if (pt.balance < minPoint.balance) minPoint = pt;
    if (pt.balance > maxPoint.balance) maxPoint = pt;
  }

  const endCash = points[points.length - 1].balance;
  const netDelta = +(endCash - startCash).toFixed(2);

  const selectedEvents =
    allEvents.length <= 6
      ? allEvents
      : allEvents
          .slice()
          .sort((a, b) => b.amount - a.amount || a.idx - b.idx)
          .slice(0, 6)
          .sort((a, b) => a.idx - b.idx || a.order - b.order);

  const keyEvents = selectedEvents.map(({ idx, dateISO, label, shortDate, kind, amount }) => ({
    idx,
    dateISO,
    label,
    shortDate,
    kind,
    amount
  }));

  return {
    points,
    startCash,
    endCash,
    netDelta,
    minPoint,
    maxPoint,
    keyEvents
  };
}

function normalizeSplitPercentages(parts, total) {
  if (total <= 0) {
    return { bills: 0, essentials: 0, emergency: 0, free: 0 };
  }
  const keys = ['bills', 'essentials', 'emergency', 'free'];
  const entries = keys.map((k) => {
    const val = Math.max(0, Number(parts[k]) || 0);
    const exact = (val / total) * 100;
    const floored = Math.floor(exact);
    return { k, val, floored, frac: exact - floored };
  });

  let remainder = 100 - entries.reduce((sum, e) => sum + e.floored, 0);
  const byFrac = entries
    .slice()
    .sort((a, b) => b.frac - a.frac || b.val - a.val);

  for (const candidate of byFrac) {
    if (remainder <= 0) break;
    if (candidate.val <= 0) continue;
    const target = entries.find((e) => e.k === candidate.k);
    if (target) {
      target.floored += 1;
      remainder -= 1;
    }
  }

  return {
    bills: entries[0].floored,
    essentials: entries[1].floored,
    emergency: entries[2].floored,
    free: entries[3].floored
  };
}

export function getIncomeSplitPlan(state, payday, referenceDate = new Date()) {
  const safeRef =
    referenceDate instanceof Date && !Number.isNaN(referenceDate.getTime())
      ? referenceDate
      : new Date();
  const today = new Date(safeRef.getFullYear(), safeRef.getMonth(), safeRef.getDate());
  const total = Math.max(0, +(Number(payday?.amount) || 0).toFixed(2));

  if (total <= 0) {
    return {
      payday,
      mode: '50_30_20',
      total: 0,
      bills: 0,
      essentials: 0,
      emergency: 0,
      free: 0,
      billItems: [],
      pct: { bills: 0, essentials: 0, emergency: 0, free: 0 }
    };
  }

  const rawPaydayDay = Number(payday?.day);
  const thisOcc =
    Number.isFinite(rawPaydayDay) && rawPaydayDay >= 1
      ? nextOccurrenceOfDay(Math.min(31, Math.round(rawPaydayDay)), today, false)
      : { date: today, days: 0 };
  const windowStartDays = thisOcc ? thisOcc.days : 0;

  const configuredPaydays = (Array.isArray(state?.paydays) ? state.paydays : []).filter(
    (p) => Number.isFinite(Number(p?.day)) && Number(p.day) >= 1 && Number(p.day) <= 31
  );

  let windowSpanDays = 30;
  const otherPaydayDays = configuredPaydays
    .filter((p) => {
      if (payday?.id && p?.id) return p.id !== payday.id;
      return Math.round(Number(p.day)) !== Math.round(rawPaydayDay);
    })
    .map((p) => nextOccurrenceOfDay(p.day, thisOcc ? thisOcc.date : today, true)?.days)
    .filter((d) => Number.isFinite(d) && d > 0);

  if (otherPaydayDays.length > 0) {
    windowSpanDays = Math.min(...otherPaydayDays);
  }
  const windowEndDays = windowStartDays + windowSpanDays;

  const radar = getPaymentRadar(state, today);
  const candidates = (Array.isArray(radar?.items) ? radar.items : [])
    .filter((item) => item.daysUntilDue >= windowStartDays && item.daysUntilDue < windowEndDays)
    .sort((a, b) => {
      const liqA = a.kind === 'credit' && a.strategy === 'liquidate' ? 0 : 1;
      const liqB = b.kind === 'credit' && b.strategy === 'liquidate' ? 0 : 1;
      if (liqA !== liqB) return liqA - liqB;
      const urgA = a.daysUntilDue <= 3 ? 0 : 1;
      const urgB = b.daysUntilDue <= 3 ? 0 : 1;
      if (urgA !== urgB) return urgA - urgB;
      if (a.daysUntilDue !== b.daysUntilDue) return a.daysUntilDue - b.daysUntilDue;
      return b.amount - a.amount;
    });

  const billItems = [];
  let remainingToAllocate = total;
  for (const item of candidates) {
    if (remainingToAllocate <= 0.005) break;
    const itemAmt = +(Number(item.amount) || 0).toFixed(2);
    if (itemAmt <= 0) continue;
    const allocated = +Math.min(itemAmt, remainingToAllocate).toFixed(2);
    billItems.push({
      id: item.id,
      kind: item.kind,
      name: item.name,
      dueDay: item.dueDay,
      dueDateISO: item.dueDateISO,
      daysUntilDue: item.daysUntilDue,
      strategy: item.strategy,
      fullAmount: itemAmt,
      amount: allocated,
      partial: allocated < itemAmt - 0.005
    });
    remainingToAllocate = +Math.max(0, remainingToAllocate - allocated).toFixed(2);
  }

  const bills = +Math.min(
    total,
    billItems.reduce((s, x) => s + x.amount, 0)
  ).toFixed(2);
  const rem = Math.max(0, +(total - bills).toFixed(2));

  if (bills === 0) {
    const essentials = +(total * 0.5).toFixed(2);
    const emergency = +(total * 0.2).toFixed(2);
    const free = Math.max(0, +(total - essentials - emergency).toFixed(2));
    return {
      payday,
      mode: '50_30_20',
      total,
      bills: 0,
      essentials,
      emergency,
      free,
      billItems: [],
      pct: { bills: 0, essentials: 50, emergency: 20, free: 30 }
    };
  }

  const metrics = getMetrics(state);
  const emergencyGap = Math.max(0, (Number(state?.emergencyGoal) || 0) - (Number(metrics.emergencyFund) || 0));
  const emergency = +(
    Math.min(
      rem * 0.2,
      emergencyGap > 0 ? Math.max(rem * 0.15, Math.min(emergencyGap, rem * 0.25)) : rem * 0.15
    )
  ).toFixed(2);
  const free = Math.max(0, +(rem - emergency).toFixed(2));

  return {
    payday,
    mode: 'obligations',
    total,
    bills,
    essentials: 0,
    emergency,
    free,
    billItems,
    pct: normalizeSplitPercentages({ bills, essentials: 0, emergency, free }, total)
  };
}

// ---------- TAMBO MODEL: SPACES, GROUPS, MEMORY, INSTALLMENTS, ANALYTICS ----------

export function addSpace(state, name, color = '#2F5D8C', username = 'pcavero') {
  ensureTamboFields(state);
  const trimmed = String(name || '').trim();
  if (!trimmed) return null;
  const norm = trimmed.toLowerCase();
  const existing = state.spaces.find((s) => String(s.name || '').trim().toLowerCase() === norm);
  if (existing) return existing;
  const space = {
    id: `space-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    name: trimmed.slice(0, 32),
    color: String(color || '#2F5D8C').trim() || '#2F5D8C'
  };
  state.spaces.push(space);
  saveState(state, username);
  return space;
}

export function deleteSpace(state, spaceId, username = 'pcavero') {
  ensureTamboFields(state);
  if (!spaceId || spaceId === 'personal' || spaceId === 'all') return false;
  const idx = state.spaces.findIndex((s) => s.id === spaceId);
  if (idx === -1) return false;
  state.spaces.splice(idx, 1);
  if (Array.isArray(state.transactions)) {
    state.transactions.forEach((tx) => {
      if (tx.spaceId === spaceId) tx.spaceId = 'personal';
    });
  }
  if (state.activeSpaceId === spaceId) {
    state.activeSpaceId = 'personal';
  }
  saveState(state, username);
  return true;
}

export function setActiveSpace(state, spaceId, username = 'pcavero') {
  ensureTamboFields(state);
  if (spaceId === 'all' || state.spaces.some((s) => s.id === spaceId)) {
    state.activeSpaceId = spaceId;
  } else {
    state.activeSpaceId = 'personal';
  }
  saveState(state, username);
  return state.activeSpaceId;
}

export function addGroup(state, name, color = '#2F5D8C', username = 'pcavero') {
  ensureTamboFields(state);
  const trimmed = String(name || '').trim();
  if (!trimmed) return null;
  const norm = trimmed.toLowerCase();
  const existing = state.groups.find((g) => String(g.name || '').trim().toLowerCase() === norm);
  if (existing) return existing;
  const group = {
    id: `grp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    name: trimmed.slice(0, 36),
    color: String(color || '#2F5D8C').trim() || '#2F5D8C'
  };
  state.groups.push(group);
  saveState(state, username);
  return group;
}

export function deleteGroup(state, groupId, username = 'pcavero') {
  ensureTamboFields(state);
  const idx = state.groups.findIndex((g) => g.id === groupId);
  if (idx === -1) return false;
  state.groups.splice(idx, 1);
  if (Array.isArray(state.transactions)) {
    state.transactions.forEach((tx) => {
      if (tx.groupId === groupId) delete tx.groupId;
    });
  }
  saveState(state, username);
  return true;
}

export function suggestCategory(state, desc) {
  const norm = normalizeDescKey(desc);
  if (!shouldRememberDesc(norm)) return null;
  const memory = state?.merchantMemory;
  if (!memory || typeof memory !== 'object') return null;
  return memory[norm] || null;
}

export function createInstallmentTransactions(state, baseTx, installments, username = 'pcavero') {
  ensureTamboFields(state);
  const n = Math.min(36, Math.max(2, Math.round(Number(installments) || 2)));
  const totalCents = Math.round((Number(baseTx?.amount) || 0) * 100);
  if (totalCents <= 0) return [];

  const baseCents = Math.floor(totalCents / n);
  const rawDate = String(baseTx?.date || formatISODate(new Date()));
  const dateMatch = rawDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
  const startYear = dateMatch ? Number(dateMatch[1]) : new Date().getFullYear();
  const startMonthIdx = dateMatch ? Number(dateMatch[2]) - 1 : new Date().getMonth();
  const startDay = dateMatch ? Number(dateMatch[3]) : new Date().getDate();

  const installmentGroupId = `inst-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const rawDesc = String(baseTx?.desc || 'Compra en cuotas')
    .trim()
    .replace(/\s*\(cuota\s+\d+\/\d+\)\s*$/i, '') || 'Compra en cuotas';
  const spaceId =
    baseTx?.spaceId ||
    (state.activeSpaceId && state.activeSpaceId !== 'all' ? state.activeSpaceId : 'personal');

  const created = [];
  for (let i = 0; i < n; i++) {
    const cents = i === n - 1 ? totalCents - baseCents * (n - 1) : baseCents;
    const dateISO = formatISODate(clampedDate(startYear, startMonthIdx + i, startDay));
    const txPayload = {
      ...baseTx,
      amount: +(cents / 100).toFixed(2),
      date: dateISO,
      desc: `${rawDesc} (Cuota ${i + 1}/${n})`,
      spaceId,
      installmentGroupId,
      installmentIndex: i + 1,
      installmentTotal: n
    };
    delete txPayload.id;
    created.push(applyTransaction(state, txPayload, username));
  }
  return created;
}

export function getSmartComparison(state, monthKey) {
  const now = new Date();
  const fallbackKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const activeKey = typeof monthKey === 'string' && /^\d{4}-\d{2}$/.test(monthKey) ? monthKey : fallbackKey;
  const [yStr, mStr] = activeKey.split('-');
  const y = Number(yStr);
  const m = Number(mStr); // 1-12

  const isCurrentMonth = now.getFullYear() === y && now.getMonth() + 1 === m;
  const daysInMonth = new Date(y, m, 0).getDate();
  const cutoffDay = isCurrentMonth ? Math.max(1, now.getDate()) : daysInMonth;

  const prevDate = new Date(y, m - 2, 1);
  const prevY = prevDate.getFullYear();
  const prevM = prevDate.getMonth() + 1;
  const prevKey = `${prevY}-${String(prevM).padStart(2, '0')}`;
  const prevDaysInMonth = new Date(prevY, prevM, 0).getDate();
  const prevCutoffDay = Math.min(cutoffDay, prevDaysInMonth);

  const scoped = getSpaceTransactions(state);
  let currentExpenses = 0;
  let prevExpenses = 0;
  let currentIncome = 0;
  let prevIncome = 0;

  for (const tx of scoped) {
    const dateStr = String(tx.date || '');
    const amt = Number(tx.amount) || 0;
    if (dateStr.startsWith(activeKey)) {
      const day = Number(dateStr.slice(8, 10));
      if (!Number.isFinite(day) || day <= cutoffDay) {
        if (tx.type === 'expense') currentExpenses += amt;
        else if (tx.type === 'income') currentIncome += amt;
      }
    } else if (dateStr.startsWith(prevKey)) {
      const day = Number(dateStr.slice(8, 10));
      if (!Number.isFinite(day) || day <= prevCutoffDay) {
        if (tx.type === 'expense') prevExpenses += amt;
        else if (tx.type === 'income') prevIncome += amt;
      }
    }
  }

  currentExpenses = +currentExpenses.toFixed(2);
  prevExpenses = +prevExpenses.toFixed(2);
  currentIncome = +currentIncome.toFixed(2);
  prevIncome = +prevIncome.toFixed(2);

  const diffExpenses = +(currentExpenses - prevExpenses).toFixed(2);
  const diffSavings = +((currentIncome - currentExpenses) - (prevIncome - prevExpenses)).toFixed(2);
  const pctChangeExpenses =
    prevExpenses > 0 ? Math.round(((currentExpenses - prevExpenses) / prevExpenses) * 100) : null;

  let headline = 'Sin movimientos aún para comparar';
  if (prevExpenses <= 0 && prevIncome <= 0) {
    headline =
      currentExpenses > 0
        ? `Llevas ${formatMoney(currentExpenses, state)} en gastos este mes`
        : 'Sin movimientos aún para comparar';
  } else if (prevExpenses > 0 && currentExpenses < prevExpenses) {
    const pctSaved = Math.abs(pctChangeExpenses);
    if (pctSaved >= 1) {
      headline = `Gastaste ${pctSaved}% menos que el mes pasado`;
    } else if (diffSavings > 0) {
      headline = `Ahorraste ${formatMoney(diffSavings, state)} más que el mes pasado`;
    } else {
      headline = 'Gastos en línea con el mes pasado';
    }
  } else if (diffSavings > 0) {
    headline = `Ahorraste ${formatMoney(diffSavings, state)} más que el mes pasado`;
  } else if (prevExpenses > 0 && currentExpenses > prevExpenses) {
    headline = `Gastaste ${Math.abs(pctChangeExpenses)}% más que el mes pasado`;
  } else {
    headline = 'Gastos iguales al mes pasado';
  }

  return {
    currentExpenses,
    prevExpenses,
    currentIncome,
    prevIncome,
    diffExpenses,
    diffSavings,
    pctChangeExpenses,
    headline
  };
}

export function getGroupSummary(state) {
  const groups = Array.isArray(state?.groups) ? state.groups : [];
  const txs = Array.isArray(state?.transactions) ? state.transactions : [];
  const stats = new Map();

  for (const g of groups) {
    if (!g || !g.id) continue;
    stats.set(g.id, {
      id: g.id,
      name: g.name || 'Grupo',
      color: g.color || '#2F5D8C',
      total: 0,
      count: 0
    });
  }

  for (const tx of txs) {
    if (!tx || tx.type !== 'expense' || !tx.groupId) continue;
    const entry = stats.get(tx.groupId);
    if (!entry) continue;
    entry.total += Number(tx.amount) || 0;
    entry.count += 1;
  }

  return [...stats.values()]
    .map((entry) => ({
      ...entry,
      total: +entry.total.toFixed(2)
    }))
    .sort((a, b) => b.total - a.total || b.count - a.count || a.name.localeCompare(b.name, 'es'));
}

export function getCategoryDonutData(state, monthKey) {
  const scoped = getSpaceTransactions(state);
  const byCategory = new Map();
  let total = 0;

  for (const tx of scoped) {
    if (!tx || tx.type !== 'expense') continue;
    if (monthKey && !String(tx.date || '').startsWith(monthKey)) continue;
    const cat = String(tx.category || 'Otros').trim() || 'Otros';
    const amt = Number(tx.amount) || 0;
    if (amt <= 0) continue;
    byCategory.set(cat, (byCategory.get(cat) || 0) + amt);
    total += amt;
  }

  total = +total.toFixed(2);
  const sorted = [...byCategory.entries()].sort((a, b) => b[1] - a[1]);
  const segments = sorted.map(([category, rawAmt], idx) => {
    const amount = +rawAmt.toFixed(2);
    const pct = total > 0 ? Math.round((amount / total) * 1000) / 10 : 0;
    return {
      category,
      amount,
      pct,
      color: DONUT_PALETTE[idx % DONUT_PALETTE.length]
    };
  });

  return { total, segments };
}
