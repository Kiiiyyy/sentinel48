import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { google } from "googleapis";

export type GoogleSession = { email: string; name?: string; accessToken: string; refreshToken?: string; expiryDate?: number };
export const GOOGLE_SESSION_COOKIE = "s48_google_oauth";
export const GOOGLE_STATE_COOKIE = "s48_oauth_state";
const maxAge = 7 * 24 * 60 * 60;

export function isGoogleOAuthConfigured() { return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET); }
export function getOAuthRedirectUri(requestUrl: string) { return `${new URL(requestUrl).origin}/api/auth/google/callback`; }
export function createOAuthClient(redirectUri?: string) {
  if (!isGoogleOAuthConfigured()) throw new Error("Google OAuth is not configured");
  return new google.auth.OAuth2(process.env.GOOGLE_CLIENT_ID, process.env.GOOGLE_CLIENT_SECRET, redirectUri);
}
function encryptionKey() {
  const secret = process.env.OAUTH_SESSION_SECRET || process.env.NEXTAUTH_SECRET || process.env.GOOGLE_CLIENT_SECRET;
  if (!secret) throw new Error("OAuth session encryption secret is not configured");
  return createHash("sha256").update(secret).digest();
}
export function encryptGoogleSession(session: GoogleSession) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(session), "utf8"), cipher.final()]);
  return [iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), encrypted.toString("base64url")].join(".");
}
export function decryptGoogleSession(value: string): GoogleSession | null {
  try {
    const [ivPart, tagPart, dataPart] = value.split(".");
    if (!ivPart || !tagPart || !dataPart) return null;
    const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(ivPart, "base64url"));
    decipher.setAuthTag(Buffer.from(tagPart, "base64url"));
    const plain = Buffer.concat([decipher.update(Buffer.from(dataPart, "base64url")), decipher.final()]).toString("utf8");
    const session = JSON.parse(plain) as GoogleSession;
    return typeof session.email === "string" && typeof session.accessToken === "string" ? session : null;
  } catch { return null; }
}
export async function getGoogleSessionFromCookies() {
  const jar = await cookies();
  const value = jar.get(GOOGLE_SESSION_COOKIE)?.value;
  return value ? decryptGoogleSession(value) : null;
}
export async function getAuthorizedOAuthClient() {
  const session = await getGoogleSessionFromCookies();
  if (!session || !isGoogleOAuthConfigured()) return null;
  const auth = createOAuthClient();
  auth.setCredentials({ access_token: session.accessToken, refresh_token: session.refreshToken, expiry_date: session.expiryDate });
  return { auth, session };
}
export const googleSessionCookieOptions = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge };
