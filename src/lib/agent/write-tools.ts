import { HitlDecision, IncidentStatus, MonetizationStatus } from "@prisma/client";
import { prisma } from "@/lib/db";

type ApprovedDecision = Extract<HitlDecision, "APPROVE_FULL" | "SAFE_FALLBACK">;
type Payload = {
  safeTitle?: string;
  safeTags?: string[];
  [key: string]: unknown;
};
type ExecutionInput = { incidentId: string; decision: ApprovedDecision; payload?: Payload };

function ticket(prefix: string) {
  return `${prefix}-S48-${Date.now().toString().slice(-6)}`;
}

async function incidentVideo(incidentId: string) {
  const incident = await prisma.incident.findUnique({ where: { id: incidentId }, include: { video: true } });
  if (!incident) throw new Error(`Incident not found: ${incidentId}`);
  return incident;
}

async function resolveIncident(incidentId: string) {
  await prisma.incident.update({
    where: { id: incidentId },
    data: { status: IncidentStatus.RESOLVED, resolvedAt: new Date() },
  });
}

export async function executeDisputeSubmission({ incidentId, decision, payload = {} }: ExecutionInput) {
  const incident = await incidentVideo(incidentId);
  const ticketId = ticket(decision === "APPROVE_FULL" ? "DISP" : "TRIM");
  await prisma.$transaction([
    prisma.video.update({ where: { id: incident.videoId }, data: { monetizationStatus: MonetizationStatus.GREEN } }),
    prisma.incident.update({ where: { id: incidentId }, data: { status: IncidentStatus.RESOLVED, resolvedAt: new Date() } }),
  ]);
  const evidenceBundle = {
    ticketId, incidentId, videoId: incident.video.externalVideoId, incidentType: incident.type,
    summary: incident.summary, payload,
  };
  return {
    executedAction: decision === "APPROVE_FULL" ? "FORMAL_LICENSE_FAIR_USE_DISPUTE" : "LOW_RISK_AUDIO_TRIM_MUTE",
    ticketId,
    ...(incident.video.mode === "LIVE" ? {
      studioDeepLink: `https://studio.youtube.com/video/${incident.video.externalVideoId}/copyright`,
      evidenceBundle,
    } : {}),
  };
}

export async function patchVideoMetadata({ incidentId, decision, payload = {} }: ExecutionInput) {
  const incident = await incidentVideo(incidentId);
  const video = incident.video;
  const previousMetadata = { title: video.title, tags: video.tags };
  const data = {
    ...(decision === "APPROVE_FULL" && payload.safeTitle !== undefined ? { title: payload.safeTitle } : {}),
    ...(payload.safeTags !== undefined ? { tags: payload.safeTags } : {}),
    monetizationStatus: MonetizationStatus.GREEN,
  };
  const updated = await prisma.$transaction(async (tx) => {
    const changed = await tx.video.update({ where: { id: video.id }, data });
    await tx.incident.update({ where: { id: incidentId }, data: { status: IncidentStatus.RESOLVED, resolvedAt: new Date() } });
    return changed;
  });
  return {
    executedAction: decision === "APPROVE_FULL" ? "PATCH_TITLE_AND_TAGS" : "PATCH_TAGS_ONLY",
    ticketId: ticket("META"), previousMetadata,
    updatedMetadata: { title: updated.title, tags: updated.tags }, mode: video.mode,
    ...(video.mode === "LIVE" ? {
      studioDeepLink: `https://studio.youtube.com/video/${video.externalVideoId}/edit`,
      copyReadyPatch: { safeTitle: updated.title, safeTags: updated.tags },
    } : {}),
  };
}

export async function issueReuploadTakedown({ incidentId, decision, payload = {} }: ExecutionInput) {
  const incident = await incidentVideo(incidentId);
  const ticketId = ticket(decision === "APPROVE_FULL" ? "DMCA" : "MON");
  await resolveIncident(incidentId);
  return {
    executedAction: decision === "APPROVE_FULL" ? "STRUCTURED_COPYRIGHT_TAKEDOWN" : "PASSIVE_MONITORING_REVENUE_CLAIM",
    ticketId, incidentId, videoId: incident.videoId, decision, payload,
    ...(incident.video.mode === "LIVE" ? {
      studioDeepLink: `https://studio.youtube.com/video/${incident.video.externalVideoId}/copyright`,
      dmcaDraft: {
        ticketId,
        videoId: incident.video.externalVideoId,
        statement: typeof payload.dmcaStatement === "string" ? payload.dmcaStatement : "Review and verify the copyright ownership evidence before submission.",
        evidence: payload,
        requiresCreatorSubmission: true,
      },
    } : {}),
    status: IncidentStatus.RESOLVED, resolvedAt: new Date().toISOString(),
  };
}
