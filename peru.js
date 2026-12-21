// Dominio Perú: bancos, billeteras (Yape / Plin), canales y utilidades.
// Los colores identifican visualmente cada marca; no se usan logos.

export const BANKS = {
  scotiabank: { name: 'Scotiabank', short: 'SB', color: '#EC111A' },
  interbank: { name: 'Interbank', short: 'IB', color: '#00A651' },
  bcp: { name: 'BCP', short: 'BCP', color: '#0A3D91' },
  bbva: { name: 'BBVA', short: 'BB', color: '#1464A5' },
  nacion: { name: 'Banco de la Nación', short: 'BN', color: '#B91C1C' },
  otro: { name: 'Otro banco', short: '··', color: '#64748B' }
};

export const WALLETS = {
  yape: { name: 'Yape', color: '#7B2D8E' },
  plin: { name: 'Plin', color: '#00B5C8' }
};

export const CHANNELS = {
  yape: { label: 'Yape', color: '#7B2D8E' },
  plin: { label: 'Plin', color: '#00B5C8' },
  card: { label: 'Tarjeta', color: '#475569' },
  cash: { label: 'Efectivo', color: '#16A34A' },
  transfer: { label: 'Transferencia', color: '#2563EB' },
  deposit: { label: 'Depósito', color: '#0891B2' }
};

export function isOperating(acc) {
  return (
    acc.kind === 'debit' &&
    acc.id !== 'debit-emergency' &&
    acc.id !== 'debit-tips' &&
    acc.pool !== 'emergency' &&
    acc.pool !== 'tips'
  );
}

export function bankMeta(acc) {
  return acc && acc.bank ? BANKS[acc.bank] || BANKS.otro : null;
}

export function accountDisplayName(acc) {
  if (!acc) return '';
  return String(acc.name || '')
    .replace('Tarjeta ', '')
    .replace(' (Sueldo + Grati)', '');
}

// Canales disponibles según la cuenta y el tipo de movimiento.
export function channelOptionsFor(acc, txType) {
  if (!acc) return ['cash'];
  if (acc.kind === 'credit') return ['card'];
  const out = [];
  if (acc.wallet && WALLETS[acc.wallet]) out.push(acc.wallet);
  if (txType === 'income') {
    out.push('deposit', 'transfer', 'cash');
  } else if (txType === 'transfer') {
    out.push('transfer');
  } else {
    out.push('card', 'cash', 'transfer');
  }
  return [...new Set(out)];
}

export function monthPrefix(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

// Totales del mes por billetera (enviado / recibido / cantidad).
export function getWalletStats(state, prefix = monthPrefix()) {
  const stats = {
    yape: { sent: 0, received: 0, count: 0 },
    plin: { sent: 0, received: 0, count: 0 }
  };
  state.transactions.forEach((t) => {
    if (!t.channel || !stats[t.channel]) return;
    if (!String(t.date).startsWith(prefix)) return;
    const s = stats[t.channel];
    if (t.type === 'income') s.received += t.amount;
    else if (t.type === 'expense' || t.type === 'transfer') s.sent += t.amount;
    s.count += 1;
  });
  return stats;
}

// Contactos más frecuentes en Yape y Plin.
export function getFrequentContacts(state, limit = 6) {
  const map = new Map();
  state.transactions.forEach((t) => {
    if (!t.counterparty) return;
    const key = t.counterparty.trim();
    if (!key) return;
    const cur = map.get(key) || { name: key, count: 0, total: 0, channel: t.channel };
    cur.count += 1;
    cur.total += t.amount;
    map.set(key, cur);
  });
  return [...map.values()].sort((a, b) => b.count - a.count || b.total - a.total).slice(0, limit);
}

function toAmount(raw) {
  if (!raw) return 0;
  let s = String(raw).trim();
  if (/^\d{1,3}(\.\d{3})+,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d+,\d{1,2}$/.test(s)) s = s.replace(',', '.');
  else s = s.replace(/,/g, '');
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : 0;
}

// Interpreta texto de notificaciones de Yape / Plin. Es heurístico: el usuario
// siempre revisa y confirma antes de guardar.
export function parseWalletMessage(text) {
  const t = String(text || '').trim();
  if (!t) return null;

  const amountMatch = t.match(/S\/\.?\s*([\d.,]+)/i) || t.match(/(\d+[.,]\d{2})\b/);
  const amount = amountMatch ? toAmount(amountMatch[1]) : 0;
  if (!amount) return null;

  let channel = null;
  if (/yap(e|ea|eo|ó|aron)/i.test(t)) channel = 'yape';
  else if (/plin/i.test(t)) channel = 'plin';

  const isOut = /(yapeaste|plineaste|enviaste|transferiste|pagaste|realizaste)/i.test(t);
  const isIn = /(te\s+(yape|plin|envi|transfiri|deposit)|recibiste|has recibido|te han (yape|plin))/i.test(t);
  const direction = isOut ? 'expense' : isIn ? 'income' : 'expense';

  let counterparty = '';
  if (direction === 'income') {
    const m1 = t.match(/^[¡!\s]*([A-ZÁÉÍÓÚÑ][\wÁÉÍÓÚÑáéíóúñ.]*(?:\s+[A-ZÁÉÍÓÚÑ][\wÁÉÍÓÚÑáéíóúñ.]*){0,2})\s+te\s+/);
    const m2 = t.match(/\bde\s+([A-ZÁÉÍÓÚÑ][\wÁÉÍÓÚÑáéíóúñ.]*(?:\s+[A-ZÁÉÍÓÚÑ][\wÁÉÍÓÚÑáéíóúñ.]*){0,2})/);
    if (m1) counterparty = m1[1].trim();
    else if (m2) counterparty = m2[1].trim();
  } else {
    const m = t.match(/\b(?:a|para)\s+([A-ZÁÉÍÓÚÑ][\wÁÉÍÓÚÑáéíóúñ.]*(?:\s+[A-ZÁÉÍÓÚÑ][\wÁÉÍÓÚÑáéíóúñ.]*){0,2})/);
    if (m) counterparty = m[1].trim();
  }

  return { amount, direction, channel, counterparty };
}
