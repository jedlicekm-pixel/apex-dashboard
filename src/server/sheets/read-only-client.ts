/**
 * Google Sheets transport — READ ONLY.
 *
 * Read-only is enforced by four independent mechanisms, so no single mistake
 * can turn this into a writer:
 *   1. the OAuth scope is `spreadsheets.readonly` (see sheets/auth.ts);
 *   2. every request goes through one private `getJson()` helper that hardcodes
 *      `method: "GET"`;
 *   3. the request URL is checked against an allowlist of read-only endpoint
 *      shapes before it is issued, and a non-matching URL throws;
 *   4. the public interface exposes no method that could mutate anything —
 *      there is no update/append/clear/batchUpdate call to reach for.
 *
 * `fetch` is injectable so tests can assert the above without credentials and
 * without network access.
 */

import type { AccessTokenProvider } from "@/server/sheets/auth";
import { getReadOnlyAccessToken } from "@/server/sheets/auth";

const SHEETS_API_BASE = "https://sheets.googleapis.com/v4/spreadsheets";

/**
 * URL shapes this client may request. Anything else is a programming error.
 *   - spreadsheet metadata:  /v4/spreadsheets/{id}
 *   - cell values:           /v4/spreadsheets/{id}/values/{range}
 */
/*
 * A colon is excluded from every path segment on purpose. Google's mutating
 * calls are "custom methods" appended with a colon — `{id}:batchUpdate`,
 * `values/{range}:append`, `values/{range}:clear`. Allowing `:` inside a
 * segment would let all of those through the allowlist, which an earlier version
 * of this regex did. Legitimate ranges are passed through `encodeURIComponent`,
 * which encodes `:` as `%3A`, so a raw colon never appears in a valid read URL.
 */
