import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const incident = await prisma.incident.findUnique({
    where: { id },
    include: {
      video: true,
      traces: { orderBy: { stepOrder: "asc" } },
      auditLogs: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!incident) return NextResponse.json({ error: "Incident not found" }, { status: 404 });
  return NextResponse.json({ incident, traces: incident.traces, auditLogs: incident.auditLogs });
}
