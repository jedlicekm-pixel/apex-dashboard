"use client";

import { get, set, del } from "idb-keyval";
import type { StateStorage } from "zustand/middleware";

/**
 * IndexedDB-backed StateStorage adapter for zustand persist.
 *
 * Why: localStorage has a ~5 MB cap and the app needs to hold tens of
 * thousands of leads. IndexedDB is practically unbounded for our shape.
 *
 * Migration path: on first read we look in IndexedDB; if nothing, fall
 * back to the same key in localStorage (the old home) and copy it over
 * so existing users don't lose state.
 *
 * ===========================================================================
 * SSR SAFETY
 * ===========================================================================
 * `"use client"` marks the module for the client bundle but does NOT stop it
 * from executing during server rendering. The store is created at module scope
 * (`src/store/use-app-store.ts`), so zustand's persist middleware runs its
 * rehydration on the server too: `getItem` resolves to null, the
 * `onRehydrateStorage` callback calls `setHydrated(true)`, that state change
 * triggers a persist write, and `setItem` then reached `idb-keyval`.
 *
 * `idb-keyval` builds its default store lazily — `get`/`set`/`del` take
 * `customStore = defaultGetStore()` as a DEFAULT PARAMETER, so nothing touches
 * IndexedDB at import time. The first actual call, however, runs
 * `createStore('keyval-store', 'keyval')` → `indexedDB.open(...)`, and on Node
 * that is `ReferenceError: indexedDB is not defined`. The old `setItem`
 * rethrew it, which surfaced as an `unhandledRejection` on every render.
 *
 * So every entry point is now guarded. On the server the adapter is an honest
 * no-op: reads report "nothing stored" rather than inventing data, and writes
 * resolve without pretending anything was persisted.
 *
 * Deliberately unchanged: we keep calling the DEFAULT `get`/`set`/`del` with no
 * custom store, so the IndexedDB database (`keyval-store`) and object store
 * (`keyval`) names stay byte-identical and existing browser data is untouched.
 */

/**
 * True only in a browser that actually exposes IndexedDB.
 *
 * `typeof` on an undeclared identifier never throws, so this check is itself
 * safe on the server. It also covers browsers where IndexedDB is blocked
 * (some private-browsing modes expose `window` but not `indexedDB`).
 */
export function isIndexedDbAvailable(): boolean {
  return typeof window !== "undefined" && typeof indexedDB !== "undefined";
}

function isLocalStorageAvailable(): boolean {
  return typeof window !== "undefined" && typeof localStorage !== "undefined";
}

export const idbStorage: StateStorage = {
  async getItem(name) {
    if (isIndexedDbAvailable()) {
      try {
        const fromIdb = await get<string>(name);
        if (fromIdb !== undefined) return fromIdb;
      } catch {
        /* fall through to localStorage */
      }
    }

    if (isLocalStorageAvailable()) {
      const fromLs = localStorage.getItem(name);
      if (fromLs !== null) {
        if (isIndexedDbAvailable()) {
          try {
            await set(name, fromLs);
            localStorage.removeItem(name);
          } catch {
            /* keep ls copy if idb write failed */
          }
        }
        return fromLs;
      }
    }

    // Server, or a browser with nothing stored yet. `null` is the contract's
    // "no value" — never a fabricated payload.
    return null;
  },

  async setItem(name, value) {
    if (!isIndexedDbAvailable()) {
      // Server render. There is nothing to persist to and nothing to report;
      // resolving keeps zustand's persist chain from producing a rejection.
      if (!isLocalStorageAvailable()) return;
      // Browser without IndexedDB: localStorage is the only option. Let a real
      // quota failure surface rather than swallowing it.
      localStorage.setItem(name, value);
      return;
    }

    try {
      await set(name, value);
    } catch (e) {
      // IndexedDB failed in a real browser. Try localStorage, and only report
      // the failure if that fallback did not persist the value either —
      // rethrowing after a successful write produced a spurious rejection.
      if (isLocalStorageAvailable()) {
        try {
          localStorage.setItem(name, value);
          return;
        } catch {
          /* both stores failed — fall through and surface the original error */
        }
      }
      throw e;
    }
  },

  async removeItem(name) {
    if (isIndexedDbAvailable()) {
      try {
        await del(name);
      } catch {
        /* noop — nothing we can do, and losing a delete is not fatal */
      }
    }
    if (isLocalStorageAvailable()) localStorage.removeItem(name);
  },
};
