import { RpmSource } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/db";

export const queryLicenseVaultSchema = z.object({
  channelId: z.string().min(1),
  assetQuery: z.string().min(1),
});

export async function queryLicenseVault(input: z.infer<typeof queryLicenseVaultSchema>) {
  const { channelId, assetQuery } = queryLicenseVaultSchema.parse(input);
  const records = await prisma.licenseVault.findMany({
    where: {
      channelId,
      OR: ["assetTitle", "artistOrCreator", "provider", "licenseCode"].map((field) => ({
        [field]: { contains: assetQuery, mode: "insensitive" },
      })),
    },
  });
  const now = new Date();
  const licenses = records.map((license) => ({
    ...license,
    isActive: !license.validUntil || license.validUntil >= now,
  }));
  return { matched: licenses.length > 0, count: licenses.length, licenses };
}

export const inspectVideoTranscriptSchema = z.object({
  videoId: z.string().min(1),
  startSec: z.number().nonnegative().optional(),
  endSec: z.number().nonnegative().optional(),
  scanTriggerWords: z.boolean().default(false),
}).refine((value) => value.startSec === undefined || value.endSec === undefined || value.startSec <= value.endSec, {
  message: "startSec must be less than or equal to endSec",
});

const triggerKeywords = [
  "pembunuhan", "sadis", "darah", "berdarah", "kriminal", "kekerasan", "mayat", "senjata",
  "bunuh diri", "narkoba", "teror", "murder", "blood", "graphic violence",
];

type TranscriptSegment = { startSec: number; endSec: number; text: string };

function parseTranscript(value: unknown): TranscriptSegment[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): TranscriptSegment[] => {
    if (!entry || typeof entry !== "object") return [];
    const segment = entry as Record<string, unknown>;
    if (typeof segment.startSec !== "number" || typeof segment.endSec !== "number" || typeof segment.text !== "string") return [];
    return [{ startSec: segment.startSec, endSec: segment.endSec, text: segment.text }];
  });
}

export async function inspectVideoTranscript(input: z.infer<typeof inspectVideoTranscriptSchema>) {
  const { videoId, startSec, endSec, scanTriggerWords } = inspectVideoTranscriptSchema.parse(input);
  const video = await prisma.video.findFirst({ where: { id: videoId } }) ??
    await prisma.video.findFirst({ where: { externalVideoId: videoId } });
  if (!video) throw new Error(`Video not found: ${videoId}`);

  let segments = parseTranscript(video.transcriptJson);
  if (startSec !== undefined || endSec !== undefined) {
    const start = startSec ?? 0;
    const end = endSec ?? Number.POSITIVE_INFINITY;
    segments = segments.filter((segment) => segment.startSec <= end && segment.endSec >= start);
  }
  const searchableText = [video.title, ...video.tags, ...segments.map((segment) => segment.text)].join(" ").toLowerCase();
  const flaggedKeywords = triggerKeywords.filter((keyword) => searchableText.includes(keyword));
  const introRiskDetected = flaggedKeywords.length > 0 && segments.some((segment) => segment.startSec <= 35 &&
    triggerKeywords.some((keyword) => segment.text.toLowerCase().includes(keyword)));
  return {
    videoTitle: video.title,
    tags: video.tags,
    segments: scanTriggerWords && startSec === undefined && endSec === undefined
      ? segments.map((segment) => ({ ...segment, isIntro: segment.startSec <= 35 }))
      : segments,
    flaggedKeywords,
    introRiskDetected,
    contextSummary: flaggedKeywords.length
      ? `Potential ad-suitability terms found: ${flaggedKeywords.join(", ")}.`
      : "No configured ad-suitability trigger keywords found in the inspected content.",
  };
}

export const checkClaimantRegistrySchema = z.object({ claimantName: z.string().min(1) });

export async function checkClaimantRegistry(input: z.infer<typeof checkClaimantRegistrySchema>) {
  const { claimantName } = checkClaimantRegistrySchema.parse(input);
  const claimant = await prisma.claimantRegistry.findFirst({
    where: { claimantName: { equals: claimantName, mode: "insensitive" } },
  });
  if (!claimant) return {
    found: false as const, claimantName, riskLevel: "UNKNOWN" as const, falseClaimRate: 0,
    totalReports: 0, notes: "No prior reports found in Sentinel48 watchlist.",
  };
  return {
    found: true as const, claimantName: claimant.claimantName, riskLevel: claimant.riskLevel,
    falseClaimRate: claimant.falseClaimRate, totalReports: claimant.totalReports, notes: claimant.notes,
  };
}

export const calculateRevenueAtRiskSchema = z.object({
  videoId: z.string().min(1),
  impactFactor: z.number().min(0),
  manualRpmIdr: z.number().int().nonnegative().optional(),
});

export async function calculateRevenueAtRisk(input: z.infer<typeof calculateRevenueAtRiskSchema>) {
  const { videoId, impactFactor, manualRpmIdr } = calculateRevenueAtRiskSchema.parse(input);
  const video = await prisma.video.findUnique({ where: { id: videoId }, include: { channel: true } });
  if (!video) throw new Error(`Video not found: ${videoId}`);
  const effectiveRpmIdr = manualRpmIdr ?? video.channel.defaultRpmIdr;
  const rpmSource = manualRpmIdr !== undefined
    ? RpmSource.MANUAL
    : video.channel.isMonetized ? RpmSource.ANALYTICS_API : RpmSource.NICHE_FALLBACK;
  const revenueAtRiskPerHourIdr = Math.round((video.viewsPerHour / 1000) * effectiveRpmIdr * impactFactor);
  return {
    videoId: video.id, viewsPerHour: video.viewsPerHour, impactFactor, effectiveRpmIdr, rpmSource,
    revenueAtRiskPerHourIdr, projected24hLossIdr: revenueAtRiskPerHourIdr * 24,
  };
}
