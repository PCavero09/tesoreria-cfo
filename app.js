import {
  CATEGORIES,
  USD_RATE_EST,
  applyTransaction,
  createInitialState,
  deleteTransaction,
  evaluatePurchase,
  formatPEN,
  getCfoBriefing,
  getMetrics,
  loadState,
  saveState,
  syncWithGist
} from './store.js';

let state = loadState();
let currentView = 'dashboard';
let currentTxType = 'expense';
let txFilterType = 'all';
let numpadRaw = '';

const VIEW_TITLES = {
  dashboard: 'Mi Billetera',
  transactions: 'Movimientos',
  cards: 'Tarjetas',
  cfo: 'Auditor CFO',
  reports: 'Ajustes'
};

const SVG = {
  sun: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`,
  moon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`,
  plus: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>`,
  send: `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17L17 7"/><path d="M8 7h9v9"/></svg>`,
  swap: `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M7 10h14l-4-4"/><path d="M17 14H3l4 4"/></svg>`,
  dots: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></svg>`,
  income: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>`,
  expense: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17L17 7"/><path d="M8 7h9v9"/></svg>`,
  card: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M7 10h14l-4-4"/><path d="M17 14H3l4 4"/></svg>`,
  trash: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>`
};

const viewContainer = document.getElementById('viewContainer');
const viewTitle = document.getElementById('viewTitle');
const toastEl = document.getElementById('toast');

function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  setTimeout(() => toastEl.classList.remove('show'), 2500);
}

function todayISO() {
  const d = new Date();
  const offset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offset).toISOString().slice(0, 10);
}

// ---------- THEME ENGINE ----------

function resolveTheme(pref) {
  if (pref === 'system') {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  return pref === 'dark' ? 'dark' : 'light';
}

function applyTheme(pref, persist = false) {
  const themePref = pref || state.theme || 'light';
  const resolved = resolveTheme(themePref);
  document.documentElement.setAttribute('data-theme', resolved);

  const meta = document.getElementById('metaThemeColor');
  if (meta) meta.setAttribute('content', resolved === 'light' ? '#f4f4f7' : '#090a0e');

  const btn = document.getElementById('themeToggleBtn');
  if (btn) btn.innerHTML = resolved === 'light' ? SVG.moon : SVG.sun;

  if (persist) {
    state.theme = themePref;
    saveState(state);
  }
}

window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
  if (state.theme === 'system') applyTheme('system', false);
});

// ---------- 60FPS COUNTER INTERPOLATION ----------

function animateCounters() {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.querySelectorAll('[data-count-to]').forEach((el) => {
    const target = Number(el.dataset.countTo) || 0;
    if (reduced) {
      el.textContent = formatPEN(target);
      return;
    }
    const duration = 420;
    const t0 = performance.now();
    function frame(now) {
      const p = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = formatPEN(target * eased);
      if (p < 1) requestAnimationFrame(frame);
      else el.textContent = formatPEN(target);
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
  viewTitle.textContent = VIEW_TITLES[view] || 'Mi Billetera';
  document.querySelectorAll('.nav-item, .bottom-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === view);
  });
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ---------- SVG CHARTS ----------

function renderCashFlowChart(m) {
  const points = [
    { label: '18 Dic', val: m.mainLiquid },
    { label: '20 Dic', val: Math.max(0, m.mainLiquid - m.urgentDecDebt + 200) },
    { label: '22 Dic', val: Math.max(0, m.mainLiquid - m.urgentDecDebt + 200 + 630) },
    { label: '27 Dic', val: Math.max(0, m.mainLiquid - m.urgentDecDebt + 400 + 630) },
    { label: '03 Ene', val: Math.max(0, m.mainLiquid - m.urgentDecDebt + 600 + 630) },
    { label: '07 Ene', val: Math.max(0, m.mainLiquid - m.urgentDecDebt + 600 + 630 + 1170 - m.janDebt) },
    { label: '10 Ene', val: Math.max(0, m.mainLiquid - m.urgentDecDebt + 800 + 630 + 1170 - m.janDebt) }
  ];

  const w = 620;
  const h = 165;
  const padX = 36;
  const padY = 22;
  const maxVal = Math.max(...points.map((p) => p.val), 2000);
  const stepX = (w - padX * 2) / (points.length - 1);

  const coords = points.map((p, i) => {
    const x = padX + i * stepX;
    const y = h - padY - (p.val / maxVal) * (h - padY * 2);
    return { ...p, x, y };
  });

  const polyline = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const area = `${padX},${h - padY} ${polyline} ${coords[coords.length - 1].x.toFixed(1)},${h - padY}`;

  return `
    <svg viewBox="0 0 ${w} ${h}" class="svg-chart" role="img" aria-label="Proyección">
      <defs>
        <linearGradient id="cfGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#2563eb" stop-opacity="0.22"/>
          <stop offset="100%" stop-color="#2563eb" stop-opacity="0.01"/>
        </linearGradient>
      </defs>
      <line x1="${padX}" y1="${h - padY}" x2="${w - padX}" y2="${h - padY}" stroke="var(--chart-grid)" />
      <polygon points="${area}" fill="url(#cfGrad)" />
      <polyline points="${polyline}" fill="none" stroke="var(--primary)" stroke-width="2.5" stroke-linejoin="round" class="chart-line-anim" />
      ${coords
        .map(
          (c) => `
        <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="4" fill="var(--accent)" stroke="var(--surface-solid)" stroke-width="1.5" />
        <text x="${c.x.toFixed(1)}" y="${(c.y - 9).toFixed(1)}" text-anchor="middle" fill="var(--chart-label)" font-size="9.5" font-weight="600">S/${Math.round(c.val)}</text>
        <text x="${c.x.toFixed(1)}" y="${h - 6}" text-anchor="middle" fill="var(--text-muted)" font-size="9.5">${c.label}</text>
      `
        )
        .join('')}
    </svg>
  `;
}

function renderDonutChart(entries) {
  const total = entries.reduce((s, [, v]) => s + v, 0);
  if (total <= 0) return '';
  const colors = ['#2563eb', '#16a34a', '#d97706', '#dc2626', '#7c3aed', '#0891b2'];
  const r = 44;
  const circ = 2 * Math.PI * r;
  let offset = 0;

  const segments = entries.map(([cat, val], idx) => {
    const pct = val / total;
    const dash = pct * circ;
    const seg = `<circle cx="60" cy="60" r="${r}" fill="transparent" stroke="${colors[idx % colors.length]}" stroke-width="15" stroke-dasharray="${dash.toFixed(2)} ${circ.toFixed(2)}" stroke-dashoffset="-${offset.toFixed(2)}" />`;
    offset += dash;
    return { seg, cat, val, pct, color: colors[idx % colors.length] };
  });

  return `
    <div class="donut-layout">
      <svg width="120" height="120" viewBox="0 0 120 120" style="transform:rotate(-90deg);flex-shrink:0">
        ${segments.map((s) => s.seg).join('')}
      </svg>
      <div class="list-stack" style="flex:1;width:100%">
        ${segments
          .slice(0, 5)
          .map(
            (s) => `
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.8rem">
            <span style="display:flex;align-items:center;gap:6px">
              <span style="width:8px;height:8px;border-radius:3px;background:${s.color};display:inline-block"></span>
              ${s.cat}
            </span>
            <strong class="mono">${(s.pct * 100).toFixed(0)}% · ${formatPEN(s.val)}</strong>
          </div>
        `
          )
          .join('')}
      </div>
    </div>
  `;
}

// ---------- VIEW RENDERERS ----------

function renderDashboard() {
  const m = getMetrics(state);
  const briefing = getCfoBriefing(state);
  const urgentCards = state.accounts.filter(
    (a) => a.kind === 'credit' && a.strategy !== 'cancelled' && a.balance > 0
  );
  const recentTx = state.transactions.slice(0, 5);

  return `
    <!-- Top Horizontal Account Pills (Matching Reference) -->
    <div class="account-pills-row">
      <button class="acc-pill" data-goto="cards">
        <span class="acc-pill-dot" style="background:#16a34a">S/</span>
        <span class="acc-pill-meta">
          <span class="acc-pill-label">PEN · Débito</span>
          <span class="acc-pill-val">${formatPEN(m.mainLiquid)}</span>
        </span>
      </button>
      <button class="acc-pill" data-goto="cards">
        <span class="acc-pill-dot" style="background:#dc2626">TC</span>
        <span class="acc-pill-meta">
          <span class="acc-pill-label">Deuda Total</span>
          <span class="acc-pill-val">${formatPEN(m.totalDebtPEN)}</span>
        </span>
      </button>
      <button class="acc-pill" data-goto="cards">
        <span class="acc-pill-dot" style="background:#d97706">EF</span>
        <span class="acc-pill-meta">
          <span class="acc-pill-label">Emergencia</span>
          <span class="acc-pill-val">${formatPEN(m.emergencyFund)}</span>
        </span>
      </button>
      <button class="acc-pill-add" id="pillAddAccount" aria-label="Nueva tarjeta o cuenta">
        ${SVG.plus}
      </button>
    </div>

    <!-- HERO BALANCE (Huge & Visible) -->
    <section class="hero-balance">
      <span class="hero-label">Liquidez disponible</span>
      <div class="hero-amount" data-count-to="${m.mainLiquid}">${formatPEN(m.mainLiquid)}</div>
      <div class="hero-sub-pills">
        <span class="badge badge-accent">Tope ${formatPEN(m.dailySafeCap)}/día</span>
        <span class="badge ${briefing.level === 'danger' ? 'badge-danger' : 'badge-neutral'}">
          ${m.urgentDecDebt > 0 ? `Urgente Dic: ${formatPEN(m.urgentDecDebt)}` : `Libre: ${formatPEN(m.freeCashAfterUrgent)}`}
        </span>
      </div>
    </section>

    <!-- 4 Quick Action Tiles (Matching Reference: Add, Send, Convert, More) -->
    <section class="quick-actions-grid">
      <button class="qa-tile primary" id="qaAddExpense">
        ${SVG.plus}
        <span>Registrar</span>
      </button>
      <button class="qa-tile" id="qaPayCard">
        ${SVG.send}
        <span>Pagar TC</span>
      </button>
      <button class="qa-tile" id="qaAddIncome">
        ${SVG.swap}
        <span>Cobré</span>
      </button>
      <button class="qa-tile" data-goto="cfo">
        ${SVG.dots}
        <span>Auditar</span>
      </button>
    </section>

    <!-- Transactions List (Frosted Individual Cards) -->
    <section>
      <div class="section-header">
        <h3 class="section-title">Movimientos</h3>
        <button class="pill-link" data-goto="transactions">Ver todos</button>
      </div>
      <div class="list-stack">
        ${recentTx.map(renderTxRow).join('')}
      </div>
    </section>

    <!-- Upcoming Due Cards & Cashflow Projection -->
    <section class="grid-2">
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Vencimientos</h3>
          <span class="badge badge-danger">Cero mínimos</span>
        </div>
        <div class="list-stack">
          ${
            urgentCards.length === 0
              ? `<p class="kpi-sub">Todas tus tarjetas están en S/ 0.00.</p>`
              : urgentCards
                  .map((c) => {
                    const totalPEN = c.balance + (c.usdDebt || 0) * (state.usdRate || USD_RATE_EST);
                    const badge =
                      c.strategy === 'liquidate'
                        ? `<span class="badge badge-danger">Cancelar</span>`
                        : `<span class="badge badge-primary">Activa</span>`;
                    return `
                      <div class="tx-row">
                        <div class="tx-left">
                          <div class="tx-icon" style="background:var(--danger-soft);color:var(--danger)">${SVG.card}</div>
                          <div class="tx-meta">
                            <div class="tx-desc">${c.name.replace('Tarjeta ', '')} ${badge}</div>
                            <div class="tx-sub">Día ${c.dueDay || '-'}</div>
                          </div>
                        </div>
                        <div class="tx-right">
                          <div style="text-align:right">
                            <div class="tx-amount text-danger">${formatPEN(totalPEN)}</div>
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

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Proyección de Caja</h3>
          <span class="badge badge-accent">18 Dic – 10 Ene</span>
        </div>
        <div class="chart-wrap">
          ${renderCashFlowChart(m)}
        </div>
      </div>
    </section>
  `;
}

function renderTxRow(tx) {
  const acc = state.accounts.find((a) => a.id === tx.accountId);
  const target = tx.targetAccountId ? state.accounts.find((a) => a.id === tx.targetAccountId) : null;
  const isIncome = tx.type === 'income';
  const isPay = tx.type === 'payment';
  const icon = isIncome ? SVG.income : isPay ? SVG.card : SVG.expense;
  const colorClass = isIncome ? 'text-accent' : isPay ? 'text-primary' : 'text-danger';
  const sign = isIncome ? '+' : '-';

  return `
    <div class="tx-row">
      <div class="tx-left">
        <div class="tx-icon" style="background:var(--surface-muted);color:var(--text)">${icon}</div>
        <div class="tx-meta">
          <div class="tx-desc">${tx.desc}</div>
          <div class="tx-sub">${tx.date} · ${acc ? acc.name.replace('Tarjeta ', '').replace(' (Sueldo + Grati)', '') : ''}${target ? ` → ${target.name.replace('Tarjeta ', '')}` : ''}</div>
        </div>
      </div>
      <div class="tx-right">
        <span class="tx-amount ${colorClass}">${sign}${formatPEN(tx.amount)}</span>
        <button class="tx-del" data-del-tx="${tx.id}" aria-label="Eliminar">${SVG.trash}</button>
      </div>
    </div>
  `;
}

function getFilteredTransactions(searchQuery = '') {
  return state.transactions.filter((t) => {
    const typeOk = txFilterType === 'all' || t.type === txFilterType;
    const q = searchQuery.toLowerCase();
    const qOk =
      !q ||
      t.desc.toLowerCase().includes(q) ||
      t.category.toLowerCase().includes(q) ||
      t.date.includes(q);
    return typeOk && qOk;
  });
}

function renderTransactions() {
  const totalIn = state.transactions
    .filter((t) => t.type === 'income')
    .reduce((s, t) => s + t.amount, 0);
  const totalOut = state.transactions
    .filter((t) => t.type === 'expense')
    .reduce((s, t) => s + t.amount, 0);
  const totalPay = state.transactions
    .filter((t) => t.type === 'payment')
    .reduce((s, t) => s + t.amount, 0);

  const list = getFilteredTransactions();

  return `
    <section class="kpi-grid" style="grid-template-columns:repeat(3,1fr)">
      <div class="kpi-card">
        <span class="kpi-label">Ingresos</span>
        <span class="kpi-value text-accent" style="font-size:1.15rem">${formatPEN(totalIn)}</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Gastos</span>
        <span class="kpi-value text-danger" style="font-size:1.15rem">${formatPEN(totalOut)}</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Pagos TC</span>
        <span class="kpi-value text-primary" style="font-size:1.15rem">${formatPEN(totalPay)}</span>
      </div>
    </section>

    <section class="card">
      <div class="card-header">
        <h3 class="card-title">Historial (${list.length})</h3>
        <div style="display:flex;gap:8px">
          <input type="search" id="txSearch" placeholder="Buscar" style="min-height:36px;background:var(--surface-strong);border:1px solid var(--border);border-radius:999px;padding:6px 12px;color:var(--text);font-size:0.82rem;width:125px" />
          <button class="btn btn-sm btn-ink" id="txViewAddBtn">+ Nuevo</button>
        </div>
      </div>
      <div class="filter-bar">
        <button class="chip ${txFilterType === 'all' ? 'active' : ''}" data-filter-type="all">Todos</button>
        <button class="chip ${txFilterType === 'income' ? 'active' : ''}" data-filter-type="income">Ingresos</button>
        <button class="chip ${txFilterType === 'expense' ? 'active' : ''}" data-filter-type="expense">Gastos</button>
        <button class="chip ${txFilterType === 'payment' ? 'active' : ''}" data-filter-type="payment">Pagos</button>
      </div>
      <div class="list-stack" id="txFullList">
        ${list.length ? list.map(renderTxRow).join('') : `<p class="kpi-sub">Sin movimientos.</p>`}
      </div>
    </section>
  `;
}

function renderCards() {
  const debits = state.accounts.filter((a) => a.kind === 'debit');
  const credits = state.accounts.filter((a) => a.kind === 'credit');

  return `
    <div class="section-header">
      <h3 class="section-title">Cuentas de Débito</h3>
      <button class="pill-link" id="addNewCardBtn">+ Nueva</button>
    </div>
    <section class="cards-grid">
      ${debits
        .map(
          (d) => `
          <div class="wallet-card">
            <div class="wallet-card-top">
              <div>
                <span class="badge badge-accent">Débito</span>
                <h4 style="margin-top:6px;font-size:0.98rem">${d.name}</h4>
              </div>
              <div class="mono text-accent" style="font-size:1.55rem;font-weight:700">${formatPEN(d.balance)}</div>
            </div>
            <div class="wallet-card-actions">
              <button class="btn btn-sm btn-ghost" data-edit-card="${d.id}">Editar</button>
              ${
                d.id === 'debit-emergency'
                  ? `<button class="btn btn-sm btn-ink" id="quickTransferEF">+ Aportar</button>`
                  : ''
              }
            </div>
          </div>
        `
        )
        .join('')}
    </section>

    <div class="section-header" style="margin-top:8px">
      <h3 class="section-title">Tarjetas de Crédito</h3>
    </div>
    <section class="cards-grid">
      ${credits
        .map((c) => {
          const util = c.limit > 0 ? Math.min(100, (c.balance / c.limit) * 100) : 0;
          const badge =
            c.strategy === 'cancelled'
              ? '<span class="badge badge-accent">Cancelada</span>'
              : c.strategy === 'liquidate'
              ? '<span class="badge badge-danger">Cancelar</span>'
              : '<span class="badge badge-primary">Activa &lt;30%</span>';
          const skinClass = c.id === 'cc-io' ? 'skin-io' : '';

          return `
            <div class="wallet-card ${c.strategy} ${skinClass}">
              <div class="wallet-card-top">
                <div>
                  ${badge}
                  <h4 style="margin-top:6px;font-size:1rem">${c.name}</h4>
                  <span class="kpi-sub">Línea ${formatPEN(c.limit)} · Pago día ${c.dueDay || '-'}</span>
                </div>
                <div style="text-align:right">
                  <div class="mono text-danger" style="font-size:1.55rem;font-weight:700">${formatPEN(c.balance)}</div>
                  ${c.usdDebt ? `<div class="kpi-sub mono">+$${c.usdDebt.toFixed(2)} USD</div>` : ''}
                </div>
              </div>
              <div class="progress-track">
                <div class="progress-fill" style="width:${util}%;background:${util > 30 ? 'var(--danger)' : 'var(--primary)'}"></div>
              </div>
              <div class="wallet-card-actions">
                ${
                  c.strategy !== 'cancelled'
                    ? `<button class="btn btn-sm btn-ink" data-quick-pay="${c.id}">Pagar</button>`
                    : ''
                }
                <button class="btn btn-sm btn-ghost" data-edit-card="${c.id}">Editar</button>
                ${
                  c.strategy === 'liquidate' && c.balance <= 0.01
                    ? `<button class="btn btn-sm btn-accent" data-cancel-card="${c.id}">Cerrar tarjeta</button>`
                    : ''
                }
              </div>
            </div>
          `;
        })
        .join('')}
    </section>
  `;
}

function renderCFO() {
  const m = getMetrics(state);
  const estSaved = 2142 * 0.065;

  return `
    <section class="hero-balance" style="padding-top:4px">
      <span class="hero-label">Tope diario seguro</span>
      <div class="hero-amount" data-count-to="${m.dailySafeCap}">${formatPEN(m.dailySafeCap)}</div>
      <div class="hero-sub-pills">
        <span class="badge badge-neutral">${m.daysToPayday} días al próximo sueldo</span>
        <span class="badge badge-primary">iO: ${m.ioUtilPct.toFixed(0)}% uso (máx 30%)</span>
      </div>
    </section>

    <section class="grid-2">
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">¿Puedo comprar?</h3>
          <span class="badge badge-primary">S/ 100 = 1 día</span>
        </div>
        <form id="cfoAuditForm" class="form-stack">
          <label class="field">
            <span>Producto / Salida</span>
            <input type="text" id="cfoItem" placeholder="Ej. Zapatillas, Cena" required />
          </label>
          <label class="field">
            <span>Monto (S/)</span>
            <input type="number" step="0.01" min="1" id="cfoAmount" placeholder="0.00" required inputmode="decimal" />
          </label>
          <button type="submit" class="btn btn-ink">Evaluar compra</button>
        </form>
        <div id="cfoAuditOutput"></div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Hoy Cobré</h3>
          <span class="badge badge-accent">Regla 35 / 65</span>
        </div>
        <div class="list-stack">
          <button class="btn btn-ghost" data-payday="22">Día 22 · Sueldo 35% (S/ 630)</button>
          <button class="btn btn-ghost" data-payday="7">Día 7 · Sueldo 65% (S/ 1,170)</button>
          <button class="btn btn-ghost" data-payday="mozo">Mozo · Fin de semana (S/ 200)</button>
        </div>
        <div id="paydayOutput" style="margin-top:10px"></div>
      </div>
    </section>

    <section class="card">
      <div class="card-header">
        <h3 class="card-title">Plan de Liquidación</h3>
        <span class="badge badge-accent">Ahorro ~${formatPEN(estSaved)}/mes</span>
      </div>
      <div class="list-stack">
        <div class="tx-row">
          <div><strong>18–20 Dic</strong> · Ripley + AMEX</div>
          <span class="badge badge-danger">Cancelar</span>
        </div>
        <div class="tx-row">
          <div><strong>22 Dic – 06 Ene</strong> · Tope ${formatPEN(m.dailySafeCap)}/día</div>
          <span class="badge badge-warn">Sin TC</span>
        </div>
        <div class="tx-row">
          <div><strong>07 Ene</strong> · Liquidar CMR + iO</div>
          <span class="badge badge-accent">Cancelar CMR</span>
        </div>
      </div>
      <details class="apple-disclosure">
        <summary>Ver protocolo bancario de cancelación</summary>
        <p class="kpi-sub" style="margin-top:8px">
          Paga el total, espera 48h, solicita "Liquidación total para cancelación", rechaza retenciones y guarda tu Constancia de No Adeudo.
        </p>
      </details>
    </section>
  `;
}

function renderReports() {
  const byCat = {};
  state.transactions
    .filter((t) => t.type === 'expense')
    .forEach((t) => {
      byCat[t.category] = (byCat[t.category] || 0) + t.amount;
    });
  const entries = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  const maxVal = entries.length ? entries[0][1] : 1;

  const { token, gistId, lastSync } = state.syncConfig || {};
  const themePref = state.theme || 'light';

  return `
    <section class="grid-2">
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Apariencia</h3>
        </div>
        <div class="segmented" id="themeSegmented">
          <button type="button" class="seg-btn ${themePref === 'light' ? 'active' : ''}" data-set-theme="light">Claro</button>
          <button type="button" class="seg-btn ${themePref === 'dark' ? 'active' : ''}" data-set-theme="dark">Oscuro</button>
          <button type="button" class="seg-btn ${themePref === 'system' ? 'active' : ''}" data-set-theme="system">Auto</button>
        </div>

        <hr style="border:none;border-top:1px solid var(--border);margin:16px 0" />
        <div class="card-header">
          <h3 class="card-title">Gastos por Categoría</h3>
          <button class="btn btn-sm btn-ghost" id="exportCsvBtn">CSV</button>
        </div>
        ${
          entries.length === 0
            ? `<p class="kpi-sub">Sin egresos registrados.</p>`
            : `${renderDonutChart(entries)}
              <div class="list-stack" style="margin-top:8px">
                ${entries
                  .map(
                    ([cat, val]) => `
                    <div>
                      <div style="display:flex;justify-content:space-between;font-size:0.8rem;margin-bottom:4px">
                        <span>${cat}</span>
                        <strong class="mono">${formatPEN(val)}</strong>
                      </div>
                      <div class="progress-track">
                        <div class="progress-fill" style="width:${(val / maxVal) * 100}%;background:var(--primary)"></div>
                      </div>
                    </div>
                  `
                  )
                  .join('')}
              </div>`
        }
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Parámetros</h3>
        </div>
        <form id="cfoParamsForm" class="form-stack">
          <div class="form-row">
            <label class="field">
              <span>Reserva Fija (S/)</span>
              <input type="number" step="10" min="0" id="paramFixed" value="${state.fixedCommitmentsRemaining}" />
            </label>
            <label class="field">
              <span>Meta Emergencia (S/)</span>
              <input type="number" step="50" min="100" id="paramGoal" value="${state.emergencyGoal}" />
            </label>
          </div>
          <div class="form-row">
            <label class="field">
              <span>Tipo Cambio USD</span>
              <input type="number" step="0.01" min="2" id="paramUsd" value="${state.usdRate}" />
            </label>
            <div style="display:flex;align-items:flex-end">
              <button type="submit" class="btn btn-ink btn-sm btn-full">Guardar</button>
            </div>
          </div>
        </form>

        <hr style="border:none;border-top:1px solid var(--border);margin:16px 0" />
        <div class="card-header">
          <h3 class="card-title">Sincronización GitHub</h3>
          <span class="badge ${token && gistId ? 'badge-accent' : 'badge-warn'}">${token && gistId ? 'Conectado' : 'Local'}</span>
        </div>
        <form id="syncForm" class="form-stack">
          <label class="field">
            <span>Token (gist)</span>
            <input type="password" id="syncToken" value="${token || ''}" placeholder="ghp_..." />
          </label>
          <label class="field">
            <span>Gist ID</span>
            <input type="text" id="syncGistId" value="${gistId || ''}" placeholder="Auto al subir" />
          </label>
          <div style="display:flex;flex-wrap:wrap;gap:8px">
            <button type="button" class="btn btn-ink btn-sm" id="pushGistBtn">Subir</button>
            <button type="button" class="btn btn-accent btn-sm" id="pullGistBtn">Descargar</button>
          </div>
          ${lastSync ? `<span class="kpi-sub">Sync: ${new Date(lastSync).toLocaleTimeString('es-PE')}</span>` : ''}
        </form>

        <hr style="border:none;border-top:1px solid var(--border);margin:16px 0" />
        <div style="display:flex;flex-wrap:wrap;gap:8px">
          <button class="btn btn-ghost btn-sm" id="exportJsonBtn">Respaldo JSON</button>
          <label class="btn btn-ghost btn-sm" style="cursor:pointer">
            Restaurar
            <input type="file" id="importJsonInput" accept=".json" hidden />
          </label>
          <button class="btn btn-danger btn-sm" id="resetDataBtn">Reiniciar</button>
        </div>
      </div>
    </section>
  `;
}

// ---------- TACTILE NUMPAD & SHEET MODAL ----------

function setNumpadValue(valStr) {
  numpadRaw = valStr;
  const num = Number(numpadRaw) || 0;
  document.getElementById('txAmount').value = num > 0 ? num.toFixed(2) : '';
  document.getElementById('numpadDisplay').textContent =
    numpadRaw === '' ? '0.00' : numpadRaw;

  const pill = document.getElementById('txRatePill');
  if (currentTxType === 'expense') {
    const days = num / 100;
    pill.textContent =
      num > 0 ? `Equivale a ${days.toFixed(2)} días de mozo` : '1 día mozo = S/ 100.00';
  } else if (currentTxType === 'payment') {
    pill.textContent = `1 USD = S/ ${(state.usdRate || USD_RATE_EST).toFixed(2)} · Sin comisión`;
  } else {
    pill.textContent = 'Regla CFO: 35% día 22 · 65% día 7';
  }
}

function handleNumpadKey(key) {
  if (key === 'back') {
    setNumpadValue(numpadRaw.slice(0, -1));
    return;
  }
  if (key === '.') {
    if (numpadRaw.includes('.')) return;
    setNumpadValue(numpadRaw === '' ? '0.' : numpadRaw + '.');
    return;
  }
  // Max 2 decimal places and reasonable length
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
    hint.textContent = `${acc.kind === 'credit' ? 'Deuda' : 'Balance'}: ${formatPEN(acc.balance)}`;
  }

  const alertBox = document.getElementById('txCfoAlert');
  if (currentTxType === 'expense' && acc && acc.strategy === 'liquidate') {
    alertBox.hidden = false;
    alertBox.textContent = `${acc.name}: prohibido usar (en cancelación).`;
  } else if (currentTxType === 'expense' && acc && acc.id === 'cc-io') {
    alertBox.hidden = false;
    alertBox.textContent = `iO: mantener bajo S/ 270 (30%).`;
  } else {
    alertBox.hidden = true;
  }
}

function openTxModal(presetType = 'expense', presetData = {}) {
  currentTxType = presetType;
  const modal = document.getElementById('txModal');
  modal.hidden = false;

  const titles = {
    expense: 'Registrar gasto',
    income: 'Registrar ingreso',
    payment: 'Entre cuentas · Pago TC'
  };
  document.getElementById('txModalTitle').textContent = titles[currentTxType] || 'Registrar';

  document.querySelectorAll('#txTypeTabs .seg-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.type === currentTxType);
  });

  document.getElementById('txDate').value = presetData.date || todayISO();
  document.getElementById('txDesc').value = presetData.desc || '';
  setNumpadValue(presetData.amount ? String(presetData.amount) : '');
  refreshTxFormFields(presetData);
}

function refreshTxFormFields(presetData = {}) {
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
      .map((a) => `<option value="${a.id}">${a.name.replace('Tarjeta ', '')} (${formatPEN(a.balance)})</option>`)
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
      .map((a) => `<option value="${a.id}">${a.name.replace('Tarjeta ', '').replace(' (Sueldo + Grati)', '')}</option>`)
      .join('');
    if (presetData.accountId) accountSel.value = presetData.accountId;

    catSel.innerHTML = CATEGORIES[currentTxType]
      .map((c) => `<option value="${c}">${c}</option>`)
      .join('');
    if (presetData.category) catSel.value = presetData.category;

    if (currentTxType === 'income') {
      presetsWrap.innerHTML = `
        <button type="button" class="chip" data-preset='{"amount":630,"desc":"Sueldo 35%","cat":"Sueldo Oficina (35% - Día 22)"}'>Sueldo 35% (630)</button>
        <button type="button" class="chip" data-preset='{"amount":1170,"desc":"Sueldo 65%","cat":"Sueldo Oficina (65% - Día 7)"}'>Sueldo 65% (1,170)</button>
        <button type="button" class="chip" data-preset='{"amount":100,"desc":"Mozo","cat":"Mozo Fin de Semana"}'>Mozo (100)</button>
        <button type="button" class="chip" data-preset='{"amount":20,"desc":"Propina","cat":"Propinas Mozo","acc":"debit-tips"}'>Propina (20)</button>
      `;
    } else {
      presetsWrap.innerHTML = `
        <button type="button" class="chip" data-preset='{"amount":15,"desc":"Menú","cat":"Alimentación"}'>Menú S/15</button>
        <button type="button" class="chip" data-preset='{"amount":6,"desc":"Pasaje","cat":"Transporte / Pasajes"}'>Pasaje S/6</button>
      `;
    }
  }
  updateAccountHint();
}

