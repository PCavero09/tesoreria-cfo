const USERS_KEY = 'cfo_plasma_users_v1';
const SESSION_KEY = 'cfo_plasma_session_v1';
const SALT = 'plasma_cfo_peru_2026_v1';
const AUTH_VERSION = 2;
const PCAVERO_PASSWORD_HASH = '99206829ab7189897844a556f5e942d5c7a87043daa4c251fdb96b1f470dbd8c';
const OLD_DEFAULT_HASH = '0a8152b5f8958bfea1dc3f9ec2f2eaee0e0418a6c19635a1e70bdbfc93e7d73f';

let inMemorySession = null;

function clearStoredSession() {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore storage errors
  }
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore storage errors
  }
}

// Deterministic SHA-256 hash using Web Crypto API (with fallback if non-secure context)
export async function hashSecret(secret) {
  const raw = `${SALT}::${String(secret)}`;
  if (window.crypto && window.crypto.subtle) {
    const buf = new TextEncoder().encode(raw);
    const digest = await window.crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback simple hash for file:// non-secure contexts
  let h = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv_${(h >>> 0).toString(16)}`;
}

export async function ensureUsersInitialized() {
  try {
    const raw = localStorage.getItem(USERS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const pcavero = parsed.find((u) => u && u.username === 'pcavero');
        if (
          pcavero &&
          pcavero.authVersion !== AUTH_VERSION &&
          (pcavero.isDefaultSecret === true || pcavero.passwordHash === OLD_DEFAULT_HASH)
        ) {
          pcavero.passwordHash = PCAVERO_PASSWORD_HASH;
          pcavero.isDefaultSecret = false;
          pcavero.authVersion = AUTH_VERSION;
          saveUsers(parsed);
        }
        return parsed;
      }
    }
  } catch {
    // re-init below
  }

  const initialUsers = [
    {
      username: 'pcavero',
      displayName: 'Paolo Cavero',
      role: 'admin',
      passwordHash: PCAVERO_PASSWORD_HASH,
      isDefaultSecret: false,
      authVersion: AUTH_VERSION,
      currency: 'PEN',
      active: true,
      createdAt: new Date().toISOString()
    }
  ];
  saveUsers(initialUsers);
  return initialUsers;
}

export function getUsers() {
  try {
    return JSON.parse(localStorage.getItem(USERS_KEY) || '[]');
  } catch {
    return [];
  }
}

export function saveUsers(users) {
  localStorage.setItem(USERS_KEY, JSON.stringify(users));
}

export function getCurrentSession() {
  clearStoredSession();
  return null;
}

export async function loginUser(usernameInput, secretInput) {
  const cleanUser = String(usernameInput || '')
    .trim()
    .toLowerCase()
    .replace(/^@/, '');
  const users = await ensureUsersInitialized();
  const user = users.find((u) => u.username === cleanUser);
  if (!user) {
    return { ok: false, error: 'Usuario no existe' };
  }
  if (user.active === false) {
    return { ok: false, error: 'Cuenta bloqueada' };
  }
  const candidateHash = await hashSecret(secretInput);
  if (candidateHash !== user.passwordHash) {
    return { ok: false, error: 'Clave incorrecta' };
  }

  const session = {
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    loggedAt: new Date().toISOString()
  };
  clearStoredSession();
  inMemorySession = session;
  return { ok: true, user: session };
}

export function normalizeUsername(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^@/, '')
    .replace(/[^a-z0-9_.-]/g, '');
}

export function isUsernameAvailable(raw) {
  const clean = normalizeUsername(raw);
  if (clean.length < 3) return { clean, valid: false, available: false, reason: 'Mín. 3 caracteres' };
  const users = getUsers();
  const exists = users.some((u) => u.username === clean);
  return {
    clean,
    valid: true,
    available: !exists,
    reason: exists ? 'En uso' : 'Disponible'
  };
}

export async function registerUser({ username, displayName, secret, currency = 'PEN', initialBalance = 0 }) {
  const clean = normalizeUsername(username);
  if (clean.length < 3) {
    return { ok: false, error: 'Usuario: mín. 3 caracteres.' };
  }
  const cleanName = String(displayName || '').trim();
  if (cleanName.length < 2) {
    return { ok: false, error: 'Escribe tu nombre.' };
  }
  if (!secret || String(secret).length < 4) {
    return { ok: false, error: 'Clave: mín. 4 caracteres.' };
  }

  const users = await ensureUsersInitialized();
  if (users.some((u) => u.username === clean)) {
    return { ok: false, error: `@${clean} ya existe.` };
  }

  const passwordHash = await hashSecret(secret);
  const newUser = {
    username: clean,
    displayName: cleanName,
    role: 'user',
    passwordHash,
    isDefaultSecret: false,
    authVersion: AUTH_VERSION,
    currency: currency === 'USD' ? 'USD' : 'PEN',
    active: true,
    initialBalance: Math.max(0, Number(initialBalance) || 0),
    createdAt: new Date().toISOString()
  };
  users.push(newUser);
  saveUsers(users);

  const session = {
    username: newUser.username,
    displayName: newUser.displayName,
    role: newUser.role,
    loggedAt: new Date().toISOString()
  };
  clearStoredSession();
  inMemorySession = session;
  return { ok: true, user: session, userObj: newUser };
}

export function logoutUser() {
  inMemorySession = null;
  clearStoredSession();
}

export async function createUserByAdmin(adminSession, { username, displayName, secret, role = 'user', initialBalance = 0 }) {
  if (!adminSession || adminSession.role !== 'admin') {
    throw new Error('Solo un admin puede crear cuentas.');
  }
  const clean = String(username || '')
    .trim()
    .toLowerCase()
    .replace(/^@/, '')
    .replace(/[^a-z0-9_.-]/g, '');

  if (clean.length < 3) {
    throw new Error('Usuario: mín. 3 caracteres.');
  }
  if (!secret || String(secret).length < 4) {
    throw new Error('Clave: mín. 4 caracteres.');
  }

  const users = await ensureUsersInitialized();
  if (users.some((u) => u.username === clean)) {
    throw new Error(`@${clean} ya existe.`);
  }

  const passwordHash = await hashSecret(secret);
  const newUser = {
    username: clean,
    displayName: String(displayName || clean).trim(),
    role: role === 'admin' ? 'admin' : 'user',
    passwordHash,
    isDefaultSecret: false,
    currency: 'PEN',
    active: true,
    initialBalance: Number(initialBalance) || 0,
    createdAt: new Date().toISOString()
  };
  users.push(newUser);
  saveUsers(users);
  return newUser;
}

export async function updatePassword(username, newSecret) {
  if (!newSecret || String(newSecret).length < 4) {
    throw new Error('Clave: mín. 4 caracteres.');
  }
  const users = await ensureUsersInitialized();
  const user = users.find((u) => u.username === username);
  if (!user) throw new Error('Usuario no existe.');
  user.passwordHash = await hashSecret(newSecret);
  user.isDefaultSecret = false;
  user.authVersion = AUTH_VERSION;
  saveUsers(users);
}

export function toggleUserActive(adminSession, targetUsername) {
  if (!adminSession || adminSession.role !== 'admin') return;
  if (targetUsername === adminSession.username) return;
  const users = getUsers();
  const u = users.find((x) => x.username === targetUsername);
  if (u) {
    u.active = !u.active;
    saveUsers(users);
  }
}

export function deleteUserByAdmin(adminSession, targetUsername) {
  if (!adminSession || adminSession.role !== 'admin') return;
  if (targetUsername === adminSession.username) return;
  const users = getUsers().filter((x) => x.username !== targetUsername);
  saveUsers(users);
  localStorage.removeItem(`cfo_vault_${targetUsername}`);
}
