"use client";

import { Check, Clipboard, ExternalLink, LoaderCircle, Play, ShieldAlert } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { AuditLog, DecisionResponse, Incident, IncidentDetailResponse, Trace } from "@/lib/types";
import { formatIdr, formatRelativeTime } from "@/lib/types";
import LiveBleedTicker from "@/components/LiveBleedTicker";
import IncidentSourcePreview, { BeforeAfterPreview } from "@/components/IncidentSourcePreview";

type Props = { incident: Incident | null; onRefresh: () => Promise<void>; onFeedback: (message: string, error?: boolean) => void };
const statusTone: Record<string, string> = { DETECTED: "border-rose-500/40 text-rose-300", INVESTIGATING: "border-cyan-400/40 text-cyan-200", WAITING_APPROVAL: "border-amber-400/40 text-amber-200", RESOLVED: "border-emerald-400/40 text-emerald-200", HELD: "border-slate-500 text-slate-200", FAILED: "border-rose-500/40 text-rose-300" };
const phaseTone: Record<string, string> = { PLANNING: "text-slate-300", TOOL_CALL: "text-cyan-300", TOOL_RESULT: "text-emerald-300", REASONING: "text-amber-200", CHECKPOINT: "text-amber-300", EXECUTION: "text-emerald-300" };
const obj = (value: unknown): Record<string, unknown> => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
const strings = (value: unknown): string[] => Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];