function openCardModal(cardId = null) {
  const modal = document.getElementById('cardModal');
  modal.hidden = false;
  const card = cardId ? state.accounts.find((a) => a.id === cardId) : null;

  document.getElementById('cardId').value = card ? card.id : '';
  document.getElementById('cardName').value = card ? card.name : '';
  document.getElementById('cardKind').value = card ? card.kind : 'credit';
  document.getElementById('cardBalance').value = card ? card.balance : 0;
  document.getElementById('cardLimit').value = card ? card.limit : 0;
  document.getElementById('cardDueDay').value = card?.dueDay || 12;
  document.getElementById('cardUsdDebt').value = card?.usdDebt || 0;
  document.getElementById('cardStrategy').value = card?.strategy || 'active';
  toggleCardFields();
}

function toggleCardFields() {
  const isCredit = document.getElementById('cardKind').value === 'credit';
  document.getElementById('cardLimitWrap').hidden = !isCredit;
  document.getElementById('cardCreditExtras').hidden = !isCredit;
  document.getElementById('cardStatusWrap').hidden = !isCredit;
  document.getElementById('cardBalanceLabel').textContent = isCredit ? 'Deuda (S/)' : 'Saldo (S/)';
}

// ---------- RENDER & EVENTS ----------

function render() {
  applyTheme(state.theme, false);
  updateSyncStatusUI();

  if (currentView === 'dashboard') viewContainer.innerHTML = renderDashboard();
  else if (currentView === 'transactions') viewContainer.innerHTML = renderTransactions();
  else if (currentView === 'cards') viewContainer.innerHTML = renderCards();
  else if (currentView === 'cfo') viewContainer.innerHTML = renderCFO();
  else if (currentView === 'reports') viewContainer.innerHTML = renderReports();

  animateCounters();
  bindViewEvents();
}

