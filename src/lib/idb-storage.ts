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
 */
export const idbStorage: StateStorage = {
  async getItem(name) {
    try {
      const fromIdb = await get<string>(name);
      if (fromIdb !== undefined) return fromIdb;
    } catch {
      /* fall through to localStorage */
    }

    if (typeof localStorage !== "undefined") {
      const fromLs = localStorage.getItem(name);
      if (fromLs !== null) {
        try {
          await set(name, fromLs);
          localStorage.removeItem(name);
        } catch {
          /* keep ls copy if idb write failed */
        }
        return fromLs;
      }
    }
    return null;
  },
  async setItem(name, value) {
    try {
      await set(name, value);
    } catch (e) {
      // If IndexedDB is unavailable (private mode etc.), best-effort fallback.
      if (typeof localStorage !== "undefined") {
        try {
          localStorage.setItem(name, value);
        } catch {
          /* nothing we can do */
        }
      }
      throw e;
    }
  },
  async removeItem(name) {
    try {
      await del(name);
    } catch {
      /* noop */
    }
    if (typeof localStorage !== "undefined") localStorage.removeItem(name);
  },
};
