// Page text is a disposable, device-only cache. It never enters card backups.
function store(mode, run) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("paper-evidence-board-index", 1);
    open.onupgradeneeded = () =>
      open.result.createObjectStore("documents", { keyPath: "id" });
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction("documents", mode);
      const result = run(tx.objectStore("documents"));
      tx.oncomplete = () => {
        db.close();
        resolve(result.result);
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}
export const storeDocument = (doc) => store("readwrite", (s) => s.put(doc));
export const removeDocument = (id) => store("readwrite", (s) => s.delete(id));
export const readDocument = (id) => store("readonly", (s) => s.get(id));
export const indexedIds = () => store("readonly", (s) => s.getAllKeys());
