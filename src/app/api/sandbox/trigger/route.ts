import { IncidentStatus, IncidentType, TriggerSource } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { calculateRevenueAtRisk } from "@/lib/agent/read-tools";
import { prisma } from "@/lib/db";
import { SANDBOX_SCENARIOS } from "@/lib/sandbox-seed";

const bodySchema = z.object({ scenario: z.enum(["FALSE_CONTENT_ID", "YELLOW_DOLLAR", "FAST_REUPLOADER"]) });
const impactFactors = { FALSE_CONTENT_ID: 1, YELLOW_DOLLAR: 0.7, FAST_REUPLOADER: 0.35 } as const;
const openStatuses = [IncidentStatus.DETECTED, IncidentStatus.INVESTIGATING, IncidentStatus.WAITING_APPROVAL];

export async function POST(request: Request) {
  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await request.json());
  } catch (error) {
    return NextResponse.json({ error: error instanceof z.ZodError ? error.flatten() : "Invalid JSON body" }, { status: 400 });
  }
  const scenario = SANDBOX_SCENARIOS[body.scenario];
  const type = body.scenario as IncidentType;
  const video = await prisma.video.findUnique({ where: { externalVideoId: scenario.targetExternalVideoId } });
  if (!video) return NextResponse.json({ error: "Scenario video not found; reset the sandbox first" }, { status: 404 });
  const existing = await prisma.incident.findFirst({
    where: { videoId: video.id, type, status: { in: openStatuses } },
    orderBy: { createdAt: "desc" },
  });
  if (existing) return NextResponse.json({ incident: existing, video, reused: true });

  const risk = await calculateRevenueAtRisk({ videoId: video.id, impactFactor: impactFactors[body.scenario] });
  const [updatedVideo, incident] = await prisma.$transaction([
    prisma.video.update({ where: { id: video.id }, data: { monetizationStatus: scenario.monetizationStatus } }),
    prisma.incident.create({
      data: {
        videoId: video.id, type, status: IncidentStatus.DETECTED, triggerSource: TriggerSource.SANDBOX_SIMULATOR,
        summary: scenario.summary, rawPayloadJson: scenario.rawPayloadJson,
        revenueAtRiskPerHour: risk.revenueAtRiskPerHourIdr, rpmUsedIdr: risk.effectiveRpmIdr, rpmSource: risk.rpmSource,
      },
    }),
  ]);
  return NextResponse.json({ incident, video: updatedVideo, reused: false }, { status: 201 });
}
