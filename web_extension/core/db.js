const DB_NAME = "canvas_file_organizer";
const DB_VERSION = 1;

const STORES = [
  { name: "filters", keyPath: "id" },
  { name: "dirHandles", keyPath: "id" },
  { name: "bookmarks", keyPath: "id" }
];

let dbPromise = null;

/**
 * Opens (and initializes schema for) the IndexedDB database.
 * @returns {Promise<IDBDatabase>}
 */
export function openDb() {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = () => {
      const db = req.result;
      for (const store of STORES) {
        if (!db.objectStoreNames.contains(store.name)) {
          db.createObjectStore(store.name, { keyPath: store.keyPath });
        }
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error ?? new Error("Failed to open IndexedDB."));
    };
  });

  return dbPromise;
}

/**
 * Reads all records from an object store.
 * @param {"filters" | "dirHandles" | "bookmarks"} storeName
 * @returns {Promise<any[]>}
 */
export async function getAll(storeName) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readonly");
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(req.result ?? []);
    req.onerror = () => reject(req.error ?? new Error(`Failed to read from ${storeName}.`));
  });
}

/**
 * Inserts or updates a single record in an object store.
 * @param {"filters" | "dirHandles" | "bookmarks"} storeName
 * @param {object} record
 * @returns {Promise<void>}
 */
export async function putRecord(storeName, record) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    tx.objectStore(storeName).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error(`Failed to write to ${storeName}.`));
  });
}

/**
 * Deletes a record by key from an object store.
 * @param {"filters" | "dirHandles" | "bookmarks"} storeName
 * @param {string} key
 * @returns {Promise<void>}
 */
export async function deleteRecord(storeName, key) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error(`Failed to delete from ${storeName}.`));
  });
}

/**
 * Fetches a single record by key (returns undefined if missing).
 * @param {"filters" | "dirHandles" | "bookmarks"} storeName
 * @param {string} key
 * @returns {Promise<any | undefined>}
 */
export async function getRecord(storeName, key) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readonly");
    const req = tx.objectStore(storeName).get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error(`Failed to get record from ${storeName}.`));
  });
}

