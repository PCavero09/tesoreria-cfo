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

const VIEW_TITLES = {
  dashboard: 'Dashboard Ejecutivo',
  transactions: 'Movimientos & Flujo',
  cards: 'Tarjetas & Cuentas',
  cfo: 'Plan & Auditor CFO',
  reports: 'Reportes & Configuración'
};

const viewContainer = document.getElementById('viewContainer');
const viewTitle = document.getElementById('viewTitle');
const currentDateLabel = document.getElementById('currentDateLabel');
const toastEl = document.getElementById('toast');

function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  setTimeout(() => toastEl.classList.remove('show'), 2800);
}

function todayISO() {
  const d = new Date();
  const offset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offset).toISOString().slice(0, 10);
}

// ---------- THEME ENGINE (Claro / Oscuro / Sistema) ----------

function resolveTheme(pref) {
  if (pref === 'system') {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  return pref === 'light' ? 'light' : 'dark';
}

function applyTheme(pref, persist = false) {
  const themePref = pref || state.theme || 'dark';
  const resolved = resolveTheme(themePref);
  document.documentElement.setAttribute('data-theme', resolved);

  const meta = document.getElementById('metaThemeColor');
  if (meta) meta.setAttribute('content', resolved === 'light' ? '#f8fafc' : '#0b1120');

  const btn = document.getElementById('themeToggleBtn');
  if (btn) btn.textContent = resolved === 'light' ? '🌙' : '☀️';

  if (persist) {
    state.theme = themePref;
    saveState(state);
  }
}

window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
  if (state.theme === 'system') applyTheme('system', false);
});

// ---------- 60FPS COUNTER INTERPOLATION (Ola-style) ----------

function animateCounters() {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const els = document.querySelectorAll('[data-count-to]');
  els.forEach((el) => {
    const target = Number(el.dataset.countTo) || 0;
    if (reduced) {
      el.textContent = formatPEN(target);
      return;
    }
    const start = 0;
    const duration = 420;
    const t0 = performance.now();
    function frame(now) {
      const p = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = formatPEN(start + (target - start) * eased);
      if (p < 1) requestAnimationFrame(frame);
      else el.textContent = formatPEN(target);
    }
    requestAnimationFrame(frame);
  });
}

function updateHeaderDate() {
  const now = new Date();
  currentDateLabel.textContent = now.toLocaleDateString('es-PE', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
}

function updateSyncStatusUI() {
  const el = document.getElementById('sidebarSyncStatus');
  if (!el) return;
  const { token, gistId, lastSync } = state.syncConfig || {};
  if (token && gistId) {
    const timeStr = lastSync
      ? new Date(lastSync).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })
      : 'Listo';
    el.innerHTML = `<span class="dot online"></span><span>GitHub Sync (${timeStr})</span>`;
  } else {
    el.innerHTML = `<span class="dot offline"></span><span>Local (Configurar Sync)</span>`;
  }
}

