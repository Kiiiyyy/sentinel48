import { AppMode, IncidentStatus, IncidentType, MonetizationStatus, TriggerSource, type Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { calculateRevenueAtRisk } from "@/lib/agent/read-tools";
import { prisma } from "@/lib/db";
import { ensureLiveChannel } from "@/lib/live-channel";

const schema = z.object({ subject: z.string().min(1).max(500), body: z.string().min(1).max(20000), youtubeUrlOrId: z.string().optional() });
function extractId(value?: string | null) {
  if (!value) return null;
  const text = value.trim();
  if (/^[\w-]{11}$/.test(text)) return text;
  try {
    const url = new URL(text);
    const id = url.hostname === "youtu.be" ? url.pathname.split("/").filter(Boolean)[0] : url.pathname === "/watch" ? url.searchParams.get("v") : url.pathname.match(/^\/(?:shorts|embed)\/([^/?]+)/)?.[1];
    return id && /^[\w-]{11}$/.test(id) ? id : null;
  } catch { return null; }
}
function firstMatch(text: string, patterns: RegExp[]) { for (const pattern of patterns) { const match = text.match(pattern); if (match?.[1]?.trim()) return match[1].trim(); } return null; }

export async function POST(request: Request) {
  let input: z.infer<typeof schema>;
  try { input = schema.parse(await request.json()); }
  catch (error) { return NextResponse.json({ error: error instanceof z.ZodError ? error.flatten() : "Invalid JSON body" }, { status: 400 }); }
  const text = `${input.subject}\n${input.body}`;
  const lower = text.toLowerCase();
  const incidentType: IncidentType = /(copyright|claim|content\s*id|hak cipta|klaim)/i.test(lower) ? "FALSE_CONTENT_ID"
    : /(reupload|re-upload|matched|match|copied|copy|unggah ulang)/i.test(lower) ? "FAST_REUPLOADER" : "YELLOW_DOLLAR";
  const claimantName = firstMatch(text, [/(?:claimant|claimed by|pengklaim|pemegang hak)\s*[:\-]\s*([^\r\n]+)/i]);
  const claimedAsset = firstMatch(text, [/(?:claimed asset|asset|konten yang diklaim|karya)\s*[:\-]\s*([^\r\n]+)/i]);
  const timestampRange = firstMatch(text, [/((?:\d{1,2}:)?\d{1,2}:\d{2}\s*(?:[-–]\s*(?:\d{1,2}:)?\d{1,2}:\d{2})?)/]);
  const urlCandidates = [input.youtubeUrlOrId, ...input.body.match(/https?:\/\/[^\s<>"']+/g) ?? []];
  const externalVideoId = urlCandidates.map((candidate) => extractId(candidate)).find(Boolean) ?? `LIVE_EMAIL_${Date.now().toString(36).toUpperCase()}`;
  const channel = await ensureLiveChannel();
  const title = firstMatch(text, [/(?:video title|judul video|video)\s*[:\-]\s*([^\r\n]+)/i]) ?? `Email alert: ${input.subject.slice(0, 140)}`;
  const description = input.body.slice(0, 4000);
  const transcriptJson = [{ startSec: 0, endSec: 35, text: description.slice(0, 3000) }] as Prisma.InputJsonArray;
  const video = await prisma.video.upsert({
    where: { externalVideoId },
    update: { channelId: channel.id, title, description, tags: [], viewsPerHour: 250, mode: AppMode.LIVE, monetizationStatus: incidentType === "FALSE_CONTENT_ID" ? MonetizationStatus.CLAIMED : incidentType === "YELLOW_DOLLAR" ? MonetizationStatus.YELLOW : MonetizationStatus.GREEN, transcriptJson },
    create: { externalVideoId, channelId: channel.id, title, description, tags: [], viewsPerHour: 250, publishedAt: new Date(), mode: AppMode.LIVE, monetizationStatus: incidentType === "FALSE_CONTENT_ID" ? MonetizationStatus.CLAIMED : incidentType === "YELLOW_DOLLAR" ? MonetizationStatus.YELLOW : MonetizationStatus.GREEN, transcriptJson },
  });
  const impactFactor = incidentType === "FALSE_CONTENT_ID" ? 1 : incidentType === "YELLOW_DOLLAR" ? 0.7 : 0.35;
  const revenue = await calculateRevenueAtRisk({ videoId: video.id, impactFactor });
  const parsedFields = { incidentType, claimantName, claimedAsset, timestampRange, externalVideoId };
  const incident = await prisma.incident.create({ data: {
    videoId: video.id, type: incidentType, status: IncidentStatus.DETECTED, triggerSource: TriggerSource.GMAIL_WEBHOOK,
    summary: `Parsed YouTube email alert: ${input.subject}`,
    rawPayloadJson: { subject: input.subject, body: input.body, ...parsedFields },
    revenueAtRiskPerHour: revenue.revenueAtRiskPerHourIdr, rpmUsedIdr: revenue.effectiveRpmIdr, rpmSource: revenue.rpmSource,
  } });
  return NextResponse.json({ incident, video, parsedFields }, { status: 201 });
}