const READ_ONLY_URL_PATTERNS: readonly RegExp[] = [
  /^https:\/\/sheets\.googleapis\.com\/v4\/spreadsheets\/[^/?:]+(\?[^#]*)?$/,
  /^https:\/\/sheets\.googleapis\.com\/v4\/spreadsheets\/[^/?:]+\/values\/[^/?:]+(\?[^#]*)?$/,
];

/**
 * Exported so the guard itself is directly testable: a test can assert that
 * `values:append`, `:clear` and `:batchUpdate` URLs are rejected.
 */
export function isReadOnlySheetsUrl(url: string): boolean {
  return READ_ONLY_URL_PATTERNS.some((pattern) => pattern.test(url));
}

export class SheetsWriteAttemptError extends Error {
  constructor(url: string) {
    super(
      `Refused to call the Sheets API: ${url} is not a read-only endpoint. ` +
        `This client may only read spreadsheet metadata and cell values.`,
    );
    this.name = "SheetsWriteAttemptError";
  }
}

export type SheetsFetch = (
  input: string,
  init?: { method?: string; headers?: Record<string, string> },
) => Promise<{
  ok: boolean;
  status: number;
  statusText?: string;
  text: () => Promise<string>;
}>;

export interface SheetTab {
  readonly title: string;
  readonly sheetId: number;
  readonly rowCount: number | null;
  readonly columnCount: number | null;
}

export interface SpreadsheetMetadata {
  readonly spreadsheetId: string;
  readonly title: string;
  readonly tabs: readonly SheetTab[];
}

export interface SheetValues {
  readonly sheetName: string;
  /** Raw grid, first row is normally the header. Ragged rows are possible. */
  readonly rows: readonly (readonly string[])[];
}

export type SheetsError =
  | { readonly kind: "MISSING_CREDENTIALS"; readonly detail: string; readonly missingEnv?: readonly string[] }
  | { readonly kind: "AUTH_FAILED"; readonly detail: string }
  | { readonly kind: "FORBIDDEN"; readonly detail: string }
  | { readonly kind: "NOT_FOUND"; readonly detail: string }
  | { readonly kind: "RATE_LIMITED"; readonly detail: string }
  | { readonly kind: "TRANSPORT_ERROR"; readonly detail: string };

export type SheetsResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: SheetsError };

export interface SheetsReadOnlyTransport {
  getSpreadsheetMetadata(spreadsheetId: string): Promise<SheetsResult<SpreadsheetMetadata>>;
  getSheetValues(spreadsheetId: string, sheetName: string): Promise<SheetsResult<SheetValues>>;
}

interface ClientOptions {
  readonly tokenProvider?: AccessTokenProvider;
  readonly fetchImpl?: SheetsFetch;
}

export class GoogleSheetsReadOnlyClient implements SheetsReadOnlyTransport {
  private readonly tokenProvider: AccessTokenProvider;
  private readonly fetchImpl: SheetsFetch;

  constructor(options: ClientOptions = {}) {
    this.tokenProvider = options.tokenProvider ?? getReadOnlyAccessToken;
    this.fetchImpl =
      options.fetchImpl ??
      ((input, init) => fetch(input, init) as unknown as ReturnType<SheetsFetch>);
  }

  /**
   * The single exit point to the network. Always GET; always allowlist-checked.
   */
  private async getJson<T>(url: string): Promise<SheetsResult<T>> {
    if (!READ_ONLY_URL_PATTERNS.some((p) => p.test(url))) {
      throw new SheetsWriteAttemptError(url);
    }

    const token = await this.tokenProvider();
    if (!token.ok) {
      return {
        ok: false,
        error:
          token.reason === "MISSING_CREDENTIALS"
            ? {
                kind: "MISSING_CREDENTIALS",
                detail: token.detail,
                missingEnv: token.missingEnv,
              }
            : { kind: "AUTH_FAILED", detail: token.detail },
      };
    }

    let response: Awaited<ReturnType<SheetsFetch>>;
    try {
      response = await this.fetchImpl(url, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token.token}`,
          Accept: "application/json",
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "unknown error";
      return { ok: false, error: { kind: "TRANSPORT_ERROR", detail: message } };
    }

    if (!response.ok) {
      // Google's error body can be long; keep a short, secret-free excerpt.
      const body = (await response.text().catch(() => "")).slice(0, 500);
      const detail = `HTTP ${response.status}${
        response.statusText ? ` ${response.statusText}` : ""
      }${body ? `: ${body}` : ""}`;
      if (response.status === 401) return { ok: false, error: { kind: "AUTH_FAILED", detail } };
      if (response.status === 403) return { ok: false, error: { kind: "FORBIDDEN", detail } };
      if (response.status === 404) return { ok: false, error: { kind: "NOT_FOUND", detail } };
      if (response.status === 429) return { ok: false, error: { kind: "RATE_LIMITED", detail } };
      return { ok: false, error: { kind: "TRANSPORT_ERROR", detail } };
    }

    try {
      const parsed = JSON.parse(await response.text()) as T;
      return { ok: true, value: parsed };
    } catch (error) {
      const message = error instanceof Error ? error.message : "unknown error";
      return {
        ok: false,
        error: { kind: "TRANSPORT_ERROR", detail: `Malformed JSON: ${message}` },
      };
    }
  }

  async getSpreadsheetMetadata(
    spreadsheetId: string,
  ): Promise<SheetsResult<SpreadsheetMetadata>> {
    // `fields` keeps the response small and, importantly, avoids pulling every
    // cell of a 2000+ row spreadsheet just to list the tabs.
    const fields = "spreadsheetId,properties.title,sheets.properties";
    const url =
      `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}` +
      `?fields=${encodeURIComponent(fields)}`;

    const result = await this.getJson<{
      spreadsheetId?: string;
      properties?: { title?: string };
      sheets?: {
        properties?: {
          title?: string;
          sheetId?: number;
          gridProperties?: { rowCount?: number; columnCount?: number };
        };
      }[];
    }>(url);
    if (!result.ok) return result;

    const tabs: SheetTab[] = (result.value.sheets ?? []).map((sheet) => ({
      title: sheet.properties?.title ?? "",
      sheetId: sheet.properties?.sheetId ?? -1,
      rowCount: sheet.properties?.gridProperties?.rowCount ?? null,
      columnCount: sheet.properties?.gridProperties?.columnCount ?? null,
    }));

    return {
      ok: true,
      value: {
        spreadsheetId: result.value.spreadsheetId ?? spreadsheetId,
        title: result.value.properties?.title ?? "",
        tabs,
      },
    };
  }

  async getSheetValues(
    spreadsheetId: string,
    sheetName: string,
  ): Promise<SheetsResult<SheetValues>> {
    // A bare sheet title as the A1 range returns the whole used grid. Titles
    // here contain spaces, "!!" and "-", so quoting + encoding is required.
    const range = `'${sheetName.replace(/'/g, "''")}'`;
    const url =
      `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}` +
      `/values/${encodeURIComponent(range)}` +
      `?majorDimension=ROWS&valueRenderOption=FORMATTED_VALUE`;

    const result = await this.getJson<{ values?: string[][] }>(url);
    if (!result.ok) return result;

    // Google omits trailing empty cells, so rows are ragged. Normalising the
    // width is the parser's job, not the transport's.
    const rows = (result.value.values ?? []).map((row) =>
      row.map((cell) => (cell == null ? "" : String(cell))),
    );
    return { ok: true, value: { sheetName, rows } };
  }
}
