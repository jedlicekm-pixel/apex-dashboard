/**
 * Reading source files in structural tests.
 *
 * Several guards assert that a symbol is absent from a module. Asserting against
 * the raw text is wrong: these modules document the bug they fixed, so the old
 * field name legitimately appears in a doc comment. `readCode` strips comments
 * first, so the assertions are about CODE and a future author can keep writing
 * honest comments without breaking the suite.
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/** Raw file contents, comments included. */
export function readSource(relativePath: string): string {
  return readFileSync(resolve(process.cwd(), relativePath), "utf8");
}

/**
 * File contents with block and line comments removed.
 *
 * The lookbehind on `//` keeps protocol-relative text like `http://…` intact,
 * which matters for `xmlns` attributes and doc links.
 */
export function readCode(relativePath: string): string {
  return readSource(relativePath)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(?<!:)\/\/.*$/gm, "")
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "");
}
