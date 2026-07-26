/**
 * Browser behaviour of the IndexedDB storage adapter.
 *
 * `idb-keyval` is mocked here so the contract can be exercised without a real
 * IndexedDB, and so the CALL SHAPE can be asserted: the adapter must keep using
 * the default store, because that is what pins the database name
 * (`keyval-store`) and the object store name (`keyval`). Passing a custom store
 * would silently move every existing user's data to a different database.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { readCode } from "../helpers/source";

const idb = vi.hoisted(() => {
  const map = new Map<string, string>();
  return {
    map,
    get: vi.fn(async (key: string) => map.get(key)),
    set: vi.fn(async (key: string, value: string) => {
      map.set(key, value);
    }),
    del: vi.fn(async (key: string) => {
      map.delete(key);
    }),
  };
});

vi.mock("idb-keyval", () => ({ get: idb.get, set: idb.set, del: idb.del }));

const { idbStorage, isIndexedDbAvailable } = await import("@/lib/idb-storage");

const KEY = "apex-os-store";

/** Minimal localStorage stand-in, enough for the migration path. */
function fakeLocalStorage() {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

let ls: ReturnType<typeof fakeLocalStorage>;

beforeEach(() => {
  idb.map.clear();
  idb.get.mockClear();
  idb.set.mockClear();
  idb.del.mockClear();
  ls = fakeLocalStorage();
  Object.assign(globalThis, {
    window: {} as unknown as Window & typeof globalThis,
    indexedDB: {} as unknown as IDBFactory,
    localStorage: ls as unknown as Storage,
  });
});

afterEach(() => {
  delete (globalThis as Record<string, unknown>).window;
  delete (globalThis as Record<string, unknown>).indexedDB;
  delete (globalThis as Record<string, unknown>).localStorage;
});

describe("browser detection", () => {
  it("reports IndexedDB as available when window and indexedDB both exist", () => {
    expect(isIndexedDbAvailable()).toBe(true);
  });

  it("reports unavailable when window exists but indexedDB does not", () => {
    delete (globalThis as Record<string, unknown>).indexedDB;
    expect(isIndexedDbAvailable()).toBe(false);
  });
});

describe("storage contract in the browser", () => {
  it("round-trips a value through IndexedDB", async () => {
    await idbStorage.setItem(KEY, "payload");
    await expect(idbStorage.getItem(KEY)).resolves.toBe("payload");
  });

  it("returns null for a key that was never written", async () => {
    await expect(idbStorage.getItem("missing")).resolves.toBeNull();
  });

  it("removes a value", async () => {
    await idbStorage.setItem(KEY, "payload");
    await idbStorage.removeItem(KEY);
    await expect(idbStorage.getItem(KEY)).resolves.toBeNull();
  });

  it("keeps using the DEFAULT idb-keyval store, so the database name is unchanged", async () => {
    await idbStorage.setItem(KEY, "payload");
    await idbStorage.getItem(KEY);
    await idbStorage.removeItem(KEY);
    // Exactly one argument for get/del and two for set: no custom store is
    // passed, so `keyval-store` / `keyval` stay in effect.
    expect(idb.set.mock.calls.every((call) => call.length === 2)).toBe(true);
    expect(idb.get.mock.calls.every((call) => call.length === 1)).toBe(true);
    expect(idb.del.mock.calls.every((call) => call.length === 1)).toBe(true);
  });

  it("never creates its own store, which would rename the database", () => {
    // Comments stripped: the module explains `keyval-store` in prose on purpose.
    const code = readCode("src/lib/idb-storage.ts");
    expect(code).not.toContain("createStore");
    expect(code).not.toContain("keyval-store");
    // Only the plain, store-less entry points are imported.
    expect(code).toContain('import { get, set, del } from "idb-keyval"');
  });
});

describe("migration from the old localStorage home", () => {
  it("reads through to localStorage and copies the value into IndexedDB", async () => {
    ls.map.set(KEY, "legacy-payload");
    await expect(idbStorage.getItem(KEY)).resolves.toBe("legacy-payload");
    // Copied over and the old copy cleared.
    expect(idb.map.get(KEY)).toBe("legacy-payload");
    expect(ls.map.has(KEY)).toBe(false);
  });
});

describe("failure handling in the browser", () => {
  it("falls back to localStorage and does NOT reject when that write succeeds", async () => {
    idb.set.mockRejectedValueOnce(new Error("quota"));
    await expect(idbStorage.setItem(KEY, "payload")).resolves.toBeUndefined();
    expect(ls.map.get(KEY)).toBe("payload");
  });

  it("surfaces the error when both stores fail", async () => {
    idb.set.mockRejectedValueOnce(new Error("idb down"));
    ls.setItem = () => {
      throw new Error("ls down");
    };
    await expect(idbStorage.setItem(KEY, "payload")).rejects.toThrow("idb down");
  });
});
