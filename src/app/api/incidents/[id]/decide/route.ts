import { HitlDecision, IncidentStatus, TracePhase, type Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { executeDisputeSubmission, issueReuploadTakedown, patchVideoMetadata } from "@/lib/agent/write-tools";
import { getAuthorizedOAuthClient } from "@/lib/google-oauth";

const decideSchema = z.object({
  decision: z.enum(["APPROVE_FULL", "SAFE_FALLBACK", "HOLD"]),
  modifiedPayload: z.record(z.string(), z.unknown()).optional(),
  notes: z.string().max(1000).optional(),
  actor: z.string().min(1).max(120).optional(),
});

function jsonValue(value: unknown): Prisma.InputJsonValue | undefined {
  if (value === undefined) return undefined;
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let input: z.infer<typeof decideSchema>;
  try {
    input = decideSchema.parse(await request.json());
  } catch (error) {
    return NextResponse.json({ error: error instanceof z.ZodError ? error.flatten() : "Invalid JSON body" }, { status: 400 });
  }
  const incident = await prisma.incident.findUnique({
    where: { id },
    include: { video: true, _count: { select: { traces: true } } },
  });
  if (!incident) return NextResponse.json({ error: "Incident not found" }, { status: 404 });
  if (incident.status !== IncidentStatus.WAITING_APPROVAL && incident.status !== IncidentStatus.HELD) {
    return NextResponse.json({ error: `Incident cannot be decided while status is ${incident.status}` }, { status: 409 });
  }
  const latestTrace = await prisma.agentTrace.aggregate({ where: { incidentId: id }, _max: { stepOrder: true } });
  const stepOrder = (latestTrace._max.stepOrder ?? 0) + 1;
  const authResult = await getAuthorizedOAuthClient();
  const actor = input.actor ?? authResult?.session.email ?? "HUMAN_CREATOR";

  if (input.decision === "HOLD") {
    const [updatedIncident, auditLog] = await prisma.$transaction([
      prisma.incident.update({ where: { id }, data: { status: IncidentStatus.HELD } }),
      prisma.auditLog.create({ data: {
        incidentId: id, actor, decision: HitlDecision.HOLD,
        modifiedPayloadJson: jsonValue(input.modifiedPayload),
        executionResultJson: { executedAction: "HOLD_ESCALATE", status: "HELD" },
        notes: input.notes,
      } }),
      prisma.agentTrace.create({ data: {
        incidentId: id, stepOrder, phase: TracePhase.EXECUTION,
        message: "Human creator selected HOLD. Execution deferred; no external mutation performed.",
      } }),
    ]).then(([updated, audit]) => [updated, audit] as const);
    return NextResponse.json({ incident: updatedIncident, video: incident.video, auditLog, executionResult: { executedAction: "HOLD_ESCALATE", status: "HELD" } });
  }

  const basePayload = input.decision === "APPROVE_FULL" ? incident.proposedPayloadJson : incident.fallbackPayloadJson;
  const payload = {
    ...(basePayload && typeof basePayload === "object" && !Array.isArray(basePayload) ? basePayload as Record<string, unknown> : {}),
    ...input.modifiedPayload,
  };
  const started = performance.now();
  let toolName: string;
  let executionResult: unknown;
  if (incident.type === "FALSE_CONTENT_ID") {
    toolName = "executeDisputeSubmission";
    executionResult = await executeDisputeSubmission({ incidentId: id, decision: input.decision, payload });
  } else if (incident.type === "YELLOW_DOLLAR") {
    toolName = "patchVideoMetadata";
    executionResult = await patchVideoMetadata({ incidentId: id, decision: input.decision, payload, oauthClient: authResult?.auth });
  } else {
    toolName = "issueReuploadTakedown";
    executionResult = await issueReuploadTakedown({ incidentId: id, decision: input.decision, payload });
  }
  const durationMs = Math.round(performance.now() - started);
  const [, auditLog] = await prisma.$transaction([
    prisma.agentTrace.create({ data: {
      incidentId: id, stepOrder, phase: TracePhase.EXECUTION, toolName,
      inputJson: jsonValue(payload), outputJson: jsonValue(executionResult),
      durationMs, message: `Human-approved ${input.decision} executed via ${toolName}.`,
    } }),
    prisma.auditLog.create({ data: {
      incidentId: id, actor, decision: input.decision,
      modifiedPayloadJson: jsonValue(input.modifiedPayload),
      executionResultJson: jsonValue(executionResult) ?? {},
      notes: input.notes,
    } }),
  ]);
  const updated = await prisma.incident.findUnique({ where: { id }, include: { video: true } });
  return NextResponse.json({ incident: updated, video: updated?.video, auditLog, executionResult });
}
