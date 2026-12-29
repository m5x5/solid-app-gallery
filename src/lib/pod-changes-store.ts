import type { Changes, Snapshot } from "./pod-changes";

// Remembered pods and past results. They hold private data, so they stay in this
// browser (IndexedDB), belong to one WebID, and go when that person signs out.

/** An app being watched: the pod as it was before. */
export type Watch = { appId: string; webId: string; before: Snapshot };
export type Result = { id: string; appId: string; webId: string; from: string; to: string; changes: Changes };

const DB = "solid-gallery.pod-changes";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore("watches", { keyPath: ["webId", "appId"] });
      r.result.createObjectStore("results", { keyPath: "id" });
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

async function run<T>(store: "watches" | "results", mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const t = db.transaction(store, mode);
      const r = work(t.objectStore(store));
      t.oncomplete = () => resolve(r.result);
      t.onerror = t.onabort = () => reject(t.error);
    });
  } finally {
    db.close();
  }
}

export const loadWatch = (webId: string, appId: string) =>
  run<Watch | undefined>("watches", "readonly", (s) => s.get([webId, appId]));
export const saveWatch = (w: Watch) => run("watches", "readwrite", (s) => s.put(w));
export const dropWatch = (webId: string, appId: string) => run("watches", "readwrite", (s) => s.delete([webId, appId]));

export const loadResults = async (webId: string, appId: string) =>
  (await run<Result[]>("results", "readonly", (s) => s.getAll()))
    .filter((r) => r.webId === webId && r.appId === appId)
    .sort((a, b) => b.to.localeCompare(a.to));
export const saveResult = (r: Result) => run("results", "readwrite", (s) => s.put(r));
export const dropResult = (id: string) => run("results", "readwrite", (s) => s.delete(id));

export async function forgetEverything(): Promise<void> {
  await run("watches", "readwrite", (s) => s.clear());
  await run("results", "readwrite", (s) => s.clear());
}
