export type AppMode = "SANDBOX" | "LIVE";
export type IncidentType = "FALSE_CONTENT_ID" | "YELLOW_DOLLAR" | "FAST_REUPLOADER";
export type IncidentStatus = "DETECTED" | "INVESTIGATING" | "WAITING_APPROVAL" | "RESOLVED" | "HELD" | "FAILED";
export type MonetizationStatus = "GREEN" | "YELLOW" | "CLAIMED" | "STRIKED";
export type HitlDecision = "APPROVE_FULL" | "SAFE_FALLBACK" | "HOLD";
export type TracePhase = "PLANNING" | "TOOL_CALL" | "TOOL_RESULT" | "REASONING" | "CHECKPOINT" | "EXECUTION";
export type RpmSource = "ANALYTICS_API" | "NICHE_FALLBACK" | "MANUAL";

export interface Video {
  id: string; externalVideoId: string; channelId: string; title: string; description: string; tags: string[];
  thumbnailUrl: string | null; publishedAt: string; viewsCount: number; viewsPerHour: number;
  monetizationStatus: MonetizationStatus; transcriptJson: unknown; mode: AppMode; createdAt: string; updatedAt: string;
}
export interface Trace {
  id: string; incidentId: string; stepOrder: number; phase: TracePhase; toolName: string | null;
  inputJson: unknown; outputJson: unknown; message: string; durationMs: number; createdAt: string;
}
export interface AuditLog {
  id: string; incidentId: string; actor: string; decision: HitlDecision; modifiedPayloadJson: unknown;
  executionResultJson: Record<string, unknown>; notes: string | null; createdAt: string;
}
export interface Incident {
  id: string; videoId: string; type: IncidentType; status: IncidentStatus; triggerSource: string; summary: string;
  rawPayloadJson: unknown; revenueAtRiskPerHour: number; rpmUsedIdr: number; rpmSource: RpmSource;
  confidenceScore: number | null; recommendedAction: string | null; proposedPayloadJson: Record<string, unknown> | null;
  fallbackPayloadJson: Record<string, unknown> | null; evidenceSummaryJson: Record<string, unknown> | null;
  resolvedAt: string | null; createdAt: string; updatedAt: string;
  video: Pick<Video, "id" | "externalVideoId" | "title" | "monetizationStatus" | "viewsPerHour">;
  _count?: { traces: number; auditLogs: number };
}
export interface Channel {
  id: string; externalChannelId: string; name: string; niche: string; subscribersCount: number;
  isMonetized: boolean; defaultRpmIdr: number; mode: AppMode; createdAt: string; updatedAt: string;
  videos: Video[]; licensesCount: number; incidents: Incident[];
}
export interface DashboardStats {
  active48hVideos: number; openIncidentsCount: number; waitingApprovalCount: number;
  totalRevenueAtRiskPerHourIdr: number; protectedRevenue24hIdr: number;
}
export interface DashboardResponse { channel: Channel; stats: DashboardStats }
export interface IncidentDetailResponse { incident: Incident; traces: Trace[]; auditLogs: AuditLog[] }
export interface InvestigationResponse { incident: Incident; traces: Trace[]; rateLimit: { remaining: number; resetAt: string } }
export interface DecisionResponse { incident: Incident | null; video: Video | undefined; auditLog: AuditLog; executionResult: Record<string, unknown> }
export interface License {
  id: string; channelId: string; assetTitle: string; artistOrCreator: string; provider: string; licenseCode: string;
  assetType: "AUDIO" | "FOOTAGE" | "SFX"; validFrom: string; validUntil: string | null;
  certificateUrl: string | null; notes: string | null; createdAt: string;
}
export interface VaultResponse { licenses: License[] }

export const formatIdr = (amount: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(amount);
export const formatNumber = (n: number) => new Intl.NumberFormat("id-ID").format(n);
export const formatDurationSec = (sec: number) => `${Math.floor(sec / 60).toString().padStart(2, "0")}:${Math.floor(sec % 60).toString().padStart(2, "0")}`;
export const formatRelativeTime = (isoString: string) => {
  const seconds = Math.round((new Date(isoString).getTime() - Date.now()) / 1000);
  const formatter = new Intl.RelativeTimeFormat("id", { numeric: "auto" });
  const units: [Intl.RelativeTimeFormatUnit, number][] = [["year", 31_536_000], ["month", 2_592_000], ["day", 86_400], ["hour", 3600], ["minute", 60]];
  for (const [unit, size] of units) if (Math.abs(seconds) >= size) return formatter.format(Math.round(seconds / size), unit);
  return formatter.format(seconds, "second");
};
