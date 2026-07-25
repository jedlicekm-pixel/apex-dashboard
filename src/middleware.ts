import { NextRequest, NextResponse } from "next/server";

/**
 * Single-user password gate.
 *
 * Allowed without a cookie:
 *   - /login  (the gate UI)
 *   - /api/login  (POST password → set cookie)
 *   - Next.js framework assets (_next, favicon, static)
 *   - /seed/*  (bundled CSV / JSON used by auto-importers and syncers)
 *
 * Everything else requires the `apex-auth` cookie to match
 * `process.env.AUTH_TOKEN`. The cookie is set HTTP-only by /api/login
 * after the password matches `process.env.APP_PASSWORD`.
 */
export function middleware(req: NextRequest) {
  const token = req.cookies.get("apex-auth")?.value;
  const expected = process.env.AUTH_TOKEN;
  if (expected && token === expected) return NextResponse.next();
  const url = req.nextUrl.clone();
  // Avoid redirect loop on the login page itself.
  if (url.pathname === "/login") return NextResponse.next();
  url.pathname = "/login";
  url.searchParams.set("next", req.nextUrl.pathname);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    // Run on everything EXCEPT static assets and the login API.
    "/((?!api/login|_next/static|_next/image|favicon.ico|seed/).*)",
  ],
};