function bindViewEvents() {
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
      openTxModal('payment', {
        targetAccountId: card.id,
        amount: card.balance,
        desc: `Pago ${card.name.replace('Tarjeta ', '')}`
      });
    });
  });

  document.querySelectorAll('[data-del-tx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (confirm('¿Eliminar movimiento y revertir saldo?')) {
        deleteTransaction(state, btn.dataset.delTx);
        showToast('Eliminado');
        render();
      }
    });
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

  const cfoAudit = document.getElementById('cfoAuditForm');
  if (cfoAudit) {
    cfoAudit.addEventListener('submit', (e) => {
      e.preventDefault();
      const item = document.getElementById('cfoItem').value;
      const amt = Number(document.getElementById('cfoAmount').value);
      const res = evaluatePurchase(state, item, amt);
      if (res) document.getElementById('cfoAuditOutput').innerHTML = renderAuditVerdict(res);
    });
  }

  document.querySelectorAll('[data-payday]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.payday;
      const out = document.getElementById('paydayOutput');
      if (mode === '22') {
        out.innerHTML = `
          <div class="verdict-box approved">
            <strong>Día 22 · S/ 630</strong>
            <p class="kpi-sub" style="margin-top:4px">Separar S/ 100 a Emergencia · S/ 530 a caja fija.</p>
            <button class="btn btn-sm btn-ink" style="margin-top:8px" id="regPay22">Registrar</button>
          </div>`;
        document.getElementById('regPay22').onclick = () =>
          openTxModal('income', {
            amount: 630,
            desc: 'Sueldo 35%',
            category: 'Sueldo Oficina (35% - Día 22)'
          });
      } else if (mode === '7') {
        out.innerHTML = `
          <div class="verdict-box approved">
            <strong>Día 7 · S/ 1,170</strong>
            <p class="kpi-sub" style="margin-top:4px">Pagar iO al 100% + separar S/ 150 a Emergencia.</p>
            <button class="btn btn-sm btn-ink" style="margin-top:8px" id="regPay7">Registrar</button>
          </div>`;
        document.getElementById('regPay7').onclick = () =>
          openTxModal('income', {
            amount: 1170,
            desc: 'Sueldo 65%',
            category: 'Sueldo Oficina (65% - Día 7)'
          });
      } else {
        out.innerHTML = `
          <div class="verdict-box approved">
            <strong>Mozo · S/ 200</strong>
            <p class="kpi-sub" style="margin-top:4px">Directo a Débito Principal. Propinas al colchón.</p>
            <button class="btn btn-sm btn-ink" style="margin-top:8px" id="regPayMozo">Registrar</button>
          </div>`;
        document.getElementById('regPayMozo').onclick = () =>
          openTxModal('income', {
            amount: 200,
            desc: 'Mozo Fin de Semana',
            category: 'Mozo Fin de Semana'
          });
      }
    });
  });

  document.querySelectorAll('[data-filter-type]').forEach((chip) => {
    chip.onclick = () => {
      txFilterType = chip.dataset.filterType;
      render();
    };
  });

  const txSearch = document.getElementById('txSearch');
  if (txSearch) {
    txSearch.addEventListener('input', (e) => {
      const list = getFilteredTransactions(e.target.value);
      document.getElementById('txFullList').innerHTML = list.length
        ? list.map(renderTxRow).join('')
        : `<p class="kpi-sub">Sin coincidencias.</p>`;
    });
  }

  const txViewAddBtn = document.getElementById('txViewAddBtn');
  if (txViewAddBtn) txViewAddBtn.onclick = () => openTxModal('expense');

  const addNewCardBtn = document.getElementById('addNewCardBtn');
  if (addNewCardBtn) addNewCardBtn.onclick = () => openCardModal(null);

  const quickTransferEF = document.getElementById('quickTransferEF');
  if (quickTransferEF) {
    quickTransferEF.onclick = () =>
      openTxModal('income', {
        amount: 100,
        desc: 'Aporte Emergencia',
        accountId: 'debit-emergency',
        category: 'Otros Ingresos'
      });
  }

  document.querySelectorAll('[data-edit-card]').forEach((b) => {
    b.onclick = () => openCardModal(b.dataset.editCard);
  });

  document.querySelectorAll('[data-cancel-card]').forEach((b) => {
    b.onclick = () => {
      const card = state.accounts.find((a) => a.id === b.dataset.cancelCard);
      if (card && confirm(`¿Marcar ${card.name} como cancelada?`)) {
        card.strategy = 'cancelled';
        card.balance = 0;
        card.usdDebt = 0;
        saveState(state);
        showToast(`${card.name} cancelada`);
        render();
      }
    };
  });

  const cfoParamsForm = document.getElementById('cfoParamsForm');
  if (cfoParamsForm) {
    cfoParamsForm.onsubmit = (e) => {
      e.preventDefault();
      state.fixedCommitmentsRemaining = Number(document.getElementById('paramFixed').value) || 0;
      state.emergencyGoal = Number(document.getElementById('paramGoal').value) || 1000;
      state.usdRate = Number(document.getElementById('paramUsd').value) || USD_RATE_EST;
      saveState(state);
      showToast('Guardado');
      render();
    };
  }

  const pushBtn = document.getElementById('pushGistBtn');
  if (pushBtn) {
    pushBtn.onclick = async () => {
      try {
        state.syncConfig.token = document.getElementById('syncToken').value.trim();
        state.syncConfig.gistId = document.getElementById('syncGistId').value.trim();
        saveState(state);
        showToast('Subiendo...');
        state = await syncWithGist(state, 'push');
        showToast('Sincronizado');
        render();
      } catch (err) {
        alert(err.message);
      }
    };
  }

  const pullBtn = document.getElementById('pullGistBtn');
  if (pullBtn) {
    pullBtn.onclick = async () => {
      try {
        state.syncConfig.token = document.getElementById('syncToken').value.trim();
        state.syncConfig.gistId = document.getElementById('syncGistId').value.trim();
        showToast('Descargando...');
        state = await syncWithGist(state, 'pull');
        showToast('Actualizado');
        render();
      } catch (err) {
        alert(err.message);
      }
    };
  }

  const exportCsvBtn = document.getElementById('exportCsvBtn');
  if (exportCsvBtn) {
    exportCsvBtn.onclick = () => {
      const rows = [['Fecha', 'Tipo', 'Monto', 'Descripcion', 'Categoria', 'Cuenta']];
      state.transactions.forEach((t) => {
        const acc = state.accounts.find((a) => a.id === t.accountId)?.name || '';
        rows.push([t.date, t.type, t.amount, `"${t.desc}"`, `"${t.category}"`, `"${acc}"`]);
      });
      downloadFile(`tesoreria-${todayISO()}.csv`, rows.map((r) => r.join(',')).join('\n'), 'text/csv');
    };
  }

  const exportJsonBtn = document.getElementById('exportJsonBtn');
  if (exportJsonBtn) {
    exportJsonBtn.onclick = () => {
      downloadFile(`tesoreria-${todayISO()}.json`, JSON.stringify(state, null, 2), 'application/json');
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
          saveState(state);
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
      if (confirm('¿Reiniciar a la base inicial?')) {
        state = createInitialState();
        saveState(state);
        showToast('Reiniciado');
        render();
      }
    };
  }
}

