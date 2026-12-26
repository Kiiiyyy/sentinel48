import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { createOAuthClient, getOAuthRedirectUri, GOOGLE_STATE_COOKIE, isGoogleOAuthConfigured } from "@/lib/google-oauth";

export async function GET(request: Request) {
  const fallback = new URL("/?mode=LIVE&oauth=not_configured", request.url);
  if (!isGoogleOAuthConfigured()) return NextResponse.redirect(fallback);
  const state = randomBytes(32).toString("base64url");
  const authUrl = createOAuthClient(getOAuthRedirectUri(request.url)).generateAuthUrl({
    access_type: "offline", prompt: "consent", state,
    scope: ["openid", "email", "profile", "https://www.googleapis.com/auth/youtube.force-ssl", "https://www.googleapis.com/auth/gmail.readonly"],
  });
  const response = NextResponse.redirect(authUrl);
  response.cookies.set(GOOGLE_STATE_COOKIE, state, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 600 });
  return response;
}
