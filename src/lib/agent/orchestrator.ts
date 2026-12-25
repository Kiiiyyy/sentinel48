import { IncidentStatus, TracePhase, type Prisma } from "@prisma/client";
import { generateText, stepCountIs, tool } from "ai";
import { google } from "@ai-sdk/google";
import { z } from "zod";
import { prisma } from "@/lib/db";
import {
  calculateRevenueAtRisk,
  checkClaimantRegistry,
  inspectVideoTranscript,
  queryLicenseVault,
} from "@/lib/agent/read-tools";

export class InvestigationError extends Error {
  constructor(message: string, readonly statusHint: 429 | 503, options?: ErrorOptions) {
    super(message, options);
    this.name = "InvestigationError";
  }
}

const agentReportSchema = z.object({
  confidenceScore: z.number().int().min(0).max(100),
  recommendedAction: z.string().min(1),
  reasoningSummary: z.string().min(1),
  evidenceSummary: z.object({
    keyFindings: z.array(z.string()).min(1),
    licenseMatched: z.boolean().optional(),
    licenseCode: z.string().nullable().optional(),
    claimantRiskLevel: z.string().nullable().optional(),
    flaggedKeywords: z.array(z.string()).optional(),
  }),
  proposedPayload: z.record(z.string(), z.unknown()),
  fallbackPayload: z.record(z.string(), z.unknown()),
});