function renderAuditVerdict(res) {
  return `
    <div class="verdict-box ${res.cssClass}">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <strong>${res.verdict}</strong>
        <span class="mono" style="font-size:0.82rem">${res.mozoDays.toFixed(1)}d mozo</span>
      </div>
      <p class="kpi-sub" style="margin-top:4px">${res.reason}</p>
      <p class="kpi-sub" style="margin-top:4px">Nuevo tope: <strong>${formatPEN(res.newDailyCap)}/día</strong></p>
    </div>
  `;
}

function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

// ---------- GLOBAL EVENTS ----------

document.querySelectorAll('.nav-item, .bottom-item').forEach((btn) => {
  btn.addEventListener('click', () => switchView(btn.dataset.view));
});

const desktopAddBtn = document.getElementById('desktopAddBtn');
if (desktopAddBtn) desktopAddBtn.onclick = () => openTxModal('expense');

const profileCfoBtn = document.getElementById('profileCfoBtn');
if (profileCfoBtn) profileCfoBtn.onclick = () => switchView('cfo');

const settingsShortcutBtn = document.getElementById('settingsShortcutBtn');
if (settingsShortcutBtn) settingsShortcutBtn.onclick = () => switchView('reports');

document.getElementById('themeToggleBtn').onclick = () => {
  const next = resolveTheme(state.theme) === 'light' ? 'dark' : 'light';
  applyTheme(next, true);
  showToast(next === 'light' ? 'Tema Claro' : 'Tema Oscuro');
  if (currentView === 'reports') render();
};

