import { NextResponse } from "next/server";
import {
  ACCESS_COOKIE_NAME,
  createAccessToken,
  hasBetaAccessConfiguration,
  hasValidInviteCode,
} from "../../../access/token";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as { code?: unknown } | null;
  const code = typeof body?.code === "string" ? body.code.trim() : "";
  if (!hasBetaAccessConfiguration() || code.length === 0 || !await hasValidInviteCode(code)) {
    return NextResponse.json({ messageKey: "invalid_invite" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }

  const token = await createAccessToken(process.env.UNREADY_ACCESS_SECRET!);
  const response = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  response.cookies.set(ACCESS_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return response;
}