export default function IncidentInspector({ incident, onRefresh, onFeedback }: Props) {
  const [detail, setDetail] = useState<IncidentDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [action, setAction] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notes, setNotes] = useState("");
  const [formalArgument, setFormalArgument] = useState("");
  const [safeTitle, setSafeTitle] = useState("");
  const [safeTags, setSafeTags] = useState("");
  const [dmcaStatement, setDmcaStatement] = useState("");

  const incidentId = incident?.id;
  const load = useCallback(async () => {
    if (!incidentId) { setDetail(null); return; }
    setLoading(true); setError("");
    try {
      const response = await fetch(`/api/incidents/${incidentId}/traces`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Gagal memuat detail insiden");
      setDetail(data as IncidentDetailResponse);
      const proposed = obj(data.incident.proposedPayloadJson);
      setFormalArgument(String(proposed.formalArgument ?? "")); setSafeTitle(String(proposed.safeTitle ?? ""));
      setSafeTags(strings(proposed.safeTags).join(", ")); setDmcaStatement(String(proposed.dmcaStatement ?? ""));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Gagal memuat detail"); }
    finally { setLoading(false); }
  }, [incidentId]);
  useEffect(() => { const timer = window.setTimeout(() => { void load(); }, 0); return () => window.clearTimeout(timer); }, [load]);

  async function investigate() {
    if (!incident) return;
    setAction("investigate"); setError("");
    try {
      const response = await fetch(`/api/incidents/${incident.id}/investigate`, { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(response.status === 429 ? `Batas investigasi tercapai. Coba lagi setelah ${data.resetAt ?? "beberapa saat"}.` : data.error ?? "Investigasi gagal");
      await load(); await onRefresh(); onFeedback("Investigasi selesai dan menunggu keputusan kreator.");
    } catch (cause) { const message = cause instanceof Error ? cause.message : "Investigasi gagal"; setError(message); onFeedback(message, true); }
    finally { setAction(null); }
  }
  async function decide(decision: "APPROVE_FULL" | "SAFE_FALLBACK" | "HOLD") {
    if (!incident) return;
    let modifiedPayload: Record<string, unknown> | undefined;
    if (decision === "APPROVE_FULL") {
      if (incident.type === "FALSE_CONTENT_ID") modifiedPayload = { formalArgument };
      if (incident.type === "YELLOW_DOLLAR") modifiedPayload = { safeTitle, safeTags: safeTags.split(",").map((tag) => tag.trim()).filter(Boolean) };
      if (incident.type === "FAST_REUPLOADER") modifiedPayload = { dmcaStatement };
    }
    setAction(decision); setError("");
    try {
      const response = await fetch(`/api/incidents/${incident.id}/decide`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ decision, modifiedPayload, notes: notes || undefined }) });
      const data = await response.json() as DecisionResponse & { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Keputusan gagal dijalankan");
      await load(); await onRefresh(); onFeedback(`Keputusan ${decision} berhasil dicatat.`);
    } catch (cause) { const message = cause instanceof Error ? cause.message : "Keputusan gagal"; setError(message); onFeedback(message, true); }
    finally { setAction(null); }
  }

  if (!incident) return <section className="surface-panel grid min-h-72 place-items-center rounded-xl p-8 text-center"><div><div className="mx-auto grid size-12 place-items-center rounded-full bg-slate-800 text-cyan-300"><ShieldAlert/></div><h2 className="mt-4 font-semibold">Ruang Insiden</h2><p className="mt-2 max-w-sm text-sm text-slate-400">Pilih insiden di antrean atau picu salah satu skenario untuk memulai investigasi.</p></div></section>;
  const active = detail?.incident ?? incident;
  const traces: Trace[] = detail?.traces ?? [];
  const audits: AuditLog[] = detail?.auditLogs ?? [];
  const evidence = obj(active.evidenceSummaryJson);
  const proposed = obj(active.proposedPayloadJson);
  const fallback = obj(active.fallbackPayloadJson);
  const confidence = active.confidenceScore ?? 0;
  return <section className="space-y-4">
    <article className="surface-panel rounded-xl p-4 sm:p-5"><div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs font-semibold tracking-widest text-cyan-300">{active.type.replaceAll("_", " ")}</span><span className={`rounded-full border px-2.5 py-1 text-[10px] tracking-wide ${statusTone[active.status]}`}>{active.status}</span></div><h2 className="mt-3 text-lg font-semibold leading-snug">{active.video.title}</h2><p className="mt-2 text-sm leading-relaxed text-slate-400">{active.summary}</p><div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4"><Metric label="Risiko / jam" value={formatIdr(active.revenueAtRiskPerHour)}/><Metric label="Proyeksi 24 jam" value={formatIdr(active.revenueAtRiskPerHour * 24)}/><Metric label="RPM digunakan" value={formatIdr(active.rpmUsedIdr)}/><Metric label="Sumber RPM" value={active.rpmSource}/></div><LiveBleedTicker revenueAtRiskPerHour={active.revenueAtRiskPerHour} status={active.status} createdAt={active.createdAt} protectedRevenue24hIdr={active.status === "RESOLVED" ? active.revenueAtRiskPerHour * 24 : 0}/></article>
    <IncidentSourcePreview incident={active}/>
    {(active.status === "DETECTED" || active.status === "FAILED") && <article className="rounded-xl border border-cyan-500/30 bg-cyan-950/20 p-4"><div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><h3 className="text-sm font-semibold">Siap untuk investigasi terarah</h3><p className="mt-1 text-xs text-slate-400">Agen menjalankan read-only tools dan berhenti di gerbang persetujuan HITL.</p></div><button onClick={() => void investigate()} disabled={action !== null} className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-md bg-cyan-400 px-4 text-sm font-semibold text-slate-950 disabled:opacity-60">{action === "investigate" ? <LoaderCircle size={16} className="animate-spin"/> : <Play size={16}/>} Jalankan Agen Investigasi</button></div></article>}
    {action === "investigate" && <div className="flex items-center gap-3 rounded-lg border border-cyan-500/30 bg-cyan-950/20 p-3 text-sm text-cyan-100"><LoaderCircle className="animate-spin" size={18}/> Agen sedang memeriksa bukti secara read-only; persetujuan manusia tetap diperlukan sebelum eksekusi.</div>}
    {(error || loading) && <div className={`rounded-lg border p-3 text-sm ${error ? "border-rose-500/40 bg-rose-950/20 text-rose-200" : "border-slate-700 text-slate-400"}`}>{loading ? "Memuat detail insiden…" : error}</div>}
    {(active.status === "WAITING_APPROVAL" || active.status === "HELD") && <article className="rounded-xl border border-amber-500/40 bg-slate-900 p-4 sm:p-5"><div className="flex items-center justify-between gap-3"><div><p className="text-[10px] font-semibold tracking-[.18em] text-amber-300">GERBANG PERSETUJUAN HITL</p><h3 className="mt-1 text-base font-semibold">Keputusan kreator diperlukan</h3></div><span className="text-sm font-semibold text-amber-200 tabular-nums">{confidence}/100</span></div><div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-800"><div className="h-full rounded-full bg-amber-400" style={{ width: `${confidence}%` }}/></div><p className="mt-3 text-sm text-slate-300">{active.recommendedAction ?? "Tinjau bukti sebelum memilih tindakan."}</p><div className="mt-4 border-t border-slate-700 pt-3"><p className="text-xs font-medium text-slate-300">Bukti terverifikasi</p><ul className="mt-2 list-inside list-disc space-y-1 text-xs text-slate-400">{strings(evidence.keyFindings).map((item, index) => <li key={index}>{item}</li>)}</ul><div className="mt-2 flex flex-wrap gap-2">{typeof evidence.licenseMatched === "boolean" && <Badge tone={evidence.licenseMatched ? "green" : "slate"}>Lisensi {evidence.licenseMatched ? "cocok" : "tidak ditemukan"}{evidence.licenseCode ? ` · ${String(evidence.licenseCode)}` : ""}</Badge>}{typeof evidence.claimantRiskLevel === "string" && <Badge tone="amber">Claimant: {evidence.claimantRiskLevel}</Badge>}{strings(evidence.flaggedKeywords).map((word) => <Badge key={word} tone="rose">{word}</Badge>)}</div></div>
      <div className="mt-4 grid gap-3">{active.type === "FALSE_CONTENT_ID" && <><Field label="Argumen sengketa formal" value={formalArgument} onChange={setFormalArgument} area/><p className="text-xs text-slate-500">Lisensi: {String(proposed.licenseCode ?? "Belum teridentifikasi")} · Rentang: {String(proposed.timestampRange ?? "Lihat payload klaim")}</p></>}{active.type === "YELLOW_DOLLAR" && <><p className="text-xs text-slate-400">Judul asli: <span className="text-slate-200">{active.video.title}</span></p><Field label="Judul aman yang diusulkan" value={safeTitle} onChange={setSafeTitle}/><Field label="Tag aman (pisahkan dengan koma)" value={safeTags} onChange={setSafeTags}/><BeforeAfterPreview originalTitle={active.video.title} originalTags={strings((active.video as unknown as { tags?: unknown }).tags)} safeTitle={safeTitle} safeTags={safeTags.split(",").map((tag) => tag.trim()).filter(Boolean)}/></>}{active.type === "FAST_REUPLOADER" && <><p className="text-xs text-slate-400">Kanal: {String(proposed.suspectChannelName ?? "—")} · Video: {String(proposed.suspectVideoRef ?? "—")} · Segmen: {String(proposed.matchedSegmentRange ?? "—")}</p><Field label="Pernyataan DMCA" value={dmcaStatement} onChange={setDmcaStatement} area/></>}<details className="rounded-md border border-slate-700 px-3 py-2 text-xs"><summary className="cursor-pointer text-slate-300">Pratinjau Safe Fallback</summary><pre className="mt-2 overflow-auto whitespace-pre-wrap text-slate-400">{JSON.stringify(fallback, null, 2)}</pre></details><Field label="Catatan audit (opsional)" value={notes} onChange={setNotes}/></div><div className="mt-4 grid gap-2 sm:grid-cols-3"><button disabled={action !== null} onClick={() => void decide("APPROVE_FULL")} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-emerald-500 px-3 text-sm font-semibold text-slate-950 disabled:opacity-50">{action === "APPROVE_FULL" ? <LoaderCircle size={16} className="animate-spin"/> : <Check size={16}/>} Approve &amp; Execute</button><button disabled={action !== null} onClick={() => void decide("SAFE_FALLBACK")} className="min-h-11 rounded-md border border-amber-500/40 bg-amber-950/30 px-3 text-sm text-amber-100 disabled:opacity-50">{action === "SAFE_FALLBACK" ? "Menjalankan…" : "Safe Fallback"}</button><button disabled={action !== null} onClick={() => void decide("HOLD")} className="min-h-11 rounded-md border border-slate-600 px-3 text-sm text-slate-300 disabled:opacity-50">{action === "HOLD" ? "Menyimpan…" : "Hold / Escalate"}</button></div></article>}
    <article className="surface-panel rounded-xl p-4"><div className="flex items-center justify-between"><h3 className="text-sm font-semibold">Live Agent Trace</h3><button onClick={() => void load()} disabled={loading} aria-label="Muat ulang trace" className="min-h-10 px-2 text-xs text-cyan-300">{loading ? "Memuat…" : "Segarkan"}</button></div>{traces.length === 0 ? <p className="py-5 text-center text-xs text-slate-500">Belum ada trace. Jalankan investigasi untuk memulai timeline.</p> : <ol className="mt-3 space-y-0">{traces.map((trace, index) => <li key={trace.id} className="relative flex gap-3 pb-4 last:pb-0"><div className="flex w-5 shrink-0 flex-col items-center"><span className={`mt-1 size-2.5 rounded-full ${trace.phase === "TOOL_CALL" ? "bg-cyan-300" : trace.phase === "CHECKPOINT" ? "bg-amber-300" : "bg-slate-500"}`}/>{index < traces.length - 1 && <span className="mt-1 w-px flex-1 bg-slate-700"/>}</div><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><span className={`text-[10px] font-semibold tracking-wider ${phaseTone[trace.phase]}`}>{trace.phase}</span>{trace.toolName && <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">{trace.toolName}</span>}{trace.durationMs > 0 && <span className="text-[10px] text-slate-500">{trace.durationMs} ms</span>}</div><p className="mt-1 text-xs leading-relaxed text-slate-300">{trace.message}</p>{Boolean(trace.inputJson || trace.outputJson) && <details className="mt-1 text-[10px] text-slate-500"><summary className="cursor-pointer">Payload detail</summary><pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap rounded bg-slate-950 p-2">{JSON.stringify({ input: trace.inputJson, output: trace.outputJson }, null, 2)}</pre></details>}</div></li>)}</ol>}</article>
    {audits.length > 0 && <article className="surface-panel rounded-xl p-4"><h3 className="text-sm font-semibold">Audit Log &amp; Execution Receipt</h3><div className="mt-3 space-y-3">{audits.map((log) => <div key={log.id} className="border-t border-slate-700 pt-3"><div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs text-slate-300">{log.actor}</span><Badge tone={log.decision === "APPROVE_FULL" ? "green" : log.decision === "SAFE_FALLBACK" ? "amber" : "slate"}>{log.decision}</Badge></div>{log.executionResultJson.youtubeUpdated === true && <p className="mt-2 inline-flex rounded-full border border-emerald-500/30 px-2.5 py-1 text-[10px] text-emerald-200">Berhasil Diperbarui Langsung di YouTube Studio (videos.update)</p>}{typeof log.executionResultJson.youtubeUpdateReason === "string" && <p className="mt-2 text-[10px] text-amber-200/80">Update langsung tidak diterapkan; gunakan handoff siap-salin manual. {log.executionResultJson.youtubeUpdateReason}</p>}<p className="mt-2 break-all font-mono text-[11px] text-cyan-200">{String(log.executionResultJson.ticketId ?? log.executionResultJson.executedAction ?? "Execution recorded")}</p>{log.notes && <p className="mt-1 text-xs text-slate-400">{log.notes}</p>}<p className="mt-1 text-[10px] text-slate-500">{formatRelativeTime(log.createdAt)}</p>{typeof log.executionResultJson.studioDeepLink === "string" && <a href={String(log.executionResultJson.studioDeepLink)} target="_blank" rel="noreferrer" className="mt-2 inline-flex min-h-10 items-center gap-2 rounded border border-cyan-500/30 px-3 text-xs text-cyan-200"><ExternalLink size={13}/> Buka YouTube Studio</a>}{(Boolean(log.executionResultJson.copyReadyPatch) || Boolean(log.executionResultJson.dmcaDraft) || Boolean(log.executionResultJson.studioDeepLink)) && <button onClick={() => { const { copyReadyPatch, dmcaDraft, studioDeepLink } = log.executionResultJson; void navigator.clipboard.writeText(JSON.stringify({ studioDeepLink, copyReadyPatch, dmcaDraft }, null, 2)); onFeedback("JSON handoff disalin."); }} className="mt-2 ml-2 inline-flex min-h-10 items-center gap-2 rounded border border-slate-600 px-3 text-xs"><Clipboard size={13}/> Salin Handoff JSON</button>}{Boolean(log.executionResultJson.dmcaDraft) && <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap rounded bg-slate-950 p-2 text-[10px] text-slate-400">{JSON.stringify(log.executionResultJson.dmcaDraft, null, 2)}</pre>}</div>)}</div></article>}
  </section>;
}

function Metric({ label, value }: { label: string; value: string }) { return <div className="min-w-0 rounded-md border border-slate-700/70 bg-slate-950/40 p-2"><p className="text-[10px] text-slate-500">{label}</p><p className="mt-1 truncate text-xs font-medium text-slate-200 tabular-nums">{value}</p></div>; }
function Badge({ children, tone }: { children: React.ReactNode; tone: "green" | "amber" | "rose" | "slate" }) { const styles = { green: "border-emerald-500/30 text-emerald-200", amber: "border-amber-500/30 text-amber-200", rose: "border-rose-500/30 text-rose-200", slate: "border-slate-600 text-slate-300" }; return <span className={`inline-flex rounded-full border px-2 py-1 text-[10px] ${styles[tone]}`}>{children}</span>; }
function Field({ label, value, onChange, area = false }: { label: string; value: string; onChange: (value: string) => void; area?: boolean }) { const id = label.toLowerCase().replace(/[^a-z0-9]+/g, "-"); return <label htmlFor={id} className="grid gap-1 text-xs text-slate-300">{label}{area ? <textarea id={id} rows={3} value={value} onChange={(event) => onChange(event.target.value)} className="w-full rounded-md border border-slate-600 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-cyan-400"/> : <input id={id} value={value} onChange={(event) => onChange(event.target.value)} className="min-h-11 w-full rounded-md border border-slate-600 bg-slate-950 px-3 text-sm text-slate-100 outline-none focus:border-cyan-400"/>}</label>; }