function switchView(view) {
  currentView = view;
  viewTitle.textContent = VIEW_TITLES[view] || 'Tesorería Pro';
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
  const h = 175;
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
    <svg viewBox="0 0 ${w} ${h}" class="svg-chart" role="img" aria-label="Proyección de Liquidez">
      <defs>
        <linearGradient id="cfGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#3b82f6" stop-opacity="0.32"/>
          <stop offset="100%" stop-color="#3b82f6" stop-opacity="0.02"/>
        </linearGradient>
      </defs>
      <line x1="${padX}" y1="${h - padY}" x2="${w - padX}" y2="${h - padY}" stroke="var(--chart-grid)" />
      <polygon points="${area}" fill="url(#cfGrad)" />
      <polyline points="${polyline}" fill="none" stroke="var(--primary)" stroke-width="2.6" stroke-linejoin="round" class="chart-line-anim" />
      ${coords
        .map(
          (c) => `
        <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="4.2" fill="var(--accent)" stroke="var(--bg-card)" stroke-width="1.5" />
        <text x="${c.x.toFixed(1)}" y="${(c.y - 9).toFixed(1)}" text-anchor="middle" fill="var(--chart-label)" font-size="9.5" font-family="JetBrains Mono, monospace">S/${Math.round(c.val)}</text>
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
  const colors = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#ec4899'];
  const r = 44;
  const circ = 2 * Math.PI * r;
  let offset = 0;

  const segments = entries.map(([cat, val], idx) => {
    const pct = val / total;
    const dash = pct * circ;
    const seg = `<circle cx="60" cy="60" r="${r}" fill="transparent" stroke="${colors[idx % colors.length]}" stroke-width="16" stroke-dasharray="${dash.toFixed(2)} ${circ.toFixed(2)}" stroke-dashoffset="-${offset.toFixed(2)}" />`;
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
              <span style="width:9px;height:9px;border-radius:3px;background:${s.color};display:inline-block"></span>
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
  const efPct = Math.min(100, (m.emergencyFund / (state.emergencyGoal || 1000)) * 100);

  return `
    <div class="briefing-banner ${briefing.level}">
      <div class="briefing-title">⚡ ${briefing.title}</div>
      <div class="briefing-detail">${briefing.detail}</div>
    </div>

    <section class="kpi-grid">
      <div class="kpi-card">
        <span class="kpi-label">Liquidez Principal</span>
        <span class="kpi-value mono text-accent" data-count-to="${m.mainLiquid}">${formatPEN(m.mainLiquid)}</span>
        <span class="kpi-sub">Libre real: ${formatPEN(m.freeCashAfterUrgent)}</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Deuda Total Tarjetas</span>
        <span class="kpi-value mono text-danger" data-count-to="${m.totalDebtPEN}">${formatPEN(m.totalDebtPEN)}</span>
        <span class="kpi-sub">Urgente Dic: ${formatPEN(m.urgentDecDebt)}</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Tope Diario Seguro</span>
        <span class="kpi-value mono text-primary" data-count-to="${m.dailySafeCap}">${formatPEN(m.dailySafeCap)}</span>
        <span class="kpi-sub">${m.daysToPayday}d al sueldo · Res. fija ${formatPEN(m.fixedReserve)}</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Fondo Emergencia</span>
        <span class="kpi-value mono text-warn" data-count-to="${m.emergencyFund}">${formatPEN(m.emergencyFund)}</span>
        <div class="progress-track" style="margin-top:4px;height:6px">
          <div class="progress-fill" style="width:${efPct}%;background:var(--warn)"></div>
        </div>
        <span class="kpi-sub">Meta: ${formatPEN(state.emergencyGoal)} (${efPct.toFixed(0)}%)</span>
      </div>
    </section>

    <section class="card">
      <div class="card-header">
        <h3 class="card-title">📈 Proyección de Liquidez Net-Zero Deuda (18 Dic – 10 Ene)</h3>
        <span class="badge badge-accent">Incl. Sueldos + Mozo</span>
      </div>
      <div class="chart-wrap">
        ${renderCashFlowChart(m)}
      </div>
    </section>

    <section class="grid-2">
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">🚨 Vencimientos & Plan de Liquidación</h3>
          <span class="badge badge-danger">Cero Mínimos</span>
        </div>
        <div class="list-stack">
          ${
            urgentCards.length === 0
              ? `<p class="kpi-sub">Todas tus tarjetas están en S/ 0.00. Excelente disciplina.</p>`
              : urgentCards
                  .map((c) => {
                    const totalPEN = c.balance + (c.usdDebt || 0) * (state.usdRate || USD_RATE_EST);
                    const badge =
                      c.strategy === 'liquidate'
                        ? `<span class="badge badge-danger">CANCELAR</span>`
                        : `<span class="badge badge-primary">ÚNICA ACTIVA</span>`;
                    return `
                      <div class="tx-row">
                        <div class="tx-left">
                          <div class="tx-icon" style="background:var(--danger-soft)">💳</div>
                          <div class="tx-meta">
                            <div class="tx-desc">${c.name} ${badge}</div>
                            <div class="tx-sub">Vence día ${c.dueDay || '-'} ${c.dueDate ? `(${c.dueDate})` : ''}</div>
                          </div>
                        </div>
                        <div class="tx-right">
                          <div class="tx-amount mono text-danger">${formatPEN(totalPEN)}</div>
                          ${c.usdDebt ? `<div class="tx-sub mono">incl. $${c.usdDebt.toFixed(2)} USD</div>` : ''}
                          <button class="btn btn-sm btn-accent" style="margin-top:4px" data-quick-pay="${c.id}">Pagar</button>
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
          <h3 class="card-title">🛡️ Regla iO (Tope 30% = ${formatPEN(m.ioMaxAllowed)})</h3>
          <span class="badge ${m.ioUtilPct > 30 ? 'badge-danger' : 'badge-accent'}">${m.ioUtilPct.toFixed(0)}% uso</span>
        </div>
        <p class="kpi-sub" style="margin-bottom:10px">
          Saldo iO: <strong class="mono">${formatPEN(m.ioCard ? m.ioCard.balance : 0)}</strong> / Línea ${formatPEN(m.ioCard ? m.ioCard.limit : 900)}.
        </p>
        <div class="progress-track" style="margin-bottom:14px">
          <div class="progress-fill" style="width:${Math.min(100, m.ioUtilPct)}%; background:${m.ioUtilPct > 30 ? 'var(--danger)' : 'var(--accent)'}"></div>
        </div>

        <div class="card-header" style="margin-top:10px">
          <h3 class="card-title">⚡ Auditor Rápido: ¿Puedo comprar?</h3>
        </div>
        <form id="dashAuditForm" class="form-stack">
          <div class="form-row">
            <input type="text" id="auditItemDash" placeholder="Ej. Zapatillas, Cena..." style="background:var(--bg);border:1px solid var(--border);border-radius:10px;padding:9px 12px;color:var(--text)" />
            <input type="number" step="0.01" min="1" id="auditAmountDash" placeholder="Monto S/" required inputmode="decimal" style="background:var(--bg);border:1px solid var(--border);border-radius:10px;padding:9px 12px;color:var(--text)" />
          </div>
          <button type="submit" class="btn btn-primary btn-sm">Auditar Compra (1 día mozo = S/ 100)</button>
        </form>
        <div id="dashAuditResult"></div>
      </div>
    </section>

    <section class="card">
      <div class="card-header">
        <h3 class="card-title">Últimos Movimientos</h3>
        <button class="btn btn-sm btn-ghost" data-goto="transactions">Ver todos</button>
      </div>
      <div class="list-stack">
        ${recentTx.map(renderTxRow).join('')}
      </div>
    </section>
  `;
}

function renderTxRow(tx) {
  const acc = state.accounts.find((a) => a.id === tx.accountId);
  const target = tx.targetAccountId ? state.accounts.find((a) => a.id === tx.targetAccountId) : null;
  const isIncome = tx.type === 'income';
  const isPay = tx.type === 'payment';
  const icon = isIncome ? '💰' : isPay ? '💳' : '🛒';
  const colorClass = isIncome ? 'text-accent' : isPay ? 'text-primary' : 'text-danger';
  const sign = isIncome ? '+' : '-';
  const bg = isIncome
    ? 'var(--accent-soft)'
    : isPay
    ? 'var(--primary-soft)'
    : 'var(--danger-soft)';

  return `
    <div class="tx-row">
      <div class="tx-left">
        <div class="tx-icon" style="background:${bg}">${icon}</div>
        <div class="tx-meta">
          <div class="tx-desc">${tx.desc}</div>
          <div class="tx-sub">${tx.date} · ${tx.category} · ${acc ? acc.name : ''}${target ? ` → ${target.name}` : ''}</div>
        </div>
      </div>
      <div class="tx-right">
        <span class="tx-amount mono ${colorClass}">${sign}${formatPEN(tx.amount)}</span>
        <button class="tx-del" data-del-tx="${tx.id}" title="Eliminar y revertir saldo">✕</button>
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
        <span class="kpi-label">Total Ingresos</span>
        <span class="kpi-value mono text-accent">${formatPEN(totalIn)}</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Total Gastos</span>
        <span class="kpi-value mono text-danger">${formatPEN(totalOut)}</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Pagos a Tarjetas</span>
        <span class="kpi-value mono text-primary">${formatPEN(totalPay)}</span>
      </div>
    </section>

    <section class="card">
      <div class="card-header">
        <h3 class="card-title">Historial Completo (${list.length})</h3>
        <div style="display:flex;gap:8px">
          <input type="search" id="txSearch" placeholder="Buscar..." style="background:var(--bg);border:1px solid var(--border);border-radius:8px;padding:6px 10px;color:var(--text);font-size:0.82rem;width:130px" />
          <button class="btn btn-sm btn-primary" id="txViewAddBtn">+ Agregar</button>
        </div>
      </div>
      <div class="filter-bar">
        <button class="chip ${txFilterType === 'all' ? 'active' : ''}" data-filter-type="all">Todos</button>
        <button class="chip ${txFilterType === 'income' ? 'active' : ''}" data-filter-type="income">Ingresos</button>
        <button class="chip ${txFilterType === 'expense' ? 'active' : ''}" data-filter-type="expense">Gastos</button>
        <button class="chip ${txFilterType === 'payment' ? 'active' : ''}" data-filter-type="payment">Pagos TC</button>
      </div>
      <div class="list-stack" id="txFullList">
        ${list.length ? list.map(renderTxRow).join('') : `<p class="kpi-sub">No hay movimientos en esta vista.</p>`}
      </div>
    </section>
  `;
}

function renderCards() {
  const debits = state.accounts.filter((a) => a.kind === 'debit');
  const credits = state.accounts.filter((a) => a.kind === 'credit');

  return `
    <div class="card-header">
      <h3 class="card-title">Cuentas de Débito & Fondos</h3>
      <button class="btn btn-sm btn-primary" id="addNewCardBtn">+ Nueva Cuenta / Tarjeta</button>
    </div>
    <section class="cards-grid">
      ${debits
        .map(
          (d) => `
          <div class="wallet-card">
            <div class="wallet-card-top">
              <div>
                <span class="badge badge-accent">DÉBITO</span>
                <h4 style="margin-top:6px;font-size:1rem">${d.name}</h4>
              </div>
              <div class="mono text-accent" style="font-size:1.25rem;font-weight:800">${formatPEN(d.balance)}</div>
            </div>
            <div class="wallet-card-actions">
              <button class="btn btn-sm btn-ghost" data-edit-card="${d.id}">Editar Saldo</button>
              ${
                d.id === 'debit-emergency'
                  ? `<button class="btn btn-sm btn-accent" id="quickTransferEF">+ Aportar al Fondo</button>`
                  : ''
              }
            </div>
          </div>
        `
        )
        .join('')}
    </section>

    <div class="card-header" style="margin-top:10px">
      <h3 class="card-title">Tarjetas de Crédito</h3>
    </div>
    <section class="cards-grid">
      ${credits
        .map((c) => {
          const util = c.limit > 0 ? Math.min(100, (c.balance / c.limit) * 100) : 0;
          const badge =
            c.strategy === 'cancelled'
              ? '<span class="badge badge-accent">CANCELADA</span>'
              : c.strategy === 'liquidate'
              ? '<span class="badge badge-danger">EN LIQUIDACIÓN</span>'
              : '<span class="badge badge-primary">ACTIVA (&lt;30%)</span>';
          const skinClass = c.id === 'cc-io' ? 'skin-io' : '';

          return `
            <div class="wallet-card ${c.strategy} ${skinClass}">
              <div class="wallet-card-top">
                <div>
                  ${badge}
                  <h4 style="margin-top:6px;font-size:1rem">${c.name}</h4>
                  <span class="kpi-sub">Línea: ${formatPEN(c.limit)} · Pago día ${c.dueDay || '-'}</span>
                </div>
                <div style="text-align:right">
                  <div class="mono text-danger" style="font-size:1.2rem;font-weight:800">${formatPEN(c.balance)}</div>
                  ${c.usdDebt ? `<div class="kpi-sub mono">+ $${c.usdDebt.toFixed(2)} USD</div>` : ''}
                </div>
              </div>
              <div class="progress-track">
                <div class="progress-fill" style="width:${util}%;background:${util > 30 ? 'var(--danger)' : 'var(--primary)'}"></div>
              </div>
              <div class="wallet-card-actions">
                ${
                  c.strategy !== 'cancelled'
                    ? `<button class="btn btn-sm btn-accent" data-quick-pay="${c.id}">Registrar Pago</button>`
                    : ''
                }
                <button class="btn btn-sm btn-ghost" data-edit-card="${c.id}">Editar</button>
                ${
                  c.strategy === 'liquidate' && c.balance <= 0.01
                    ? `<button class="btn btn-sm btn-primary" data-cancel-card="${c.id}">Marcar Cancelada</button>`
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
  const estMonthlyInterestSaved = 2142 * 0.065;

  return `
    <section class="grid-2">
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">🛡️ Auditoría de Compra Pre-Gasto</h3>
          <span class="badge badge-primary">Protocolo CFO</span>
        </div>
        <p class="kpi-sub" style="margin-bottom:12px">
          Calcula cuántas jornadas completas de mozo (S/ 100/día) te cuesta el gasto y si compromete tu liquidez o iO.
        </p>
        <form id="cfoAuditForm" class="form-stack">
          <label class="field">
            <span>¿Qué quieres comprar?</span>
            <input type="text" id="cfoItem" placeholder="Ej. Audífonos, Salida, Ropa..." required />
          </label>
          <label class="field">
            <span>Monto (S/)</span>
            <input type="number" step="0.01" min="1" id="cfoAmount" placeholder="0.00" required inputmode="decimal" />
          </label>
          <button type="submit" class="btn btn-primary">Emitir Veredicto CFO</button>
        </form>
        <div id="cfoAuditOutput"></div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">💵 Asistente "Hoy Cobré"</h3>
          <span class="badge badge-accent">Regla de Tesorería</span>
        </div>
        <p class="kpi-sub" style="margin-bottom:12px">
          Selecciona qué cobro recibiste hoy para ver la distribución exacta y registrarlo en 1 clic:
        </p>
        <div class="list-stack">
          <button class="btn btn-ghost" data-payday="22">📅 Día 22 — Sueldo 35% (S/ 630.00)</button>
          <button class="btn btn-ghost" data-payday="7">📅 Día 7 — Sueldo 65% (S/ 1,170.00)</button>
          <button class="btn btn-ghost" data-payday="mozo">🍽️ Domingo Mozo — Fin de semana (S/ 200.00)</button>
        </div>
        <div id="paydayOutput" style="margin-top:12px"></div>
      </div>
    </section>

    <section class="card">
      <div class="card-header">
        <h3 class="card-title">📋 Hoja de Ruta & Ahorro TCEA</h3>
        <span class="badge badge-accent">Ahorro est.: ~${formatPEN(estMonthlyInterestSaved)}/mes en intereses</span>
      </div>
      <div class="list-stack">
        <div class="tx-row">
          <div><strong>18–20 Dic:</strong> Pagar Ripley (S/ 553.45) + AMEX (S/ 625.50 + $10.37 USD)</div>
          <span class="badge badge-danger">Llamar y Cancelar</span>
        </div>
        <div class="tx-row">
          <div><strong>22 Dic – 06 Ene:</strong> Vivir dentro del tope (${formatPEN(m.dailySafeCap)}/día) + Sueldo 22/12 (S/ 630) + Mozo (S/ 400)</div>
          <span class="badge badge-warn">Cero Tarjetas</span>
        </div>
        <div class="tx-row">
          <div><strong>07 Ene:</strong> Cobrar 65% (S/ 1,170) → Liquidar CMR (S/ 963.68) + iO (S/ 584.78)</div>
          <span class="badge badge-accent">Cancelar CMR</span>
        </div>
        <div class="tx-row">
          <div><strong>Desde 12 Ene:</strong> Solo tarjeta iO activa (tope 30% = S/ 270/mes, pago total día 7-8)</div>
          <span class="badge badge-primary">Libertad de Deuda</span>
        </div>
      </div>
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
  const themePref = state.theme || 'dark';

  return `
    <section class="grid-2">
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">📊 Gastos por Categoría</h3>
          <button class="btn btn-sm btn-ghost" id="exportCsvBtn">Exportar CSV</button>
        </div>
        ${
          entries.length === 0
            ? `<p class="kpi-sub">Aún no registras egresos. Cuando anotes tus gastos diarios verás el gráfico Donut y desglose aquí.</p>`
            : `${renderDonutChart(entries)}
              <div class="list-stack" style="margin-top:10px">
                ${entries
                  .map(
                    ([cat, val]) => `
                    <div>
                      <div style="display:flex;justify-content:space-between;font-size:0.82rem;margin-bottom:4px">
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

        <hr style="border:none;border-top:1px solid var(--border);margin:16px 0" />
        <h4 style="font-size:0.88rem;margin-bottom:8px">🎨 Apariencia (Tema Visual)</h4>
        <div class="segmented" id="themeSegmented">
          <button type="button" class="seg-btn ${themePref === 'dark' ? 'active' : ''}" data-set-theme="dark">🌙 Oscuro</button>
          <button type="button" class="seg-btn ${themePref === 'light' ? 'active' : ''}" data-set-theme="light">☀️ Claro</button>
          <button type="button" class="seg-btn ${themePref === 'system' ? 'active' : ''}" data-set-theme="system">🖥️ Sistema</button>
        </div>

        <hr style="border:none;border-top:1px solid var(--border);margin:16px 0" />
        <h4 style="font-size:0.88rem;margin-bottom:10px">⚙️ Parámetros de Tesorería CFO</h4>
        <form id="cfoParamsForm" class="form-stack">
          <div class="form-row">
            <label class="field">
              <span>Reserva Gastos Fijos (S/)</span>
              <input type="number" step="10" min="0" id="paramFixed" value="${state.fixedCommitmentsRemaining}" />
            </label>
            <label class="field">
              <span>Meta Fondo Emergencia (S/)</span>
              <input type="number" step="50" min="100" id="paramGoal" value="${state.emergencyGoal}" />
            </label>
          </div>
          <div class="form-row">
            <label class="field">
              <span>Tipo de Cambio USD (S/)</span>
              <input type="number" step="0.01" min="2" id="paramUsd" value="${state.usdRate}" />
            </label>
            <div style="display:flex;align-items:flex-end">
              <button type="submit" class="btn btn-primary btn-sm btn-full">Guardar Parámetros</button>
            </div>
          </div>
        </form>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">☁️ Sincronización Multi-Dispositivo (GitHub Gist)</h3>
          <span class="badge ${token && gistId ? 'badge-accent' : 'badge-warn'}">${token && gistId ? 'Conectado' : 'Local'}</span>
        </div>
        <p class="kpi-sub" style="margin-bottom:10px">
          Sincroniza tu smartphone y desktop en tiempo real con un <strong>Personal Access Token</strong> de GitHub (permiso <code>gist</code>).
        </p>
        <form id="syncForm" class="form-stack">
          <label class="field">
            <span>GitHub Token (permiso: gist)</span>
            <input type="password" id="syncToken" value="${token || ''}" placeholder="ghp_..." />
          </label>
          <label class="field">
            <span>Gist ID (copia este ID a tu celular)</span>
            <input type="text" id="syncGistId" value="${gistId || ''}" placeholder="Se genera al subir por primera vez" />
          </label>
          <div style="display:flex;flex-wrap:wrap;gap:8px">
            <button type="button" class="btn btn-primary btn-sm" id="pushGistBtn">⬆️ Subir a Nube</button>
            <button type="button" class="btn btn-accent btn-sm" id="pullGistBtn">⬇️ Descargar de Nube</button>
          </div>
          ${lastSync ? `<span class="kpi-sub">Última sincronización: ${new Date(lastSync).toLocaleString('es-PE')}</span>` : ''}
        </form>

        <hr style="border:none;border-top:1px solid var(--border);margin:14px 0" />
        <div style="display:flex;flex-wrap:wrap;gap:8px">
          <button class="btn btn-ghost btn-sm" id="exportJsonBtn">💾 Respaldo JSON</button>
          <label class="btn btn-ghost btn-sm" style="cursor:pointer">
            📂 Restaurar JSON
            <input type="file" id="importJsonInput" accept=".json" hidden />
          </label>
          <button class="btn btn-danger btn-sm" id="resetDataBtn">Reiniciar Datos</button>
        </div>
      </div>
    </section>
  `;
}

// ---------- MODALS & ACTIONS ----------

function openTxModal(presetType = 'expense', presetData = {}) {
  currentTxType = presetType;
  const modal = document.getElementById('txModal');
  modal.hidden = false;

  document.querySelectorAll('#txTypeTabs .seg-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.type === currentTxType);
  });

  document.getElementById('txDate').value = presetData.date || todayISO();
  document.getElementById('txAmount').value = presetData.amount || '';
  document.getElementById('txDesc').value = presetData.desc || '';
  refreshTxFormFields(presetData);
}

function refreshTxFormFields(presetData = {}) {
  const accountSel = document.getElementById('txAccount');
  const targetWrap = document.getElementById('txTargetWrap');
  const targetSel = document.getElementById('txTargetAccount');
  const catWrap = document.getElementById('txCategoryWrap');
  const catSel = document.getElementById('txCategory');
  const presetsWrap = document.getElementById('txPresets');
  const alertBox = document.getElementById('txCfoAlert');

  alertBox.hidden = true;

  if (currentTxType === 'payment') {
    targetWrap.hidden = false;
    catWrap.hidden = true;
    document.getElementById('txAccountLabel').textContent = 'Pagar desde (Débito)';
    accountSel.innerHTML = state.accounts
      .filter((a) => a.kind === 'debit')
      .map((a) => `<option value="${a.id}">${a.name} (${formatPEN(a.balance)})</option>`)
      .join('');
    targetSel.innerHTML = state.accounts
      .filter((a) => a.kind === 'credit' && a.strategy !== 'cancelled')
      .map((a) => `<option value="${a.id}">${a.name} (Deuda: ${formatPEN(a.balance)})</option>`)
      .join('');
    if (presetData.targetAccountId) targetSel.value = presetData.targetAccountId;
    presetsWrap.innerHTML = '';
  } else {
    targetWrap.hidden = true;
    catWrap.hidden = false;
    document.getElementById('txAccountLabel').textContent =
      currentTxType === 'income' ? 'Cuenta destino (Débito)' : 'Cuenta / Tarjeta usada';

    const eligibleAccounts =
      currentTxType === 'income'
        ? state.accounts.filter((a) => a.kind === 'debit')
        : state.accounts.filter((a) => a.strategy !== 'cancelled');

    accountSel.innerHTML = eligibleAccounts
      .map((a) => `<option value="${a.id}">${a.name} (${formatPEN(a.balance)})</option>`)
      .join('');
    if (presetData.accountId) accountSel.value = presetData.accountId;

    catSel.innerHTML = CATEGORIES[currentTxType]
      .map((c) => `<option value="${c}">${c}</option>`)
      .join('');
    if (presetData.category) catSel.value = presetData.category;

    if (currentTxType === 'income') {
      presetsWrap.innerHTML = `
        <button type="button" class="chip" data-preset='{"amount":630,"desc":"Sueldo Oficina 35% (Día 22)","cat":"Sueldo Oficina (35% - Día 22)"}'>Sueldo 35% (S/ 630)</button>
        <button type="button" class="chip" data-preset='{"amount":1170,"desc":"Sueldo Oficina 65% (Día 7)","cat":"Sueldo Oficina (65% - Día 7)"}'>Sueldo 65% (S/ 1,170)</button>
        <button type="button" class="chip" data-preset='{"amount":100,"desc":"Jornada Mozo","cat":"Mozo Fin de Semana"}'>Mozo (S/ 100)</button>
        <button type="button" class="chip" data-preset='{"amount":20,"desc":"Propinas Mozo","cat":"Propinas Mozo","acc":"debit-tips"}'>Propina (S/ 20)</button>
      `;
    } else {
      presetsWrap.innerHTML = `
        <button type="button" class="chip" data-preset='{"amount":15,"desc":"Almuerzo / Menú","cat":"Alimentación"}'>Menú (S/ 15)</button>
        <button type="button" class="chip" data-preset='{"amount":6,"desc":"Pasajes","cat":"Transporte / Pasajes"}'>Pasaje (S/ 6)</button>
      `;
    }
  }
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
  document.getElementById('cardBalanceLabel').textContent = isCredit
    ? 'Deuda actual (S/)'
    : 'Saldo actual (S/)';
}

// ---------- RENDER & EVENT WIRING ----------

function render() {
  applyTheme(state.theme, false);
  updateHeaderDate();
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
  document.querySelectorAll('[data-quick-pay]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const card = state.accounts.find((a) => a.id === btn.dataset.quickPay);
      openTxModal('payment', {
        targetAccountId: card.id,
        amount: card.balance,
        desc: `Pago total ${card.name}`
      });
    });
  });

  document.querySelectorAll('[data-del-tx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (confirm('¿Eliminar este movimiento y revertir su impacto en saldo?')) {
        deleteTransaction(state, btn.dataset.delTx);
        showToast('Movimiento eliminado y saldo revertido');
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
      showToast(`Tema cambiado a ${btn.textContent.trim()}`);
      render();
    });
  });

  const dashAudit = document.getElementById('dashAuditForm');
  if (dashAudit) {
    dashAudit.addEventListener('submit', (e) => {
      e.preventDefault();
      const item = document.getElementById('auditItemDash').value;
      const amt = Number(document.getElementById('auditAmountDash').value);
      const res = evaluatePurchase(state, item, amt);
      if (!res) return;
      document.getElementById('dashAuditResult').innerHTML = renderAuditVerdict(res);
    });
  }

  const cfoAudit = document.getElementById('cfoAuditForm');
  if (cfoAudit) {
    cfoAudit.addEventListener('submit', (e) => {
      e.preventDefault();
      const item = document.getElementById('cfoItem').value;
      const amt = Number(document.getElementById('cfoAmount').value);
      const res = evaluatePurchase(state, item, amt);
      if (!res) return;
      document.getElementById('cfoAuditOutput').innerHTML = renderAuditVerdict(res);
    });
  }

  document.querySelectorAll('[data-payday]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.payday;
      const out = document.getElementById('paydayOutput');
      const m = getMetrics(state);
      if (mode === '22') {
        out.innerHTML = `
          <div class="verdict-box approved">
            <strong>Protocolo Cobro Día 22 (S/ 630.00):</strong>
            <ul style="margin:8px 0 0 18px;font-size:0.84rem">
              <li><strong>Fondo de Emergencia:</strong> Separar S/ 100.00 (15.8%).</li>
              <li><strong>Liquidez fija (hasta el día 7):</strong> S/ 530.00 en Débito Principal.</li>
              <li><strong>Tope diario proyectado:</strong> ~${formatPEN((m.freeCashAfterUrgent + 530) / 16)} / día.</li>
            </ul>
            <button class="btn btn-sm btn-accent" style="margin-top:10px" id="regPay22">Registrar S/ 630.00 ahora</button>
          </div>
        `;
        document.getElementById('regPay22').onclick = () =>
          openTxModal('income', {
            amount: 630,
            desc: 'Sueldo Oficina 35% (Día 22)',
            category: 'Sueldo Oficina (35% - Día 22)'
          });
      } else if (mode === '7') {
        out.innerHTML = `
          <div class="verdict-box approved">
            <strong>Protocolo Cobro Día 7 (S/ 1,170.00):</strong>
            <ul style="margin:8px 0 0 18px;font-size:0.84rem">
              <li><strong>Obligación prioritaria:</strong> Pagar el 100% facturado de iO (vence día 12) + liquidar CMR si aún está pendiente.</li>
              <li><strong>Fondo de Emergencia:</strong> Transferir mínimo S/ 150.00.</li>
              <li><strong>Tope diario hasta el 22:</strong> ~S/ 45.00 / día en gastos variables.</li>
            </ul>
            <button class="btn btn-sm btn-accent" style="margin-top:10px" id="regPay7">Registrar S/ 1,170.00 ahora</button>
          </div>
        `;
        document.getElementById('regPay7').onclick = () =>
          openTxModal('income', {
            amount: 1170,
            desc: 'Sueldo Oficina 65% (Día 7)',
            category: 'Sueldo Oficina (65% - Día 7)'
          });
      } else {
        out.innerHTML = `
          <div class="verdict-box approved">
            <strong>Protocolo Domingo Mozo (S/ 200.00 fijos):</strong>
            <ul style="margin:8px 0 0 18px;font-size:0.84rem">
              <li><strong>Débito Principal:</strong> S/ 200.00 directos a caja operativa / amortización de deuda.</li>
              <li><strong>Propinas (~S/ 20/día):</strong> Mantener en micro-colchón fuera del presupuesto fijo.</li>
            </ul>
            <button class="btn btn-sm btn-accent" style="margin-top:10px" id="regPayMozo">Registrar S/ 200.00 Mozo</button>
          </div>
        `;
        document.getElementById('regPayMozo').onclick = () =>
          openTxModal('income', {
            amount: 200,
            desc: 'Mozo Fin de Semana (Sáb + Dom)',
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
        desc: 'Aporte a Fondo de Emergencia',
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
      if (card && confirm(`¿Confirmas que ya tienes tu Constancia de No Adeudo de ${card.name}?`)) {
        card.strategy = 'cancelled';
        card.balance = 0;
        card.usdDebt = 0;
        saveState(state);
        showToast(`${card.name} marcada como CANCELADA`);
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
      showToast('Parámetros CFO actualizados');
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
        showToast('Subiendo datos a GitHub Gist...');
        state = await syncWithGist(state, 'push');
        showToast('¡Sincronizado en la nube!');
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
        showToast('Descargando de GitHub Gist...');
        state = await syncWithGist(state, 'pull');
        showToast('¡Datos actualizados desde la nube!');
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
      const csv = rows.map((r) => r.join(',')).join('\n');
      downloadFile(`cfo-movimientos-${todayISO()}.csv`, csv, 'text/csv');
    };
  }

  const exportJsonBtn = document.getElementById('exportJsonBtn');
  if (exportJsonBtn) {
    exportJsonBtn.onclick = () => {
      downloadFile(
        `cfo-respaldo-${todayISO()}.json`,
        JSON.stringify(state, null, 2),
        'application/json'
      );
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
          showToast('Respaldo restaurado correctamente');
          render();
        } catch (err) {
          alert('Error al importar JSON: ' + err.message);
        }
      };
      reader.readAsText(file);
    };
  }

  const resetDataBtn = document.getElementById('resetDataBtn');
  if (resetDataBtn) {
    resetDataBtn.onclick = () => {
      if (confirm('¿Reiniciar todos los saldos y movimientos a la base inicial del 18/12/2026?')) {
        state = createInitialState();
        saveState(state);
        showToast('Datos reiniciados');
        render();
      }
    };
  }
}

function renderAuditVerdict(res) {
  return `
    <div class="verdict-box ${res.cssClass}">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <strong>VEREDICTO: ${res.verdict}</strong>
        <span class="mono" style="font-size:0.84rem">${res.mozoDays.toFixed(2)} días de mozo</span>
      </div>
      <p style="font-size:0.84rem;margin-top:6px">${res.reason}</p>
      <p class="kpi-sub" style="margin-top:4px">Nuevo tope diario si compras: <strong>${formatPEN(res.newDailyCap)}/día</strong></p>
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

// ---------- GLOBAL EVENT LISTENERS ----------

document.querySelectorAll('.nav-item, .bottom-item').forEach((btn) => {
  btn.addEventListener('click', () => switchView(btn.dataset.view));
});

document.getElementById('desktopAddBtn').onclick = () => openTxModal('expense');
document.getElementById('mobileAddBtn').onclick = () => openTxModal('expense');
document.getElementById('quickIncomeBtn').onclick = () => openTxModal('income');

document.getElementById('themeToggleBtn').onclick = () => {
  const currentResolved = resolveTheme(state.theme);
  const next = currentResolved === 'light' ? 'dark' : 'light';
  applyTheme(next, true);
  showToast(next === 'light' ? '☀️ Tema Claro activado' : '🌙 Tema Oscuro activado');
  if (currentView === 'reports') render();
};

document.getElementById('quickSyncBtn').onclick = async () => {
  if (!state.syncConfig?.token) {
    switchView('reports');
    showToast('Configura tu GitHub Token en Reportes & Sync');
    return;
  }
  try {
    showToast('Sincronizando con GitHub...');
    state = await syncWithGist(state, 'push');
    showToast('Sincronizado con éxito');
    render();
  } catch (err) {
    alert(err.message);
  }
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
    refreshTxFormFields();
  });
});

document.getElementById('txPresets').addEventListener('click', (e) => {
  const chip = e.target.closest('[data-preset]');
  if (!chip) return;
  const p = JSON.parse(chip.dataset.preset);
  document.getElementById('txAmount').value = p.amount;
  document.getElementById('txDesc').value = p.desc;
  if (p.cat) document.getElementById('txCategory').value = p.cat;
  if (p.acc) document.getElementById('txAccount').value = p.acc;
});

document.getElementById('txAccount').addEventListener('change', () => {
  const acc = state.accounts.find((a) => a.id === document.getElementById('txAccount').value);
  const alertBox = document.getElementById('txCfoAlert');
  if (currentTxType === 'expense' && acc && acc.strategy === 'liquidate') {
    alertBox.hidden = false;
    alertBox.textContent = `🚨 ALERTA CFO: ${acc.name} está en proceso de LIQUIDACIÓN y CANCELACIÓN. Prohibido generar nuevos consumos aquí.`;
  } else if (currentTxType === 'expense' && acc && acc.id === 'cc-io') {
    alertBox.hidden = false;
    alertBox.textContent = `⚠️ Regla iO: Tope máximo mensual 30% (S/ 270). Evita crédito revolvente.`;
  } else {
    alertBox.hidden = true;
  }
});

document.getElementById('txForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const tx = {
    type: currentTxType,
    amount: Number(document.getElementById('txAmount').value),
    date: document.getElementById('txDate').value,
    desc: document.getElementById('txDesc').value.trim(),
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
  showToast('Movimiento registrado');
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
  showToast('Cuenta / Tarjeta guardada');
  render();
});

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

render();
