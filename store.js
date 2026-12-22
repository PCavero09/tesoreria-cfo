import { isOperating } from './peru.js?v=16';

const LEGACY_STORAGE_KEY = 'cfo_tesoreria_pro_v1';

function vaultKey(username = 'pcavero') {
  return `cfo_vault_${username}`;
}

export const USD_RATE_EST = 3.85;

export const CATEGORIES = {
  expense: [
    'Alimentación',
    'Transporte / Pasajes',
    'Servicios / Celular',
    'Vivienda / Aporte Casa',
    'Salud',
    'Ocio / Salidas',
    'Gasto Hormiga',
    'Otros'
  ],
  income: [
    'Sueldo Oficina (35% - Día 22)',
    'Sueldo Oficina (65% - Día 7)',
    'Mozo Fin de Semana',
    'Propinas Mozo',
    'Gratificación / Bono',
    'Otros Ingresos'
  ],
  payment: ['Pago Tarjeta de Crédito', 'Liquidación / Cancelación'],
  transfer: ['Movimiento entre cuentas']
};

export function createInitialState() {
  return {
    version: 7,
    peruV7: true,
    theme: 'light',
    hideBalance: false,
    updatedAt: new Date().toISOString(),
    usdRate: USD_RATE_EST,
    emergencyGoal: 1000,
    fixedCommitmentsRemaining: 300,
    categoryBudgets: {
      Alimentación: 350,
      'Transporte / Pasajes': 150,
      'Gasto Hormiga': 100
    },
    subscriptions: [],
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
        strategy: 'active'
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
        strategy: 'active'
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
        strategy: 'active'
      },
      {
        id: 'debit-emergency',
        name: 'Fondo de Emergencia',
        kind: 'debit',
        balance: 0,
        limit: 0,
        dueDay: null,
        dueDate: null,
        usdDebt: 0,
        strategy: 'active'
      },
      {
        id: 'debit-tips',
        name: 'Micro-colchón Propinas',
        kind: 'debit',
        balance: 0,
        limit: 0,
        dueDay: null,
        dueDate: null,
        usdDebt: 0,
        strategy: 'active'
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
        name: 'Tarjeta iO (Única Activa)',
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
        desc: 'Saldo inicial (Gratificación + Débito)',
        accountId: 'debit-main',
        targetAccountId: null,
        category: 'Gratificación / Bono',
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

export function createBlankUserState(displayName = 'Usuario', initialBalance = 0) {
  const bal = Number(initialBalance) || 0;
  return {
    version: 7,
    peruV7: true,
    theme: 'light',
    hideBalance: false,
    updatedAt: new Date().toISOString(),
    usdRate: USD_RATE_EST,
    emergencyGoal: 1000,
    fixedCommitmentsRemaining: 0,
    categoryBudgets: {},
    subscriptions: [],
    accounts: [
      {
        id: 'debit-main',
        name: `Cuenta Principal (${displayName})`,
        kind: 'debit',
        balance: bal,
        limit: 0,
        dueDay: null,
        dueDate: null,
        usdDebt: 0,
        strategy: 'active',
        frozen: false
      },
      {
        id: 'debit-emergency',
        name: 'Ahorro de Emergencia',
        kind: 'debit',
        balance: 0,
        limit: 0,
        dueDay: null,
        dueDate: null,
        usdDebt: 0,
        strategy: 'active',
        frozen: false
      }
    ],
    transactions: bal > 0
      ? [
          {
            id: `tx-init-${Date.now()}`,
            type: 'income',
            amount: bal,
            date: new Date().toISOString().slice(0, 10),
            desc: 'Saldo de apertura',
            accountId: 'debit-main',
            targetAccountId: null,
            category: 'Otros Ingresos'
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
          : createBlankUserState(userMeta?.displayName || username, userMeta?.initialBalance || 0);
      localStorage.setItem(key, JSON.stringify(fresh));
      return fresh;
    }
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.accounts)) {
      return username === 'pcavero' ? createInitialState() : createBlankUserState();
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
    if (parsed.hideBalance === undefined) parsed.hideBalance = false;
    if (!parsed.categoryBudgets) parsed.categoryBudgets = {};
    if (!Array.isArray(parsed.subscriptions)) parsed.subscriptions = [];
    migratePeruAccounts(parsed, username);
    return parsed;
  } catch {
    return username === 'pcavero' ? createInitialState() : createBlankUserState();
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
  const base = { kind: 'debit', balance: 0, limit: 0, dueDay: null, dueDate: null, usdDebt: 0, strategy: 'active' };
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

export function formatPEN(num) {
  const val = Number(num) || 0;
  return `S/ ${val.toLocaleString('es-PE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

export function maskAmount(formattedStr, hideBalance) {
  return hideBalance ? 'S/ ••••' : formattedStr;
}

export function getMonthlySnapshot(state, yearMonth) {
  const [yStr, mStr] = yearMonth.split('-');
  const y = Number(yStr);
  const m = Number(mStr); // 1-12
  const monthTx = state.transactions.filter((t) => String(t.date).startsWith(yearMonth));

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
  const prevExpenses = state.transactions
    .filter((t) => String(t.date).startsWith(prevYM) && t.type === 'expense')
    .reduce((s, t) => s + t.amount, 0);

  const vsPrevPct =
    prevExpenses > 0 ? Math.round(((expenses - prevExpenses) / prevExpenses) * 100) : null;

  return {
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

function daysUntilDueDay(dueDay, fromDate) {
  if (!dueDay) return 999;
  const today = new Date(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate());
  let candidate = new Date(today.getFullYear(), today.getMonth(), dueDay);
  if (candidate < today) {
    candidate = new Date(today.getFullYear(), today.getMonth() + 1, dueDay);
  }
  return Math.round((candidate - today) / 86400000);
}

export function getMetrics(state) {
  const rate = state.usdRate || USD_RATE_EST;
  const debits = state.accounts.filter((a) => a.kind === 'debit');
  const credits = state.accounts.filter((a) => a.kind === 'credit');

  const mainLiquid = state.accounts
    .filter(isOperating)
    .reduce((s, a) => s + (Number(a.balance) || 0), 0);
  const emergencyFund = state.accounts.find((a) => a.id === 'debit-emergency')?.balance || 0;
  const tipsFund = state.accounts.find((a) => a.id === 'debit-tips')?.balance || 0;
  const totalDebit = debits.reduce((s, a) => s + a.balance, 0);

  const totalDebtPEN = credits.reduce(
    (s, c) => s + c.balance + (c.usdDebt || 0) * rate,
    0
  );

  const now = new Date();
  const todayMid = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const day = todayMid.getDate();
  let daysToPayday = 1;
  if (day < 7) daysToPayday = 7 - day;
  else if (day < 22) daysToPayday = 22 - day;
  else {
    const nextMonth7 = new Date(todayMid.getFullYear(), todayMid.getMonth() + 1, 7);
    daysToPayday = Math.max(1, Math.round((nextMonth7 - todayMid) / 86400000));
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
    netWorth: totalDebit - totalDebtPEN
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
      title: `PRIORIDAD: Liquidar ${names}`,
      detail: `Tienes ${formatPEN(m.mainLiquid)} en liquidez. Cubre ${formatPEN(m.urgentDecDebt)} próximos a vencer y solicita Constancia de No Adeudo.`
    };
  }
  if (liquidateCards.length > 0) {
    const rem = liquidateCards.reduce((s, c) => s + c.balance + (c.usdDebt || 0) * rate, 0);
    return {
      level: 'warn',
      title: 'FASE 2: Proteger Caja y Liquidar Pendientes',
      detail: `Tope diario seguro: ${formatPEN(m.dailySafeCap)}/día. Pendiente en tarjetas por cancelar: ${formatPEN(rem)}.`
    };
  }
  return {
    level: 'accent',
    title: 'TESORERÍA SANEADA: Crecimiento & Emergencia',
    detail: `Deudas de liquidación en cero. Mantén tu tarjeta activa bajo ${formatPEN(m.ioMaxAllowed)} (30%) y acelera tu Fondo de Emergencia.`
  };
}

export function applyTransaction(state, tx, username = 'pcavero') {
  const amount = Number(tx.amount);
  const rate = state.usdRate || USD_RATE_EST;
  const newTx = {
    ...tx,
    id: tx.id || `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    amount
  };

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
  const mozoDays = amount / 100;
  const remainingAfterUrgent = m.freeCashAfterUrgent - amount;
  const activeLiquidationDebt = state.accounts
    .filter((a) => a.kind === 'credit' && a.strategy === 'liquidate')
    .reduce((s, a) => s + a.balance + (a.usdDebt || 0) * (state.usdRate || USD_RATE_EST), 0);

  if (amount <= 0 || Number.isNaN(amount)) return null;

  let verdict = 'APROBADO';
  let cssClass = 'approved';
  let reason = '';

  if (remainingAfterUrgent < 120) {
    verdict = 'RECHAZADO';
    cssClass = 'rejected';
    reason = `Afecta tu efectivo disponible después de pagos próximos y dinero reservado (${formatPEN(m.fixedReserve)}). Te quedaría solo ${formatPEN(Math.max(0, remainingAfterUrgent))} libre.`;
  } else if (activeLiquidationDebt > 0 && amount > m.dailySafeCap * 1.5) {
    verdict = 'ESPERAR 48 HORAS';
    cssClass = 'defer';
    reason = `Aún tienes ${formatPEN(activeLiquidationDebt)} en tarjetas por cerrar. Este gasto supera 1.5x tu límite diario (${formatPEN(m.dailySafeCap)}/día). Espera 48h antes de decidir.`;
  } else {
    verdict = 'APROBADO';
    cssClass = 'approved';
    reason = `No afecta tus pagos ni tu dinero reservado. Te quedan ${formatPEN(remainingAfterUrgent)} libres.`;
  }

  return {
    itemName: itemName || 'Compra consultada',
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
    throw new Error('Falta tu GitHub Personal Access Token (con permiso gist).');
  }

  const headers = {
    Authorization: `Bearer ${token.trim()}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json'
  };

  const fileName = username === 'pcavero' ? 'cfo-tesoreria-data.json' : `cfo-vault-${username}.json`;

  if (direction === 'pull') {
    if (!gistId) throw new Error('Ingresa un Gist ID para descargar tus datos.');
    const res = await fetch(`https://api.github.com/gists/${gistId.trim()}`, { headers });
    if (!res.ok) throw new Error(`Error GitHub (${res.status}): verifica tu Token y Gist ID.`);
    const data = await res.json();
    if (data.files?.['cfo-plasma-users.json']?.content) {
      localStorage.setItem('cfo_plasma_users_v1', data.files['cfo-plasma-users.json'].content);
    }
    const file = data.files?.[fileName] || data.files?.['cfo-tesoreria-data.json'];
    if (!file || !file.content) throw new Error(`El Gist no contiene datos para @${username}.`);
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
    description: 'CFO Personal - Plasma Multi-User Sync Vault',
    public: false,
    files: filesPayload
  });

  const url = gistId
    ? `https://api.github.com/gists/${gistId.trim()}`
    : 'https://api.github.com/gists';
  const method = gistId ? 'PATCH' : 'POST';

  const res = await fetch(url, { method, headers, body });
  if (!res.ok) throw new Error(`Error GitHub (${res.status}): no se pudo sincronizar.`);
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
      category: subData.category || prev.category || 'Servicios / Celular',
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
      category: subData.category || 'Servicios / Celular',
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
    desc: `${sub.name} (Recurrente)`,
    accountId: sub.accountId || 'debit-main',
    targetAccountId: null,
    category: sub.category || 'Servicios / Celular',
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
