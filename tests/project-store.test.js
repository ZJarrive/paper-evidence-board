import { test } from "node:test";
import assert from "node:assert/strict";
import { projectStore } from "../project-store.js";

function memory() {
  const map = new Map();
  return {
    get length() {
      return map.size;
    },
    key(index) {
      return [...map.keys()][index] ?? null;
    },
    getItem(key) {
      return map.get(key) ?? null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    },
  };
}

const create = (demo = false) => ({
  id: crypto.randomUUID(),
  demo,
  title: "  Draft  ",
});
function validate(record) {
  if (!record.title?.trim()) throw Error("missing title");
  return { ...record, title: record.title.trim() };
}

test("projects use distinct keys in personal and sample libraries and never mutate the draft", () => {
  const storage = memory();
  const personal = projectStore(false, validate, storage);
  const sample = projectStore(true, validate, storage);
  const draft = Object.freeze(create());
  const saved = personal.put(draft, 0);
  assert.equal(saved.revision, 1);
  assert.ok(Number.isSafeInteger(saved.updated) && saved.updated > 0);
  assert.equal(saved.title, "Draft");
  assert.equal(draft.title, "  Draft  ");
  assert.equal(draft.revision, undefined);
  assert.match(storage.key(0), /^paper-evidence-board-project-v1-/);
  assert.equal(sample.get(draft.id), null);
  assert.throws(() => sample.put(saved, 0), /invalid/);
  const other = sample.put({ ...draft, demo: true, title: "Example" }, 0);
  assert.equal(storage.length, 2);
  assert.deepEqual(personal.list(), { records: [saved], damaged: 0 });
  assert.deepEqual(sample.list(), { records: [other], damaged: 0 });
  personal.remove(draft.id, 1);
  assert.equal(personal.get(draft.id), null);
  assert.deepEqual(sample.get(draft.id), other);
});

test("list sorts by most recent update and ignores unrelated storage keys", (t) => {
  const storage = memory();
  storage.setItem("paper-evidence-board-v1", "untouched");
  storage.setItem("paper-evidence-board-project-v2-personal-bad", "{");
  const db = projectStore(false, validate, storage);
  let now = 1000;
  t.mock.method(Date, "now", () => ++now);
  const first = db.put(create(), 0);
  const second = db.put(create(), 0);
  const updated = db.put({ ...first, title: "Final" }, first.revision);
  assert.equal(updated.revision, 2);
  assert.equal(updated.updated, 1003);
  assert.deepEqual(db.list(), { records: [updated, second], damaged: 0 });
  assert.equal(storage.getItem("paper-evidence-board-v1"), "untouched");
});

test("stale creates, edits, deletes and edits after deletion cannot overwrite another tab", () => {
  const storage = memory();
  const a = projectStore(false, validate, storage);
  const b = projectStore(false, validate, storage);
  const first = a.put(create(), 0);
  const copy = b.get(first.id);
  const newer = a.put({ ...first, title: "Other tab" }, 1);
  assert.throws(() => b.put(copy, 0), /conflict/);
  assert.throws(() => b.put(copy, 1), /conflict/);
  assert.throws(() => b.remove(copy.id, 1), /conflict/);
  assert.deepEqual(b.get(first.id), newer);
  a.remove(first.id, 2);
  assert.throws(() => b.put(newer, 2), /conflict/);
  assert.throws(() => b.remove(newer.id, 2), /conflict/);
  assert.equal(storage.length, 0);
});

test("an intervening change during the revision check prevents a write", () => {
  const storage = memory();
  const db = projectStore(false, validate, storage);
  const first = db.put(create(), 0);
  const other = { ...first, revision: 2, title: "Concurrent change" };
  const read = storage.getItem;
  storage.getItem = (name) => {
    const previous = read(name);
    storage.setItem(name, JSON.stringify(other));
    storage.getItem = read;
    return previous;
  };
  assert.throws(() => db.put(first, 1), /conflict/);
  assert.deepEqual(db.get(first.id), other);
});

test("the default localStorage getter can fail without blocking construction", () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  try {
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      get() {
        throw new DOMException("Access denied", "SecurityError");
      },
    });
    const db = projectStore(false, validate);
    assert.throws(() => db.list(), /storage/);
    assert.throws(() => db.put(create(), 0), /storage/);
  } finally {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete globalThis.localStorage;
  }
});

test("damaged entries are counted, never silently replaced or deleted", () => {
  const storage = memory();
  const store = projectStore(false, validate, storage);
  const item = store.put(create(), 0);
  const key = storage.key(0);
  const valid = store.put(create(), 0);
  for (const raw of [
    "{",
    "null",
    ...[
      { id: crypto.randomUUID() },
      { demo: true },
      { updated: 0 },
      { revision: 0 },
      { revision: "1" },
      { title: "" },
    ].map((fields) => JSON.stringify({ ...item, ...fields })),
  ]) {
    storage.setItem(key, raw);
    assert.deepEqual(store.list(), { records: [valid], damaged: 1 });
    assert.throws(() => store.get(item.id), /invalid/);
    assert.throws(() => store.put(item, 1), /invalid/);
    assert.throws(() => store.remove(item.id, 1), /invalid/);
    assert.equal(storage.getItem(key), raw);
  }
  assert.deepEqual(projectStore(true, validate, storage).list(), {
    records: [],
    damaged: 0,
  });
});

test("storage and quota failures stay distinct and leave the last good version intact", () => {
  const storage = memory();
  const db = projectStore(false, validate, storage);
  const item = db.put(create(), 0);
  const denied = () => {
    throw new DOMException("Access denied", "SecurityError");
  };
  const inaccessible = projectStore(
    false,
    validate,
    new Proxy(storage, { get: denied }),
  );
  assert.throws(() => inaccessible.list(), /storage/);
  assert.throws(() => inaccessible.get(item.id), /storage/);
  assert.throws(() => inaccessible.put(item, 1), /storage/);
  assert.throws(() => inaccessible.remove(item.id, 1), /storage/);
  storage.setItem = () => {
    throw new DOMException("Full", "QuotaExceededError");
  };
  assert.throws(() => db.put({ ...item, title: "Changed" }, 1), /quota/);
  storage.removeItem = denied;
  assert.throws(() => db.remove(item.id, 1), /storage/);
  assert.deepEqual(db.get(item.id), item);
  storage.getItem = denied;
  assert.throws(() => db.list(), /storage/);
});

test("invalid keys, revisions, project contents and serialization errors cannot modify storage", () => {
  const storage = memory();
  const db = projectStore(false, validate, storage);
  const saved = db.put(create(), 0);
  for (const id of ["", null, "invalid", [saved.id], saved.id + "/suffix"]) {
    assert.throws(() => db.get(id), /invalid/);
    assert.throws(() => db.put({ ...saved, id }, 0), /invalid/);
    assert.throws(() => db.remove(id, 1), /invalid/);
  }
  for (const revision of [-1, "1", 0.5, Number.MAX_SAFE_INTEGER, undefined])
    assert.throws(() => db.put(saved, revision), /invalid/);
  assert.throws(() => db.remove(saved.id, 0), /invalid/);
  assert.throws(() => db.put({ ...saved, title: "" }, 1), /invalid/);
  assert.throws(() => db.put({ ...saved, count: 1n }, 1), /invalid/);
  assert.deepEqual(db.list(), { records: [saved], damaged: 0 });
});
