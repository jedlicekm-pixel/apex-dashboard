import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

/** POST { password } → 200 + sets HTTP-only cookie, or 401. */
export async function POST(req: NextRequest) {
  let password = "";
  try {
    const body = await req.json();
    password = String(body?.password ?? "");
  } catch {
    return NextResponse.json({ ok: false, error: "bad-body" }, { status: 400 });
  }
  if (!process.env.APP_PASSWORD || !process.env.AUTH_TOKEN) {
    return NextResponse.json(
      { ok: false, error: "server-misconfigured" },
      { status: 500 },
    );
  }
  if (password !== process.env.APP_PASSWORD) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set("apex-auth", process.env.AUTH_TOKEN, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 90, // 90 days
    path: "/",
  });
  return res;
}

/** GET /api/login/logout via DELETE for a simple logout button. */
export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set("apex-auth", "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 0,
    path: "/",
  });
  return res;
}
