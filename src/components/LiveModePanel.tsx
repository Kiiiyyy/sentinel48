"use client";

import { LoaderCircle, WandSparkles } from "lucide-react";
import { useEffect, useState } from "react";
import type { Incident } from "@/lib/types";

export default function LiveModePanel({ onIncident, onRefresh, onFeedback }: { onIncident: (incident: Incident) => void; onRefresh: () => Promise<void>; onFeedback: (message: string, error?: boolean) => void }) {
  const [tab, setTab] = useState<"preflight" | "email">("preflight");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [url, setUrl] = useState("");
  const [auditType, setAuditType] = useState("YELLOW_DOLLAR");
  const [rpm, setRpm] = useState("");
  const [snippet, setSnippet] = useState("");
  const [claimantName, setClaimantName] = useState("");
  const [claimedAsset, setClaimedAsset] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [youtubeConfigured, setYoutubeConfigured] = useState<boolean | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/health", { signal: controller.signal }).then((response) => response.json()).then((data: { youtubeApiConfigured?: boolean }) => setYoutubeConfigured(Boolean(data.youtubeApiConfigured))).catch(() => setYoutubeConfigured(false));
    return () => controller.abort();
  }, []);
  async function submit(path: string, payload: Record<string, unknown>) {
    setPending(true); setError("");
    try {
      const response = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      const data = await response.json();
      if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : "Permintaan tidak dapat diproses.");
      onIncident(data.incident as Incident); await onRefresh();
      onFeedback(path.includes("preflight") ? `Pre-flight selesai (${data.metadataSource}). Insiden dipilih.` : "Email berhasil diparsing menjadi insiden.");
    } catch (cause) { const message = cause instanceof Error ? cause.message : "Permintaan gagal"; setError(message); onFeedback(message, true); }
    finally { setPending(false); }
  }
  return <section className="surface-panel rounded-xl p-4 sm:p-5"><div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-[10px] tracking-[.18em] text-cyan-300">LIVE MODE · ZERO-LOGIN DEMO</p><h2 className="mt-1 text-base font-semibold">Pre-Flight &amp; Alert Intake</h2><p className="mt-1 text-xs text-slate-400">Audit metadata publik atau ubah notifikasi email menjadi antrean insiden.</p></div><div className="flex flex-wrap gap-2"><span className={`rounded-full border px-2.5 py-1 text-[10px] ${youtubeConfigured ? "border-emerald-500/30 text-emerald-200" : "border-amber-500/30 text-amber-200"}`}>{youtubeConfigured === null ? "Memeriksa koneksi YouTube…" : youtubeConfigured ? "YouTube Data API v3 Active (Metadata & Tags Real)" : "oEmbed Fallback Mode (Set YOUTUBE_API_KEY untuk tags & views real)"}</span><span className="rounded-full border border-slate-700 px-2.5 py-1 text-[10px] text-slate-400">OAuth tidak diperlukan</span></div></div>
    <div className="mt-4 flex border-b border-slate-700"><button onClick={() => setTab("preflight")} className={`min-h-11 border-b-2 px-3 text-xs ${tab === "preflight" ? "border-cyan-400 text-cyan-200" : "border-transparent text-slate-400"}`}>YouTube Pre-Flight</button><button onClick={() => setTab("email")} className={`min-h-11 border-b-2 px-3 text-xs ${tab === "email" ? "border-cyan-400 text-cyan-200" : "border-transparent text-slate-400"}`}>Email-as-Webhook Parser</button></div>
    {tab === "preflight" ? <div className="mt-4 grid gap-3 sm:grid-cols-2"><Field label="URL atau ID video YouTube publik" value={url} onChange={setUrl}/><label htmlFor="audit-type" className="grid gap-1 text-xs text-slate-300">Jenis audit<select id="audit-type" value={auditType} onChange={(event) => setAuditType(event.target.value)} className="min-h-11 rounded-md border border-slate-600 bg-slate-950 px-3 text-sm"><option value="YELLOW_DOLLAR">Ad Suitability / Dolar Kuning</option><option value="FALSE_CONTENT_ID">Copyright / Content ID</option></select></label>{auditType === "FALSE_CONTENT_ID" && <><Field label="Nama pengklaim (opsional)" value={claimantName} onChange={setClaimantName}/><Field label="Aset yang diklaim (opsional)" value={claimedAsset} onChange={setClaimedAsset}/></>}<Field label="RPM manual IDR (opsional)" value={rpm} onChange={setRpm} type="number"/><label htmlFor="intro-snippet" className="grid gap-1 text-xs text-slate-300 sm:col-span-2">Skrip intro 30 detik (opsional)<textarea id="intro-snippet" maxLength={4000} rows={3} value={snippet} onChange={(event) => setSnippet(event.target.value)} className="rounded-md border border-slate-600 bg-slate-950 px-3 py-2 text-sm outline-none focus:border-cyan-400"/></label><div className="flex flex-wrap gap-2 sm:col-span-2"><button onClick={() => { setUrl(process.env.NEXT_PUBLIC_DEMO_YOUTUBE_URL || "https://www.youtube.com/watch?v=jfKfPfyJRdk"); setRpm((value) => value || "18500"); setSnippet((value) => value || "Pembunuhan sadis dan darah menjadi kata pemicu audit pada pembuka video dokumenter ini."); }} className="inline-flex min-h-10 items-center gap-2 rounded border border-slate-600 px-3 text-xs"><WandSparkles size={14}/> Isi contoh URL publik</button><button disabled={pending} onClick={() => void submit("/api/live/preflight", { youtubeUrlOrId: url, auditType, manualRpmIdr: rpm ? Number(rpm) : undefined, transcriptSnippet: snippet || undefined, claimantName: claimantName || undefined, claimedAsset: claimedAsset || undefined })} className="inline-flex min-h-10 items-center gap-2 rounded bg-cyan-400 px-4 text-xs font-semibold text-slate-950 disabled:opacity-50">{pending && <LoaderCircle size={15} className="animate-spin"/>}Tarik Metadata &amp; Buat Audit</button></div></div> : <div className="mt-4 grid gap-3"><Field label="Subject email notifikasi YouTube" value={subject} onChange={setSubject}/><label htmlFor="email-body" className="grid gap-1 text-xs text-slate-300">Body email<textarea id="email-body" rows={6} value={body} onChange={(event) => setBody(event.target.value)} className="rounded-md border border-slate-600 bg-slate-950 px-3 py-2 text-sm outline-none focus:border-cyan-400"/></label><div className="flex flex-wrap gap-2"><button onClick={() => { setSubject("[YouTube] Copyright claim created on your video"); setBody("Video title: Contoh Film Dokumenter\nClaimant: Meridian Rights Management\nClaimed asset: Neon Pulse\nTimestamp: 01:12 - 01:36\nhttps://youtu.be/jfKfPfyJRdk"); }} className="inline-flex min-h-10 items-center gap-2 rounded border border-slate-600 px-3 text-xs"><WandSparkles size={14}/> Isi Contoh Email Klaim YouTube</button><button disabled={pending} onClick={() => void submit("/api/live/email-parse", { subject, body })} className="inline-flex min-h-10 items-center gap-2 rounded bg-cyan-400 px-4 text-xs font-semibold text-slate-950 disabled:opacity-50">{pending && <LoaderCircle size={15} className="animate-spin"/>}Parse Email ke Insiden</button></div></div>}
    {error && <p role="alert" className="mt-3 rounded border border-rose-500/30 bg-rose-950/20 p-3 text-xs text-rose-200">{error}</p>}
  </section>;
}
function Field({ label, value, onChange, type = "text" }: { label: string; value: string; onChange: (value: string) => void; type?: string }) { const id = label.toLowerCase().replace(/[^a-z0-9]+/g, "-"); return <label htmlFor={id} className="grid gap-1 text-xs text-slate-300">{label}<input id={id} type={type} value={value} onChange={(event) => onChange(event.target.value)} className="min-h-11 rounded-md border border-slate-600 bg-slate-950 px-3 text-sm outline-none focus:border-cyan-400"/></label>; }
