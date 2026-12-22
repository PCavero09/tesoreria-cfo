const USERS_KEY = 'cfo_plasma_users_v1';
const SESSION_KEY = 'cfo_plasma_session_v1';
const SALT = 'plasma_cfo_peru_2026_v1';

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
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // re-init below
  }

  const defaultHash = await hashSecret('1234');
  const initialUsers = [
    {
      username: 'pcavero',
      displayName: 'Paolo Cavero',
      role: 'admin',
      passwordHash: defaultHash,
      isDefaultSecret: true,
      currency: 'PEN',
      active: true,
      createdAt: new Date().toISOString()
    }
  ];
  localStorage.setItem(USERS_KEY, JSON.stringify(initialUsers));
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
  try {
    const s = sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY);
    return s ? JSON.parse(s) : null;
  } catch {
    return null;
  }
}

export async function loginUser(usernameInput, secretInput, remember = true) {
  const cleanUser = String(usernameInput || '')
    .trim()
    .toLowerCase()
    .replace(/^@/, '');
  const users = await ensureUsersInitialized();
  const user = users.find((u) => u.username === cleanUser);
  if (!user) {
    return { ok: false, error: 'Usuario no encontrado' };
  }
  if (user.active === false) {
    return { ok: false, error: 'Cuenta congelada por Admin' };
  }
  const candidateHash = await hashSecret(secretInput);
  if (candidateHash !== user.passwordHash) {
    return { ok: false, error: 'Credenciales incorrectas' };
  }

  const session = {
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    loggedAt: new Date().toISOString()
  };
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  if (remember) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  else localStorage.removeItem(SESSION_KEY);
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
  if (clean.length < 3) return { clean, valid: false, available: false, reason: 'Mínimo 3 caracteres' };
  const users = getUsers();
  const exists = users.some((u) => u.username === clean);
  return {
    clean,
    valid: true,
    available: !exists,
    reason: exists ? 'Usuario ya registrado' : 'Disponible'
  };
}

export async function registerUser({ username, displayName, secret, initialBalance = 0, remember = true }) {
  const clean = normalizeUsername(username);
  if (clean.length < 3) {
    return { ok: false, error: 'El usuario debe tener al menos 3 caracteres.' };
  }
  const cleanName = String(displayName || '').trim();
  if (cleanName.length < 2) {
    return { ok: false, error: 'Ingresa tu nombre completo.' };
  }
  if (!secret || String(secret).length < 4) {
    return { ok: false, error: 'La contraseña debe tener al menos 4 caracteres.' };
  }

  const users = await ensureUsersInitialized();
  if (users.some((u) => u.username === clean)) {
    return { ok: false, error: `El usuario @${clean} ya está en uso.` };
  }

  const passwordHash = await hashSecret(secret);
  const newUser = {
    username: clean,
    displayName: cleanName,
    role: 'user',
    passwordHash,
    isDefaultSecret: false,
    currency: 'PEN',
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
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  if (remember) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  else localStorage.removeItem(SESSION_KEY);
  return { ok: true, user: session, userObj: newUser };
}

export function logoutUser() {
  sessionStorage.removeItem(SESSION_KEY);
  localStorage.removeItem(SESSION_KEY);
}

export async function createUserByAdmin(adminSession, { username, displayName, secret, role = 'user', initialBalance = 0 }) {
  if (!adminSession || adminSession.role !== 'admin') {
    throw new Error('Solo un administrador puede crear usuarios.');
  }
  const clean = String(username || '')
    .trim()
    .toLowerCase()
    .replace(/^@/, '')
    .replace(/[^a-z0-9_.-]/g, '');

  if (clean.length < 3) {
    throw new Error('El usuario debe tener al menos 3 caracteres válidos.');
  }
  if (!secret || String(secret).length < 4) {
    throw new Error('La clave o PIN debe tener mínimo 4 caracteres.');
  }

  const users = await ensureUsersInitialized();
  if (users.some((u) => u.username === clean)) {
    throw new Error(`El usuario @${clean} ya existe.`);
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
    throw new Error('La nueva clave debe tener mínimo 4 caracteres.');
  }
  const users = await ensureUsersInitialized();
  const user = users.find((u) => u.username === username);
  if (!user) throw new Error('Usuario no encontrado.');
  user.passwordHash = await hashSecret(newSecret);
  user.isDefaultSecret = false;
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
