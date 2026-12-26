import { NextResponse } from "next/server";
import { GOOGLE_SESSION_COOKIE, googleSessionCookieOptions } from "@/lib/google-oauth";

export async function POST() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(GOOGLE_SESSION_COOKIE, "", { ...googleSessionCookieOptions, maxAge: 0 });
  return response;
}
