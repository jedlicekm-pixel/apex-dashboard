/**
 * 10. Structural guarantee that nothing in this project can write to Google
 *     Sheets.
 *
 * Behavioural tests live in read-only-client.test.ts. These are deliberately
 * STRUCTURAL: they read the Sheets source files and fail if a write verb or a
 * mutating endpoint is ever introduced, so a future change cannot quietly gain
 * write access without a test turning red.
 */

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { SHEETS_READONLY_SCOPE } from "@/server/sheets/auth";
import {
  GoogleSheetsReadOnlyClient,
  isReadOnlySheetsUrl,
  type SheetsFetch,
} from "@/server/sheets/read-only-client";

const SHEETS_DIR = resolve(process.cwd(), "src/server/sheets");

function collectFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...collectFiles(full));
    else if (full.endsWith(".ts")) out.push(full);
  }
  return out;
}

describe("structural: the Sheets layer cannot write", () => {
  const files = collectFiles(SHEETS_DIR);

  it("finds the Sheets source files", () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it.each(["POST", "PUT", "PATCH", "DELETE"])(
    "never issues an HTTP %s",
    (verb) => {
      for (const file of files) {
        const source = readFileSync(file, "utf8");
        // Match the request-option form only, so the word cannot trip on prose.
        expect(source).not.toMatch(new RegExp(`method\\s*:\\s*["'\`]${verb}`, "i"));
      }
    },
  );

  it("requests only the read-only scope, nowhere a writable one", () => {
    expect(SHEETS_READONLY_SCOPE).toBe(
      "https://www.googleapis.com/auth/spreadsheets.readonly",
    );
    for (const file of files) {
      const source = readFileSync(file, "utf8");
      expect(source).not.toContain("auth/spreadsheets\"");
      expect(source).not.toContain("auth/drive");
    }
  });

  it("rejects every mutating Sheets endpoint shape", () => {
    for (const url of [
      "https://sheets.googleapis.com/v4/spreadsheets/abc:batchUpdate",
      "https://sheets.googleapis.com/v4/spreadsheets/abc/values/S:append",
      "https://sheets.googleapis.com/v4/spreadsheets/abc/values/S:clear",
      "https://sheets.googleapis.com/v4/spreadsheets/abc/values:batchClear",
      "https://sheets.googleapis.com/v4/spreadsheets/abc/values:batchUpdate",
    ]) {
      expect(isReadOnlySheetsUrl(url)).toBe(false);
    }
  });

  it("exposes exactly two methods on the transport, both reads", () => {
    const client = new GoogleSheetsReadOnlyClient();
    const methods = Object.getOwnPropertyNames(
      Object.getPrototypeOf(client) as object,
    ).filter((name) => name !== "constructor" && !name.startsWith("#"));
    expect(methods.sort()).toEqual(["getJson", "getSheetValues", "getSpreadsheetMetadata"]);
  });

  it("uses GET for every request it makes", async () => {
    const calls: (string | undefined)[] = [];
    const fetchImpl: SheetsFetch = async (_url, init) => {
      calls.push(init?.method);
      return { ok: true, status: 200, text: async () => JSON.stringify({}) };
    };
    const client = new GoogleSheetsReadOnlyClient({
      tokenProvider: async () => ({
        ok: true,
        token: "t",
        serviceAccountEmail: "sa@example.iam.gserviceaccount.com",
      }),
      fetchImpl,
    });

    await client.getSpreadsheetMetadata("abc");
    await client.getSheetValues("abc", "MIKESKA FIRMY LEADY");

    expect(calls).toHaveLength(2);
    expect(calls.every((m) => m === "GET")).toBe(true);
  });
});
