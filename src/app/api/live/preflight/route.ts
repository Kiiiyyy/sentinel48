import { AppMode, IncidentStatus, IncidentType, MonetizationStatus, TriggerSource, type Prisma } from "@prisma/client";
import { google } from "googleapis";
import { NextResponse } from "next/server";
import { z } from "zod";
import { calculateRevenueAtRisk } from "@/lib/agent/read-tools";
import { prisma } from "@/lib/db";
import { ensureLiveChannel } from "@/lib/live-channel";

const schema = z.object({
  youtubeUrlOrId: z.string().min(1),
  manualRpmIdr: z.number().int().min(1000).max(500000).optional(),
  transcriptSnippet: z.string().max(4000).optional(),
  auditType: z.enum(["YELLOW_DOLLAR", "FALSE_CONTENT_ID"]).default("YELLOW_DOLLAR"),
  claimantName: z.string().optional(),
  claimedAsset: z.string().optional(),
});

function extractId(value: string) {
  const trimmed = value.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(trimmed)) return trimmed;
  try {
    const url = new URL(trimmed);
    const candidate = url.hostname === "youtu.be" ? url.pathname.split("/").filter(Boolean)[0]
      : url.pathname === "/watch" ? url.searchParams.get("v")
        : url.pathname.match(/^\/(?:shorts|embed)\/([^/?]+)/)?.[1];
    return candidate && /^[A-Za-z0-9_-]{11}$/.test(candidate) ? candidate : null;
  } catch { return null; }
}

type Metadata = { title: string; description: string; tags: string[]; thumbnailUrl: string | null; publishedAt: Date; viewsCount: number; channelTitle: string; metadataSource: string };

async function fetchMetadata(videoId: string): Promise<Metadata | null> {
  const key = process.env.YOUTUBE_API_KEY;
  if (key) {
    try {
      const response = await google.youtube("v3").videos.list({ part: ["snippet", "statistics"], id: [videoId], key });
      const item = response.data.items?.[0];
      if (item?.snippet) return {
        title: item.snippet.title ?? "Untitled YouTube video", description: item.snippet.description ?? "",
        tags: item.snippet.tags ?? [], thumbnailUrl: item.snippet.thumbnails?.high?.url ?? item.snippet.thumbnails?.default?.url ?? null,
        publishedAt: item.snippet.publishedAt ? new Date(item.snippet.publishedAt) : new Date(),
        viewsCount: Number(item.statistics?.viewCount ?? 0), channelTitle: item.snippet.channelTitle ?? "YouTube channel",
        metadataSource: "YOUTUBE_DATA_API_V3",
      };
    } catch { /* Fall through to the public oEmbed response. */ }
  }
  try {
    const response = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) return null;
    const data = await response.json() as { title?: string; author_name?: string; thumbnail_url?: string };
    if (!data.title) return null;
    return { title: data.title, description: "Metadata terbatas dari YouTube oEmbed.", tags: [], thumbnailUrl: data.thumbnail_url ?? null, publishedAt: new Date(), viewsCount: 0, channelTitle: data.author_name ?? "YouTube channel", metadataSource: "YOUTUBE_OEMBED_FALLBACK" };
  } catch { return null; }
}

export async function POST(request: Request) {
  let input: z.infer<typeof schema>;
  try { input = schema.parse(await request.json()); }
  catch (error) { return NextResponse.json({ error: error instanceof z.ZodError ? error.flatten() : "Invalid JSON body" }, { status: 400 }); }
  const externalVideoId = extractId(input.youtubeUrlOrId);
  if (!externalVideoId) return NextResponse.json({ error: "Could not extract a valid 11-character YouTube video ID" }, { status: 400 });
  const metadata = await fetchMetadata(externalVideoId);
  if (!metadata) return NextResponse.json({ error: "YouTube metadata is unavailable for this video" }, { status: 404 });
  const channel = await ensureLiveChannel();
  const ageHours = Math.max(1, (Date.now() - metadata.publishedAt.getTime()) / 3_600_000);
  const viewsPerHour = Math.max(250, Math.round(metadata.viewsCount / ageHours));
  const text = (input.transcriptSnippet || `${metadata.title}. ${metadata.description.slice(0, 3000)}`).slice(0, 4000);
  const transcriptJson = [{ startSec: 0, endSec: 35, text }] as Prisma.InputJsonArray;
  const status = input.auditType === "FALSE_CONTENT_ID" ? MonetizationStatus.CLAIMED : MonetizationStatus.YELLOW;
  const video = await prisma.video.upsert({
    where: { externalVideoId },
    update: { channelId: channel.id, title: metadata.title, description: metadata.description, tags: metadata.tags, thumbnailUrl: metadata.thumbnailUrl, publishedAt: metadata.publishedAt, viewsCount: metadata.viewsCount, viewsPerHour, transcriptJson, mode: AppMode.LIVE, monetizationStatus: status },
    create: { externalVideoId, channelId: channel.id, title: metadata.title, description: metadata.description, tags: metadata.tags, thumbnailUrl: metadata.thumbnailUrl, publishedAt: metadata.publishedAt, viewsCount: metadata.viewsCount, viewsPerHour, transcriptJson, mode: AppMode.LIVE, monetizationStatus: status },
  });
  const incidentType = input.auditType as IncidentType;
  const impactFactor = input.auditType === "FALSE_CONTENT_ID" ? 1 : 0.7;
  const revenue = await calculateRevenueAtRisk({ videoId: video.id, impactFactor, manualRpmIdr: input.manualRpmIdr });
  const incident = await prisma.incident.create({ data: {
    videoId: video.id, type: incidentType, status: IncidentStatus.DETECTED, triggerSource: TriggerSource.PREFLIGHT_CHECK,
    summary: input.auditType === "FALSE_CONTENT_ID" ? `Pre-flight copyright claim audit for ${metadata.title}.` : `Pre-flight ad-suitability audit for ${metadata.title}.`,
    rawPayloadJson: { metadataSource: metadata.metadataSource, youtubeUrl: input.youtubeUrlOrId, claimantName: input.claimantName ?? null, claimedAsset: input.claimedAsset ?? null, authorName: metadata.channelTitle, impactFactor },
    revenueAtRiskPerHour: revenue.revenueAtRiskPerHourIdr, rpmUsedIdr: revenue.effectiveRpmIdr, rpmSource: revenue.rpmSource,
  } });
  return NextResponse.json({ incident, video, metadataSource: metadata.metadataSource }, { status: 201 });
}
