/**
 * Google service-account authentication for the Sheets integration.
 *
 * READ-ONLY BY CONSTRUCTION: the only scope ever requested is
 * `spreadsheets.readonly`. Even if the service account has been granted Editor
 * permission on the spreadsheet, a token minted here cannot be used to write —
 * Google rejects write calls made with a readonly-scoped token. Read-only is
 * therefore enforced at the credential layer, not just by careful coding.
 *
 * Secrets are read through `readSecret()` and used immediately. They are never
 * stored on an object, returned, or logged.
 */

import { JWT } from "google-auth-library";
import { normalizePrivateKey, readSecret, SHEETS_ENV } from "@/server/config/env";

/** The only scope this project requests. Do not widen it. */
export const SHEETS_READONLY_SCOPE =
  "https://www.googleapis.com/auth/spreadsheets.readonly";

export type AccessTokenResult =
  | { readonly ok: true; readonly token: string; readonly serviceAccountEmail: string }
  | {
      readonly ok: false;
      readonly reason: "MISSING_CREDENTIALS" | "AUTH_FAILED";
      /** Safe to log and to return over the API — contains no secret material. */
      readonly detail: string;
      readonly missingEnv?: readonly string[];
    };

/** A function that yields a bearer token. Injectable so tests need no secrets. */
export type AccessTokenProvider = () => Promise<AccessTokenResult>;

/**
 * Mint a read-only access token from the service-account credentials in this
 * project's environment.
 *
 * Never falls back to credentials from anywhere else, and never creates new
 * credentials: missing configuration is reported, not worked around.
 */
export const getReadOnlyAccessToken: AccessTokenProvider = async () => {
  const email = readSecret(SHEETS_ENV.serviceAccountEmail);
  const key = readSecret(SHEETS_ENV.privateKey);

  const missingEnv: string[] = [];
  if (!email) missingEnv.push(SHEETS_ENV.serviceAccountEmail);
  if (!key) missingEnv.push(SHEETS_ENV.privateKey);
  if (!email || !key) {
    return {
      ok: false,
      reason: "MISSING_CREDENTIALS",
      detail:
        "Google service-account credentials are not present in this project's " +
        `environment. Missing: ${missingEnv.join(", ")}.`,
      missingEnv,
    };
  }

  try {
    const client = new JWT({
      email,
      key: normalizePrivateKey(key),
      scopes: [SHEETS_READONLY_SCOPE],
    });
    const { token } = await client.getAccessToken();
    if (!token) {
      return {
        ok: false,
        reason: "AUTH_FAILED",
        detail: "Google returned no access token for the service account.",
      };
    }
    return { ok: true, token, serviceAccountEmail: email };
  } catch (error) {
    // Message only — a stack or a raw error object could echo key material.
    const message = error instanceof Error ? error.message : "unknown error";
    return {
      ok: false,
      reason: "AUTH_FAILED",
      detail: `Service-account token request failed: ${message}`,
    };
  }
};
