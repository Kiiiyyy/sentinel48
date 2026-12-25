import { AppMode, IncidentStatus } from "@prisma/client";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { ensureLiveChannel } from "@/lib/live-channel";

export async function GET(request: Request) {
  const rawMode = new URL(request.url).searchParams.get("mode") ?? AppMode.SANDBOX;
  if (rawMode !== AppMode.SANDBOX && rawMode !== AppMode.LIVE) {
    return NextResponse.json({ error: "mode must be SANDBOX or LIVE" }, { status: 400 });
  }
  let channel = await prisma.channel.findFirst({
    where: { mode: rawMode },
    orderBy: { createdAt: "asc" },
    include: {
      videos: { orderBy: { publishedAt: "desc" } },
      _count: { select: { licenses: true } },
    },
  });
  if (!channel && rawMode === AppMode.LIVE) {
    const liveChannel = await ensureLiveChannel();
    channel = await prisma.channel.findUnique({
      where: { id: liveChannel.id },
      include: {
        videos: { orderBy: { publishedAt: "desc" } },
        _count: { select: { licenses: true } },
      },
    });
  }
  if (!channel) return NextResponse.json({ error: "Channel not found" }, { status: 404 });

  const incidents = await prisma.incident.findMany({
    where: { video: { channelId: channel.id } },
    orderBy: { createdAt: "desc" },
    include: {
      video: { select: { id: true, externalVideoId: true, title: true, monetizationStatus: true, viewsPerHour: true } },
      _count: { select: { traces: true, auditLogs: true } },
    },
  });

  const openStatuses = new Set<IncidentStatus>([IncidentStatus.DETECTED, IncidentStatus.INVESTIGATING, IncidentStatus.WAITING_APPROVAL]);
  const cutoff = Date.now() - 48 * 60 * 60 * 1000;
  const openIncidents = incidents.filter((incident) => openStatuses.has(incident.status));
  return NextResponse.json({
    channel: { ...channel, licensesCount: channel._count.licenses, _count: undefined, incidents },
    stats: {
      active48hVideos: channel.videos.filter((video) => video.publishedAt.getTime() >= cutoff).length,
      openIncidentsCount: openIncidents.length,
      waitingApprovalCount: openIncidents.filter((incident) => incident.status === IncidentStatus.WAITING_APPROVAL).length,
      totalRevenueAtRiskPerHourIdr: openIncidents.reduce((sum, incident) => sum + incident.revenueAtRiskPerHour, 0),
      protectedRevenue24hIdr: incidents
        .filter((incident) => incident.status === IncidentStatus.RESOLVED)
        .reduce((sum, incident) => sum + incident.revenueAtRiskPerHour * 24, 0),
    },
  });
}
