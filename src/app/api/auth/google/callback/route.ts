import { NextResponse } from "next/server";
import { createOAuthClient, encryptGoogleSession, getOAuthRedirectUri, GOOGLE_SESSION_COOKIE, GOOGLE_STATE_COOKIE, googleSessionCookieOptions, isGoogleOAuthConfigured } from "@/lib/google-oauth";
import { google } from "googleapis";

export async function GET(request: Request) {
  const fail = () => NextResponse.redirect(new URL("/?mode=LIVE&oauth=error", request.url));
  if (!isGoogleOAuthConfigured()) return fail();
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const stateCookie = request.headers.get("cookie")?.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${GOOGLE_STATE_COOKIE}=`))?.slice(GOOGLE_STATE_COOKIE.length + 1);
  if (!code || !state || !stateCookie || state !== decodeURIComponent(stateCookie)) return fail();
  try {
    const auth = createOAuthClient(getOAuthRedirectUri(request.url));
    const { tokens } = await auth.getToken(code);
    auth.setCredentials(tokens);
    const userInfo = await google.oauth2({ version: "v2", auth }).userinfo.get();
    const email = userInfo.data.email;
    if (!email || !tokens.access_token) return fail();
    const response = NextResponse.redirect(new URL("/?mode=LIVE&oauth=connected", request.url));
    response.cookies.set(GOOGLE_SESSION_COOKIE, encryptGoogleSession({ email, name: userInfo.data.name ?? undefined, accessToken: tokens.access_token, refreshToken: tokens.refresh_token ?? undefined, expiryDate: tokens.expiry_date ?? undefined }), googleSessionCookieOptions);
    response.cookies.set(GOOGLE_STATE_COOKIE, "", { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 0 });
    return response;
  } catch { return fail(); }
}
