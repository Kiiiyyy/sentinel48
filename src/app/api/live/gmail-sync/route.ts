import { NextResponse } from "next/server";
import { google } from "googleapis";
import { getAuthorizedOAuthClient } from "@/lib/google-oauth";
import { parseAndCreateEmailIncident } from "@/lib/email-alert-parser";
import { prisma } from "@/lib/db";

const query = '(from:youtube.com OR subject:YouTube OR subject:"Copyright claim" OR subject:"Sentinel48") (copyright OR claim OR "Content ID" OR monetization OR "limited ads" OR "dolar kuning" OR "hak cipta")';
function decode(data?: string) { return data ? Buffer.from(data.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8") : ""; }
function getPartBody(parts: Array<{ mimeType?: string | null; body?: { data?: string | null } | null; parts?: unknown[] }> | undefined, mime: string): string {
  for (const part of parts ?? []) {
    if (part.mimeType === mime && part.body?.data) return decode(part.body.data);
    const nested = getPartBody(Array.isArray(part.parts) ? part.parts as typeof parts : undefined, mime);
    if (nested) return nested;
  }
  return "";
}
function stripHtml(html: string) { return html.replace(/<\s*br\s*\/?\s*>/gi, "\n").replace(/<\/(?:p|div|li|tr)>/gi, "\n").replace(/<[^>]*>/g, " ").replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&#39;/gi, "'").replace(/&quot;/gi, '"').replace(/[ \t]+/g, " ").trim(); }
function decodeHeader(value: string) {
  return value.replace(/=\?([^?]+)\?([bq])\?([^?]*)\?=/gi, (_all, charset: string, encoding: string, data: string) => {
    try {
      const bytes = encoding.toLowerCase() === "b" ? Buffer.from(data, "base64") : Buffer.from(data.replace(/_/g, " ").replace(/=([\da-f]{2})/gi, (_match, hex: string) => String.fromCharCode(parseInt(hex, 16))), "binary");
      return new TextDecoder(charset).decode(bytes);
    } catch { return data; }
  });
}

export async function POST() {
  const authorized = await getAuthorizedOAuthClient();
  if (!authorized) return NextResponse.json({ error: "Google account is not connected" }, { status: 401 });
  const gmail = google.gmail({ version: "v1", auth: authorized.auth });
  try {
    const listed = await gmail.users.messages.list({ userId: "me", maxResults: 5, q: query });
    const messages = listed.data.messages ?? [];
    const existing = await prisma.incident.findMany({ where: { video: { mode: "LIVE" } }, select: { rawPayloadJson: true } });
    const importedIds = new Set(existing.map(({ rawPayloadJson }) => rawPayloadJson && typeof rawPayloadJson === "object" && !Array.isArray(rawPayloadJson) && typeof (rawPayloadJson as Record<string, unknown>).gmailMessageId === "string" ? (rawPayloadJson as Record<string, string>).gmailMessageId : null).filter((id): id is string => Boolean(id)));
    let importedCount = 0;
    let skippedCount = 0;
    const incidents = [];
    for (const reference of messages) {
      if (!reference.id || importedIds.has(reference.id)) { skippedCount++; continue; }
      const response = await gmail.users.messages.get({ userId: "me", id: reference.id, format: "full" });
      const payload = response.data.payload;
      const headers = payload?.headers ?? [];
      const subject = decodeHeader(headers.find((header) => header.name?.toLowerCase() === "subject")?.value ?? "YouTube notification");
      let body = payload?.mimeType === "text/plain" ? decode(payload.body?.data ?? undefined) : "";
      if (!body) body = getPartBody(payload?.parts as Parameters<typeof getPartBody>[0], "text/plain");
      if (!body) {
        const html = payload?.mimeType === "text/html" ? decode(payload.body?.data ?? undefined) : getPartBody(payload?.parts as Parameters<typeof getPartBody>[0], "text/html");
        body = stripHtml(html);
      }
      if (!body) body = subject;
      const result = await parseAndCreateEmailIncident({ subject, body, gmailMessageId: reference.id });
      importedIds.add(reference.id);
      incidents.push(result.incident);
      importedCount++;
    }
    return NextResponse.json({ importedCount, skippedCount, incidents });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Gmail sync failed" }, { status: 502 });
  }
}
