/**
 * SSR safety of the IndexedDB storage adapter.
 *
 * This file imports the REAL `idb-keyval` on purpose — mocking it would hide the
 * exact failure being guarded against. Vitest runs in the `node` environment, so
 * `window` and `indexedDB` genuinely do not exist here, which is the same
 * situation as a server render.
 *
 * The regression: zustand's persist middleware rehydrates when the store module
 * is imported, which happens during SSR too. `onRehydrateStorage` set state,
 * that triggered a persist write, `setItem` called `idb-keyval`'s `set`, and
 * `set` evaluated its default `customStore` parameter, which runs
 * `createStore('keyval-store', 'keyval')` → `indexedDB.open(...)`. On Node that
 * threw `ReferenceError: indexedDB is not defined`, and the old `setItem`
 * rethrew it, producing an `unhandledRejection` on every render.
 */

import { afterEach, describe, expect, it } from "vitest";

import { idbStorage, isIndexedDbAvailable } from "@/lib/idb-storage";

describe("server environment", () => {
  it("really has no window and no indexedDB", () => {
    expect(typeof window).toBe("undefined");
    expect(typeof indexedDB).toBe("undefined");
  });

  it("importing the module does not throw", () => {
    // Reaching this line at all proves the import was side-effect free; the
    // assertion documents the intent.
    expect(idbStorage).toBeDefined();
    expect(typeof idbStorage.getItem).toBe("function");
    expect(typeof idbStorage.setItem).toBe("function");
    expect(typeof idbStorage.removeItem).toBe("function");
  });

  it("reports IndexedDB as unavailable without throwing a ReferenceError", () => {
    expect(isIndexedDbAvailable()).toBe(false);
  });
});

describe("server storage calls are safe no-ops", () => {
  it("getItem resolves to null rather than inventing data", async () => {
    await expect(idbStorage.getItem("apex-os-store")).resolves.toBeNull();
  });

  it("setItem resolves instead of rejecting", async () => {
    await expect(
      idbStorage.setItem("apex-os-store", JSON.stringify({ state: {} })),
    ).resolves.toBeUndefined();
  });

  it("removeItem resolves instead of rejecting", async () => {
    await expect(idbStorage.removeItem("apex-os-store")).resolves.toBeUndefined();
  });

  it("a write followed by a read still reports nothing stored", async () => {
    // The server fallback must not pretend to persist. If it did, a server
    // render could hand fabricated state to the client.
    await idbStorage.setItem("apex-os-store", "should-not-be-kept");
    await expect(idbStorage.getItem("apex-os-store")).resolves.toBeNull();
  });
});

describe("no unhandled rejections", () => {
  const seen: unknown[] = [];
  const onUnhandled = (reason: unknown) => seen.push(reason);
  process.on("unhandledRejection", onUnhandled);

  afterEach(() => {
    process.off("unhandledRejection", onUnhandled);
  });

  it("survives the full rehydrate-then-persist sequence", async () => {
    // Mirrors what zustand persist does on the server: read, then write.
    await idbStorage.getItem("apex-os-store");
    await idbStorage.setItem("apex-os-store", JSON.stringify({ version: 14 }));
    await idbStorage.removeItem("apex-os-store");

    // Give the microtask queue a turn so a stray rejection would surface.
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(seen).toEqual([]);
  });
});
