import { NextResponse } from "next/server";
import { getGoogleSessionFromCookies, isGoogleOAuthConfigured } from "@/lib/google-oauth";

export async function GET() {
  const session = await getGoogleSessionFromCookies();
  return NextResponse.json({ configured: isGoogleOAuthConfigured(), connected: Boolean(session), email: session?.email ?? null });
}