document.querySelectorAll('[data-close-modal]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.getElementById(btn.dataset.closeModal).hidden = true;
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

document.getElementById('numpad').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-key]');
  if (!btn) return;
  handleNumpadKey(btn.dataset.key);
});

// Desktop keyboard support for tactile numpad when txModal is open and not typing in text input
document.addEventListener('keydown', (e) => {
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
  } else if (e.key === 'Escape') {
    modal.hidden = true;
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

document.getElementById('txAccount').addEventListener('change', updateAccountHint);

document.getElementById('txForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const amount = Number(document.getElementById('txAmount').value);
  if (!amount || amount <= 0) {
    showToast('Ingresa un monto mayor a S/ 0.00');
    return;
  }
  const tx = {
    type: currentTxType,
    amount,
    date: document.getElementById('txDate').value || todayISO(),
    desc:
      document.getElementById('txDesc').value.trim() ||
      (currentTxType === 'payment'
        ? 'Pago tarjeta'
        : document.getElementById('txCategory').value || 'Movimiento'),
    accountId: document.getElementById('txAccount').value,
    targetAccountId:
      currentTxType === 'payment' ? document.getElementById('txTargetAccount').value : null,
    category:
      currentTxType === 'payment'
        ? 'Pago Tarjeta de Crédito'
        : document.getElementById('txCategory').value
  };
  applyTransaction(state, tx);
  document.getElementById('txModal').hidden = true;
  showToast('Movimiento guardado');
  render();
});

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
    strategy: isCredit ? document.getElementById('cardStrategy').value : 'active'
  };

  const idx = state.accounts.findIndex((a) => a.id === data.id);
  if (idx >= 0) state.accounts[idx] = { ...state.accounts[idx], ...data };
  else state.accounts.push(data);

  saveState(state);
  document.getElementById('cardModal').hidden = true;
  showToast('Guardado');
  render();
});

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

render();
