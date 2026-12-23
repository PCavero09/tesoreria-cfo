// Almacén local de comprobantes (imágenes y PDF) sobre IndexedDB.
// Sin dependencias externas; degrada con seguridad si IndexedDB no está disponible.

const DB_NAME = 'mi_wallet_receipts_v1';
const DB_VERSION = 1;
const STORE_NAME = 'receipts';
const MAX_PDF_BYTES = 2 * 1024 * 1024;

let dbPromise = null;

export function hasReceiptSupport() {
  try {
    return typeof indexedDB !== 'undefined' && indexedDB !== null;
  } catch {
    return false;
  }
}

function openDB() {
  if (!hasReceiptSupport()) {
    return Promise.reject(
      new Error('Almacenamiento de comprobantes no disponible en este navegador')
    );
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    let request;
    try {
      request = indexedDB.open(DB_NAME, DB_VERSION);
    } catch (err) {
      dbPromise = null;
      reject(err);
      return;
    }

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'txId' });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        try {
          db.close();
        } catch {
          // noop
        }
        dbPromise = null;
      };
      db.onclose = () => {
        dbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error || new Error('No se pudo abrir IndexedDB'));
    };

    request.onblocked = () => {
      dbPromise = null;
      reject(new Error('La base de datos de comprobantes está bloqueada'));
    };
  });

  return dbPromise;
}

function txPromise(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Error en la transacción de comprobantes'));
    tx.onabort = () => reject(tx.error || new Error('Transacción de comprobantes cancelada'));
  });
}

function reqPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Error al acceder al comprobante'));
  });
}

export async function compressImageFile(file, maxDim = 1024, quality = 0.72) {
  if (!file) return file;
  if (
    typeof Image === 'undefined' ||
    typeof document === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return file;
  }

  let objectUrl = '';
  try {
    objectUrl = URL.createObjectURL(file);
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('No se pudo decodificar la imagen'));
      el.src = objectUrl;
    });

    const natW = img.naturalWidth || img.width || 0;
    const natH = img.naturalHeight || img.height || 0;
    if (!natW || !natH) return file;

    const scale = Math.min(1, maxDim / Math.max(natW, natH));
    const targetW = Math.max(1, Math.round(natW * scale));
    const targetH = Math.max(1, Math.round(natH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const blob = await new Promise((resolve) => {
      try {
        canvas.toBlob((result) => resolve(result || null), 'image/jpeg', quality);
      } catch {
        resolve(null);
      }
    });

    if (!blob || blob.size >= file.size) {
      return file;
    }
    return blob;
  } catch {
    return file;
  } finally {
    if (objectUrl) {
      try {
        URL.revokeObjectURL(objectUrl);
      } catch {
        // noop
      }
    }
  }
}

export async function saveReceipt(txId, file) {
  const cleanId = typeof txId === 'string' ? txId.trim() : String(txId ?? '').trim();
  if (!cleanId) {
    throw new Error('ID de movimiento inválido');
  }
  if (!file || typeof file.size !== 'number') {
    throw new Error('Archivo inválido');
  }

  const rawMime = String(file.type || '').trim().toLowerCase();
  const isImage = rawMime.startsWith('image/');
  const isPdf = rawMime === 'application/pdf';

  if (!isImage && !isPdf) {
    throw new Error('Solo imágenes o PDF');
  }

  if (isPdf && file.size > MAX_PDF_BYTES) {
    throw new Error('PDF demasiado grande (máx. 2 MB)');
  }

  const blob = isImage ? await compressImageFile(file) : file;
  const mime = (blob && blob.type) || rawMime || (isPdf ? 'application/pdf' : 'image/jpeg');
  const name =
    typeof file.name === 'string' && file.name.trim()
      ? file.name.trim()
      : isPdf
        ? 'comprobante.pdf'
        : 'comprobante.jpg';
  const size = typeof blob.size === 'number' ? blob.size : file.size;
  const record = {
    txId: cleanId,
    blob,
    mime,
    name,
    size,
    updatedAt: new Date().toISOString()
  };

  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    await txPromise(tx);
  } catch (err) {
    if (err && err.name === 'QuotaExceededError') {
      throw new Error('Espacio insuficiente para guardar el comprobante');
    }
    throw new Error('No se pudo guardar el comprobante (almacenamiento no disponible)');
  }

  return {
    txId: record.txId,
    mime: record.mime,
    name: record.name,
    size: record.size
  };
}

export async function getReceipt(txId) {
  const cleanId = typeof txId === 'string' ? txId.trim() : String(txId ?? '').trim();
  if (!cleanId || !hasReceiptSupport()) return null;

  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, 'readonly');
    const result = await reqPromise(tx.objectStore(STORE_NAME).get(cleanId));
    if (!result) return null;
    return {
      txId: result.txId,
      blob: result.blob,
      mime: result.mime,
      name: result.name,
      size: result.size,
      updatedAt: result.updatedAt
    };
  } catch {
    return null;
  }
}

export async function deleteReceipt(txId) {
  const cleanId = typeof txId === 'string' ? txId.trim() : String(txId ?? '').trim();
  if (!cleanId || !hasReceiptSupport()) return;

  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(cleanId);
    await txPromise(tx);
  } catch {
    // No-op si no existe o IndexedDB está bloqueado (modo privado).
  }
}
