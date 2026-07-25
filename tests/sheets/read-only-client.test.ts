import { describe, expect, it, vi } from "vitest";

import type { AccessTokenProvider } from "@/server/sheets/auth";
import { SHEETS_READONLY_SCOPE } from "@/server/sheets/auth";
import {
  GoogleSheetsReadOnlyClient,
  isReadOnlySheetsUrl,
  type SheetsFetch,
} from "@/server/sheets/read-only-client";

const okToken: AccessTokenProvider = async () => ({
  ok: true,
  token: "test-token",
  serviceAccountEmail: "sa@example.iam.gserviceaccount.com",
});

const missingToken: AccessTokenProvider = async () => ({
  ok: false,
  reason: "MISSING_CREDENTIALS",
  detail: "not configured",
  missingEnv: ["GOOGLE_SERVICE_ACCOUNT_EMAIL"],
});

interface Call {
  url: string;
  method: string | undefined;
}

function recordingFetch(body: unknown, status = 200): { fetch: SheetsFetch; calls: Call[] } {
  const calls: Call[] = [];
  const fetchImpl: SheetsFetch = async (url, init) => {
    calls.push({ url, method: init?.method });
    return {
      ok: status >= 200 && status < 300,
      status,
      statusText: "",
      text: async () => JSON.stringify(body),
    };
  };
  return { fetch: fetchImpl, calls };
}

describe("read-only URL guard", () => {
  it("accepts the two read endpoints", () => {
    expect(
      isReadOnlySheetsUrl("https://sheets.googleapis.com/v4/spreadsheets/abc"),
    ).toBe(true);
    expect(
      isReadOnlySheetsUrl("https://sheets.googleapis.com/v4/spreadsheets/abc?fields=x"),
    ).toBe(true);
    expect(
      isReadOnlySheetsUrl("https://sheets.googleapis.com/v4/spreadsheets/abc/values/Sheet1"),
    ).toBe(true);
  });

  it.each([
    "https://sheets.googleapis.com/v4/spreadsheets/abc:batchUpdate",
    "https://sheets.googleapis.com/v4/spreadsheets/abc/values/Sheet1:append",
    "https://sheets.googleapis.com/v4/spreadsheets/abc/values/Sheet1:clear",
    "https://sheets.googleapis.com/v4/spreadsheets/abc/values:batchUpdate",
    "https://sheets.googleapis.com/v4/spreadsheets/abc/developerMetadata/1",
  ])("rejects the write endpoint %s", (url) => {
    expect(isReadOnlySheetsUrl(url)).toBe(false);
  });
});

describe("GoogleSheetsReadOnlyClient", () => {
  it("requests only the read-only scope", () => {
    expect(SHEETS_READONLY_SCOPE).toBe(
      "https://www.googleapis.com/auth/spreadsheets.readonly",
    );
  });

  it("exposes no method capable of writing", () => {
    const client = new GoogleSheetsReadOnlyClient({ tokenProvider: okToken });
    const surface = client as unknown as Record<string, unknown>;
    for (const forbidden of [
      "update",
      "append",
      "clear",
      "batchUpdate",
      "write",
      "setValues",
      "deleteSheet",
      "createSheet",
    ]) {
      expect(surface[forbidden]).toBeUndefined();
    }
  });

  it("issues a GET for spreadsheet metadata", async () => {
    const { fetch, calls } = recordingFetch({
      spreadsheetId: "abc",
      properties: { title: "Effitex leady v3" },
      sheets: [{ properties: { title: "MIKESKA FIRMY LEADY", sheetId: 1 } }],
    });
    const client = new GoogleSheetsReadOnlyClient({ tokenProvider: okToken, fetchImpl: fetch });

    const result = await client.getSpreadsheetMetadata("abc");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.title).toBe("Effitex leady v3");
    expect(result.value.tabs[0]?.title).toBe("MIKESKA FIRMY LEADY");

    expect(calls).toHaveLength(1);
    expect(calls[0]?.method).toBe("GET");
    expect(isReadOnlySheetsUrl(calls[0]!.url)).toBe(true);
  });

  it("issues a GET for values and quotes awkward sheet titles", async () => {
    const { fetch, calls } = recordingFetch({ values: [["Name", "Email"], ["Alza", "a@a.cz"]] });
    const client = new GoogleSheetsReadOnlyClient({ tokenProvider: okToken, fetchImpl: fetch });

    const result = await client.getSheetValues("abc", "!! BARTAK FIRMY LEADYY");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.rows).toHaveLength(2);

    expect(calls[0]?.method).toBe("GET");
    expect(isReadOnlySheetsUrl(calls[0]!.url)).toBe(true);
    // The "!!" prefix and the spaces must survive as an encoded, quoted range.
    expect(calls[0]!.url).toContain(encodeURIComponent("'!! BARTAK FIRMY LEADYY'"));
  });

  it("never touches the network when credentials are missing", async () => {
    const fetchImpl = vi.fn<SheetsFetch>();
    const client = new GoogleSheetsReadOnlyClient({
      tokenProvider: missingToken,
      fetchImpl: fetchImpl as unknown as SheetsFetch,
    });

    const result = await client.getSpreadsheetMetadata("abc");
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.kind).toBe("MISSING_CREDENTIALS");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it.each([
    [403, "FORBIDDEN"],
    [404, "NOT_FOUND"],
    [429, "RATE_LIMITED"],
    [401, "AUTH_FAILED"],
    [500, "TRANSPORT_ERROR"],
  ])("maps HTTP %s to %s", async (status, kind) => {
    const { fetch } = recordingFetch({ error: { message: "nope" } }, status as number);
    const client = new GoogleSheetsReadOnlyClient({ tokenProvider: okToken, fetchImpl: fetch });
    const result = await client.getSpreadsheetMetadata("abc");
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.kind).toBe(kind);
  });

  it("normalizes ragged value rows into strings", async () => {
    const { fetch } = recordingFetch({ values: [["a"], ["b", "c"]] });
    const client = new GoogleSheetsReadOnlyClient({ tokenProvider: okToken, fetchImpl: fetch });
    const result = await client.getSheetValues("abc", "Sheet1");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.rows).toEqual([["a"], ["b", "c"]]);
  });
});
