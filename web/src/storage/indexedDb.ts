import {
  DEFAULT_DISPLAY_SETTINGS,
  DisplaySettings,
  Experiment,
  RunRecord,
} from '../schemas/types';

const DB_NAME = 'proofmath-workbench-db';
const DB_VERSION = 1;
const STORE_RUNS = 'runs';
const STORE_EXPERIMENTS = 'experiments';
const STORE_SETTINGS = 'settings';
const SETTINGS_KEY = 'display-and-solver-settings';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available in this browser environment.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_RUNS)) {
        const runStore = db.createObjectStore(STORE_RUNS, { keyPath: 'run.id' });
        runStore.createIndex('createdAt', 'run.createdAt', { unique: false });
        runStore.createIndex('operationId', 'run.operationId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_EXPERIMENTS)) {
        db.createObjectStore(STORE_EXPERIMENTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
        db.createObjectStore(STORE_SETTINGS);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB.'));
  });
}

function txPromise<T>(
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = fn(store);
        let result: T;
        req.onsuccess = () => {
          result = req.result;
        };
        tx.oncomplete = () => {
          db.close();
          resolve(result);
        };
        tx.onerror = () => {
          db.close();
          reject(tx.error ?? new Error(`IndexedDB transaction error on ${storeName}.`));
        };
      })
  );
}

export async function listRuns(): Promise<RunRecord[]> {
  const runs = await txPromise<RunRecord[]>(STORE_RUNS, 'readonly', (s) => s.getAll());
  return runs.sort((a, b) => b.run.createdAt.localeCompare(a.run.createdAt));
}

export async function saveRun(record: RunRecord): Promise<void> {
  await txPromise(STORE_RUNS, 'readwrite', (s) => s.put(record));
}

export async function deleteRun(runId: string): Promise<void> {
  await txPromise(STORE_RUNS, 'readwrite', (s) => s.delete(runId));
}

export async function clearAllRuns(): Promise<void> {
  await txPromise(STORE_RUNS, 'readwrite', (s) => s.clear());
}

export async function listExperiments(): Promise<Experiment[]> {
  const items = await txPromise<Experiment[]>(STORE_EXPERIMENTS, 'readonly', (s) => s.getAll());
  return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function saveExperiment(experiment: Experiment): Promise<void> {
  await txPromise(STORE_EXPERIMENTS, 'readwrite', (s) => s.put(experiment));
}

export async function deleteExperiment(experimentId: string): Promise<void> {
  await txPromise(STORE_EXPERIMENTS, 'readwrite', (s) => s.delete(experimentId));
}

export async function clearAllExperiments(): Promise<void> {
  await txPromise(STORE_EXPERIMENTS, 'readwrite', (s) => s.clear());
}

export async function loadSettings(): Promise<DisplaySettings> {
  try {
    const stored = await txPromise<DisplaySettings | undefined>(STORE_SETTINGS, 'readonly', (s) =>
      s.get(SETTINGS_KEY)
    );
    if (!stored) {
      return { ...DEFAULT_DISPLAY_SETTINGS };
    }
    return {
      ...DEFAULT_DISPLAY_SETTINGS,
      ...stored,
      defaultTolerances: {
        ...DEFAULT_DISPLAY_SETTINGS.defaultTolerances,
        ...(stored.defaultTolerances ?? {}),
      },
    };
  } catch {
    return { ...DEFAULT_DISPLAY_SETTINGS };
  }
}

export async function saveSettings(settings: DisplaySettings): Promise<void> {
  await txPromise(STORE_SETTINGS, 'readwrite', (s) => s.put(settings, SETTINGS_KEY));
}