function safeJson(value: unknown): Prisma.InputJsonValue | undefined {
  if (value === undefined) return undefined;
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

function defaultImpact(type: string) {
  return type === "FALSE_CONTENT_ID" ? 1 : type === "YELLOW_DOLLAR" ? 0.7 : 0.35;
}

function parseReport(raw: string, type: string, deterministicRevenue: Awaited<ReturnType<typeof calculateRevenueAtRisk>> | null) {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  let candidate: unknown;
  try {
    candidate = JSON.parse(cleaned);
  } catch {
    candidate = null;
  }
  const parsed = agentReportSchema.safeParse(candidate);
  if (parsed.success) return parsed.data;
  const common = {
    confidenceScore: 50,
    recommendedAction: "Review the deterministic evidence and select an appropriate human-approved action.",
    reasoningSummary: raw.slice(0, 1500) || "The model did not return a valid structured report; use the deterministic findings below.",
    evidenceSummary: { keyFindings: ["Investigation completed; model response required safe structured fallback."] },
  };
  const payloads = type === "FALSE_CONTENT_ID"
    ? { proposedPayload: { disputeType: "LICENSE_OWNERSHIP", licenseCode: null, provider: null, timestampRange: null, formalArgument: "Review the license evidence and claim details before submission." }, fallbackPayload: { action: "SAFE_AUDIO_TRIM", timestampRange: null, note: "Trim or mute only the claimed segment." } }
    : type === "YELLOW_DOLLAR"
      ? { proposedPayload: { safeTitle: "", safeTags: [], rationale: "Review the suggested changes before applying." }, fallbackPayload: { safeTags: [], preserveOriginalTitle: true, rationale: "Update tags only to protect title CTR." } }
      : { proposedPayload: { suspectChannelName: "Unknown", suspectVideoRef: "", matchedSegmentRange: "", dmcaStatement: "Review and verify the reupload evidence before filing." }, fallbackPayload: { action: "PASSIVE_MONITORING", suspectVideoRef: "", note: "Monitor and preserve evidence." } };
  return agentReportSchema.parse({
    ...common,
    reasoningSummary: deterministicRevenue
      ? `${common.reasoningSummary} Deterministic hourly exposure: IDR ${deterministicRevenue.revenueAtRiskPerHourIdr}.`
      : common.reasoningSummary,
    ...payloads,
  });
}

export async function runIncidentInvestigation(incidentId: string) {
  const incident = await prisma.incident.findUnique({ where: { id: incidentId }, include: { video: { include: { channel: true } } } });
  if (!incident) throw new InvestigationError("Incident not found", 503);

  let stepOrder = 1;
  let revenue: Awaited<ReturnType<typeof calculateRevenueAtRisk>> | null = null;
  const appendTrace = async (trace: {
    phase: TracePhase;
    toolName?: string;
    inputJson?: unknown;
    outputJson?: unknown;
    message: string;
    durationMs?: number;
  }) => prisma.agentTrace.create({
    data: {
      incidentId, stepOrder: stepOrder++, phase: trace.phase, toolName: trace.toolName,
      inputJson: safeJson(trace.inputJson), outputJson: safeJson(trace.outputJson),
      message: trace.message, durationMs: trace.durationMs ?? 0,
    },
  });

  try {
    await prisma.agentTrace.deleteMany({ where: { incidentId } });
    await prisma.incident.update({ where: { id: incidentId }, data: { status: IncidentStatus.INVESTIGATING } });
    const plans = {
      FALSE_CONTENT_ID: "Check claimant reputation, query License Vault, inspect claimed transcript timestamp, compute deterministic revenue at risk, then draft formal dispute and safe audio-trim fallback.",
      YELLOW_DOLLAR: "Inspect title, tags, and intro transcript for ad-suitability trigger words, compute deterministic revenue at risk, then draft CTR-safe title/tags and tags-only fallback.",
      FAST_REUPLOADER: "Inspect original video transcript and metadata, compute deterministic revenue at risk at 0.35 impact, then draft structured DMCA takedown and passive monitoring fallback.",
    };
    await appendTrace({ phase: TracePhase.PLANNING, outputJson: { plan: plans[incident.type] }, message: plans[incident.type] });

    const tracedTool = <TInput extends Record<string, unknown>, TOutput>(name: string, execute: (input: TInput) => Promise<TOutput>) => async (input: TInput) => {
      await appendTrace({ phase: TracePhase.TOOL_CALL, toolName: name, inputJson: input, message: `Calling read-only tool ${name}.` });
      const started = performance.now();
      const output = await execute(input);
      const durationMs = Math.round(performance.now() - started);
      await appendTrace({ phase: TracePhase.TOOL_RESULT, toolName: name, inputJson: input, outputJson: output, durationMs, message: `${name} completed.` });
      return output;
    };

    const tools = {
      query_license_vault: tool({
        inputSchema: z.object({ assetQuery: z.string().min(1) }),
        execute: tracedTool("query_license_vault", ({ assetQuery }: { assetQuery: string }) => queryLicenseVault({ channelId: incident.video.channelId, assetQuery })),
      }),
      inspect_video_transcript: tool({
        inputSchema: z.object({ startSec: z.number().optional(), endSec: z.number().optional(), scanTriggerWords: z.boolean().optional() }),
        execute: tracedTool("inspect_video_transcript", ({ startSec, endSec, scanTriggerWords }: { startSec?: number; endSec?: number; scanTriggerWords?: boolean }) =>
          inspectVideoTranscript({ videoId: incident.videoId, startSec, endSec, scanTriggerWords: scanTriggerWords ?? false })),
      }),
      check_claimant_registry: tool({
        inputSchema: z.object({ claimantName: z.string().min(1) }),
        execute: tracedTool("check_claimant_registry", ({ claimantName }: { claimantName: string }) => checkClaimantRegistry({ claimantName })),
      }),
      calculate_revenue_at_risk: tool({
        inputSchema: z.object({ impactFactor: z.number().min(0).max(1) }),
        execute: tracedTool("calculate_revenue_at_risk", async () => {
          const enforcedImpact = defaultImpact(incident.type);
          revenue = await calculateRevenueAtRisk({ videoId: incident.videoId, impactFactor: enforcedImpact, manualRpmIdr: incident.rpmSource === "MANUAL" ? incident.rpmUsedIdr : undefined });
          return { ...revenue, enforcedImpact };
        }),
      }),
    };
    const payloadGuidance = incident.type === "FALSE_CONTENT_ID"
      ? 'proposedPayload keys: disputeType (LICENSE_OWNERSHIP or FAIR_USE), licenseCode, provider, timestampRange, formalArgument. fallbackPayload keys: action (SAFE_AUDIO_TRIM), timestampRange, note.'
      : incident.type === "YELLOW_DOLLAR"
        ? "proposedPayload keys: safeTitle, safeTags (string array), rationale. fallbackPayload keys: safeTags (string array), preserveOriginalTitle (true), rationale."
        : "proposedPayload keys: suspectChannelName, suspectVideoRef, matchedSegmentRange, dmcaStatement. fallbackPayload keys: action (PASSIVE_MONITORING), suspectVideoRef, note.";

    const result = await generateText({
      model: google(process.env.GEMINI_MODEL ?? "gemini-2.5-flash"),
      stopWhen: stepCountIs(6),
      system: `You are Sentinel48's read-only incident investigator. Investigate incident type ${incident.type} for video title ${JSON.stringify(incident.video.title)}. Incident raw payload: ${JSON.stringify(incident.rawPayloadJson)}. Deterministic impact factors are fixed: FALSE_CONTENT_ID = 1.0, YELLOW_DOLLAR = 0.7, FAST_REUPLOADER = 0.35. Call all relevant read-only tools and never claim financial values except those returned by calculate_revenue_at_risk. ${payloadGuidance} After needed tool calls, the final assistant message MUST be strict JSON only, no markdown fences, matching: {"confidenceScore": integer 0-100, "recommendedAction": string, "reasoningSummary": string, "evidenceSummary": {"keyFindings": [string, ...], "licenseMatched"?: boolean, "licenseCode"?: string|null, "claimantRiskLevel"?: string|null, "flaggedKeywords"?: [string]}, "proposedPayload": object, "fallbackPayload": object}.`,
      prompt: `Investigate incident ${incident.id}: ${incident.summary}. Return the validated JSON report after tool use.`,
      tools,
    });
    let report;
    report = parseReport(result.text, incident.type, revenue);
    await appendTrace({ phase: TracePhase.REASONING, outputJson: report, message: report.reasoningSummary });

    if (!revenue) {
      await appendTrace({ phase: TracePhase.TOOL_CALL, toolName: "calculate_revenue_at_risk", inputJson: { impactFactor: defaultImpact(incident.type) }, message: "Safety fallback: calculating deterministic revenue exposure." });
      const started = performance.now();
       revenue = await calculateRevenueAtRisk({ videoId: incident.videoId, impactFactor: defaultImpact(incident.type), manualRpmIdr: incident.rpmSource === "MANUAL" ? incident.rpmUsedIdr : undefined });
      await appendTrace({ phase: TracePhase.TOOL_RESULT, toolName: "calculate_revenue_at_risk", outputJson: revenue, durationMs: Math.round(performance.now() - started), message: "Deterministic revenue exposure calculated." });
    }

    const updated = await prisma.incident.update({
      where: { id: incidentId },
      data: {
        status: IncidentStatus.WAITING_APPROVAL,
        revenueAtRiskPerHour: revenue.revenueAtRiskPerHourIdr,
        rpmUsedIdr: revenue.effectiveRpmIdr,
        rpmSource: revenue.rpmSource,
        confidenceScore: report.confidenceScore,
        recommendedAction: report.recommendedAction,
        proposedPayloadJson: safeJson(report.proposedPayload),
        fallbackPayloadJson: safeJson(report.fallbackPayload),
        evidenceSummaryJson: safeJson(report.evidenceSummary),
      },
    });
    await appendTrace({ phase: TracePhase.CHECKPOINT, message: "Investigation finished. Paused at Human-in-the-Loop checkpoint awaiting creator approval (Approve Full / Safe Fallback / Hold)." });
    const traces = await prisma.agentTrace.findMany({ where: { incidentId }, orderBy: { stepOrder: "asc" } });
    return { incident: updated, traces };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    await prisma.incident.update({ where: { id: incidentId }, data: { status: IncidentStatus.FAILED } }).catch(() => undefined);
    await appendTrace({ phase: TracePhase.REASONING, outputJson: { error: reason }, message: `Investigation failed: ${reason}` }).catch(() => undefined);
    const statusHint = /429|quota|rate.?limit/i.test(reason) ? 429 : 503;
    throw new InvestigationError(reason, statusHint, { cause: error });
  }
}
