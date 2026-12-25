import { IncidentStatus } from "@prisma/client";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { runIncidentInvestigation } from "@/lib/agent/orchestrator";
import { checkRateLimit } from "@/lib/ratelimit";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
    return NextResponse.json({ error: "GOOGLE_GENERATIVE_AI_API_KEY is not configured" }, { status: 503 });
  }
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const identifier = forwarded || request.headers.get("x-real-ip") || "local-dev";
  let rateLimit;
  try {
    rateLimit = await checkRateLimit(identifier);
  } catch {
    return NextResponse.json({ error: "Investigation rate limit could not be checked" }, { status: 503 });
  }
  if (!rateLimit.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded for agent investigations", resetAt: rateLimit.resetAt.toISOString() }, { status: 429 });
  }
  const { id } = await params;
  const incident = await prisma.incident.findUnique({ where: { id }, select: { id: true, status: true } });
  if (!incident) return NextResponse.json({ error: "Incident not found" }, { status: 404 });
  if (incident.status === IncidentStatus.INVESTIGATING) return NextResponse.json({ error: "Incident investigation is already in progress" }, { status: 409 });
  if (incident.status === IncidentStatus.RESOLVED) return NextResponse.json({ error: "Incident is already resolved" }, { status: 409 });
  try {
    const result = await runIncidentInvestigation(id);
    return NextResponse.json({ ...result, rateLimit: { remaining: rateLimit.remaining, resetAt: rateLimit.resetAt.toISOString() } });
  } catch (error) {
    const status = error && typeof error === "object" && "statusHint" in error
      ? (error.statusHint === 429 ? 429 : 503)
      : 503;
    return NextResponse.json({ error: error instanceof Error ? error.message : "Investigation failed" }, { status });
  }
}
