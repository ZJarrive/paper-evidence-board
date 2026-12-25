const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const positive = (n) => Number.isSafeInteger(n) && n > 0;

export function projectStore(demo, validate, storage) {
  if (typeof demo !== "boolean" || typeof validate !== "function")
    throw Error("invalid");
  const prefix =
    "paper-evidence-board-project-v1-" + (demo ? "demo-" : "personal-");
  function key(id) {
    if (typeof id !== "string" || !uuid.test(id)) throw Error("invalid");
    return prefix + id;
  }

  // Looking up localStorage itself can throw, even before any method runs.
  function access(operation) {
    try {
      return operation(
        storage === undefined ? globalThis.localStorage : storage,
      );
    } catch (error) {
      const full =
        error?.name === "QuotaExceededError" ||
        error?.name === "NS_ERROR_DOM_QUOTA_REACHED";
      throw Error(full ? "quota" : "storage");
    }
  }
  const read = (name) => access((db) => db.getItem(name));

  function checked(record, id) {
    const { revision, updated } = record;
    if (
      record.id !== id ||
      record.demo !== demo ||
      !positive(revision) ||
      !positive(updated)
    )
      throw Error("invalid");
    const result = validate(record);
    if (
      result.id !== id ||
      result.demo !== demo ||
      result.revision !== revision ||
      result.updated !== updated
    )
      throw Error("invalid");
    return result;
  }
  function decode(raw, id) {
    if (raw === null) return null;
    try {
      return checked(JSON.parse(raw), id);
    } catch {
      throw Error("invalid");
    }
  }
  function get(id) {
    return decode(read(key(id)), id);
  }
  function list() {
    const names = access((db) => {
      const keys = [];
      for (let i = 0, n = db.length; i < n; i++) {
        const name = db.key(i);
        if (name?.startsWith(prefix)) keys.push(name);
      }
      return keys;
    });
    const records = [];
    let damaged = 0;
    for (const name of names) {
      try {
        const record = get(name.slice(prefix.length));
        if (record) records.push(record);
      } catch (error) {
        if (error.message !== "invalid") throw error;
        damaged++;
      }
    }
    records.sort((a, b) => b.updated - a.updated || a.id.localeCompare(b.id));
    return { records, damaged };
  }

  // This is an optimistic check, not a cross-tab transaction. Re-read after
  // validation so an intervening save or deletion does not go unnoticed.
  function currentKey(id, expectedRevision) {
    const name = key(id);
    const raw = read(name);
    const current = decode(raw, id);
    if ((current?.revision ?? 0) !== expectedRevision || read(name) !== raw)
      throw Error("conflict");
    return name;
  }
  function put(record, expectedRevision) {
    if (expectedRevision !== 0 && !positive(expectedRevision))
      throw Error("invalid");
    const id = record?.id;
    key(id);
    let saved, serialized;
    try {
      saved = checked(
        {
          ...record,
          revision: expectedRevision + 1,
          updated: Date.now(),
        },
        id,
      );
      serialized = JSON.stringify(saved);
      if (!serialized) throw Error("invalid");
    } catch {
      throw Error("invalid");
    }
    const name = currentKey(id, expectedRevision);
    access((db) => db.setItem(name, serialized));
    return saved;
  }
  function remove(id, expectedRevision) {
    if (!positive(expectedRevision)) throw Error("invalid");
    const name = currentKey(id, expectedRevision);
    access((db) => db.removeItem(name));
  }
  return { list, get, put, remove };
}
