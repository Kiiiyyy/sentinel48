"use client";

import { AlertTriangle, Clock3, Film, Gauge, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import CommandHeader from "@/components/CommandHeader";
import IncidentInspector from "@/components/IncidentInspector";
import LicenseVaultPanel from "@/components/LicenseVaultPanel";
import LiveModePanel from "@/components/LiveModePanel";
import type { AppMode, DashboardResponse, Incident } from "@/lib/types";
import { formatIdr, formatNumber, formatRelativeTime } from "@/lib/types";

type Tab = "war-room" | "vault";
const incidentStyle: Record<string, string> = { DETECTED: "text-rose-300", INVESTIGATING: "text-cyan-300", WAITING_APPROVAL: "text-amber-200", RESOLVED: "text-emerald-300", HELD: "text-slate-300", FAILED: "text-rose-300" };

export default function SentinelDashboard() {
  const [mode, setMode] = useState<AppMode>("SANDBOX");
  const [tab, setTab] = useState<Tab>("war-room");
  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [selectedId, setSelectedId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState<{ message: string; error: boolean } | null>(null);
  const selected = dashboard?.channel.incidents.find((incident) => incident.id === selectedId) ?? null;
  const feedback = useCallback((message: string, isError = false) => { setToast({ message, error: isError }); window.setTimeout(() => setToast(null), 5000); }, []);
  const refresh = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch(`/api/dashboard?mode=${mode}`); const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Dashboard tidak dapat dimuat");
      const next = data as DashboardResponse; setDashboard(next);
      setSelectedId((current) => current && next.channel.incidents.some((item) => item.id === current) ? current : next.channel.incidents[0]?.id ?? "");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Gagal memuat dashboard"); }
    finally { setLoading(false); }
  }, [mode]);
  useEffect(() => { const timer = window.setTimeout(() => { void refresh(); }, 0); return () => window.clearTimeout(timer); }, [refresh]);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const oauth = params.get("oauth");
    const modeTimer = params.get("mode") === "LIVE" ? window.setTimeout(() => setMode("LIVE"), 0) : undefined;
    const toastMessage = oauth === "connected" ? "Akun Google terhubung (Auto-Patch & Gmail Sync aktif)." : oauth === "error" ? "Koneksi Google gagal atau dibatalkan. Coba hubungkan kembali." : oauth === "not_configured" ? "Google OAuth belum dikonfigurasi oleh administrator." : null;
    const toastTimer = toastMessage ? window.setTimeout(() => feedback(toastMessage, oauth !== "connected"), 0) : undefined;
    if (oauth) window.history.replaceState({}, "", window.location.pathname);
    return () => { if (modeTimer !== undefined) window.clearTimeout(modeTimer); if (toastTimer !== undefined) window.clearTimeout(toastTimer); };
  }, [feedback]);
  function selectIncident(incident: Incident) { setSelectedId(incident.id); setTab("war-room"); }
  return <main className="mx-auto min-h-dvh w-full max-w-[1600px] overflow-x-clip px-3 py-4 sm:px-6 sm:py-6 lg:px-8">
    <CommandHeader mode={mode} setMode={setMode} stats={dashboard?.stats ?? null} incidents={dashboard?.channel.incidents ?? []} channelName={dashboard?.channel.name} onIncident={selectIncident} onRefresh={refresh} onFeedback={feedback}/>
    <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800"><div className="flex gap-1"><button onClick={() => setTab("war-room")} className={`min-h-11 border-b-2 px-4 text-sm ${tab === "war-room" ? "border-cyan-400 text-slate-100" : "border-transparent text-slate-500"}`}>War Room</button><button onClick={() => setTab("vault")} className={`min-h-11 border-b-2 px-4 text-sm ${tab === "vault" ? "border-cyan-400 text-slate-100" : "border-transparent text-slate-500"}`}>License Vault</button></div><button onClick={() => void refresh()} disabled={loading} className="inline-flex min-h-11 items-center gap-2 px-2 text-xs text-slate-400 disabled:opacity-50"><RefreshCw size={14} className={loading ? "animate-spin" : ""}/> Segarkan data</button></div>
    {toast && <div role="status" className={`fixed bottom-4 right-4 z-50 max-w-[calc(100vw-2rem)] rounded-lg border px-4 py-3 text-sm shadow-lg ${toast.error ? "border-rose-500/40 bg-rose-950 text-rose-100" : "border-emerald-500/40 bg-emerald-950 text-emerald-100"}`}>{toast.message}</div>}
    {mode === "LIVE" && tab === "war-room" && <div className="mt-5"><LiveModePanel onIncident={selectIncident} onRefresh={refresh} onFeedback={feedback}/></div>}
    {tab === "vault" ? <div className="mt-5"><LicenseVaultPanel mode={mode} onFeedback={feedback}/></div> : <div className="mt-5 grid items-start gap-4 xl:grid-cols-[minmax(300px,.85fr)_minmax(0,1.4fr)]">
      <div className="space-y-4"><section className="surface-panel rounded-xl p-4"><div className="flex items-center justify-between"><div><h2 className="text-sm font-semibold">Antrean Insiden</h2><p className="mt-1 text-xs text-slate-500">{dashboard?.channel.incidents.length ?? 0} catatan insiden</p></div><AlertTriangle size={17} className="text-amber-300"/></div>{error && <div className="mt-3 rounded border border-rose-500/30 p-3 text-xs text-rose-200">{error}<button onClick={() => void refresh()} className="ml-2 underline">Coba lagi</button></div>}{loading && !dashboard ? <div className="mt-3 animate-pulse rounded bg-slate-800 p-8"/> : dashboard?.channel.incidents.length ? <ul className="mt-3 space-y-2">{dashboard.channel.incidents.map((incident) => <li key={incident.id}><button onClick={() => setSelectedId(incident.id)} className={`w-full rounded-lg border p-3 text-left transition-colors ${selectedId === incident.id ? "border-cyan-400/50 bg-cyan-950/20" : "border-slate-700 bg-slate-950/30 hover:border-slate-500"}`}><div className="flex items-center justify-between gap-2"><span className="truncate text-[10px] font-semibold tracking-wide text-slate-300">{incident.type.replaceAll("_", " ")}</span><span className={`shrink-0 text-[10px] ${incidentStyle[incident.status]}`}>{incident.status}</span></div><p className="mt-1 line-clamp-2 text-xs text-slate-400">{incident.video.title}</p><div className="mt-2 flex items-center justify-between gap-2"><span className="text-[10px] text-slate-500">{formatRelativeTime(incident.createdAt)}</span><span className="font-mono text-[10px] text-rose-200">{formatIdr(incident.revenueAtRiskPerHour)}/jam</span></div>{(incident.status === "DETECTED" || incident.status === "FAILED") && <span className="mt-2 inline-flex items-center gap-1 text-[10px] text-cyan-300"><Clock3 size={11}/> Siap investigasi</span>}</button></li>)}</ul> : <div className="mt-4 rounded-lg border border-dashed border-slate-700 p-6 text-center"><p className="text-xs text-slate-400">Belum ada insiden aktif.</p><p className="mt-1 text-[10px] text-slate-600">{mode === "LIVE" ? "Gunakan YouTube Pre-Flight atau Email-as-Webhook di atas untuk membuat audit." : "Gunakan Incident Simulator di atas untuk membuat skenario."}</p></div>}</section>
        <section className="surface-panel rounded-xl p-4"><div className="flex items-center justify-between"><div><h2 className="text-sm font-semibold">Radar Video 48 Jam</h2><p className="mt-1 text-xs text-slate-500">Status monetisasi &amp; performa kanal</p></div><Film size={17} className="text-cyan-300"/></div>{loading && !dashboard ? <div className="mt-3 animate-pulse rounded bg-slate-800 p-8"/> : <div className="mt-3 space-y-2">{dashboard?.channel.videos.map((video, index) => { const videoIncident = dashboard.channel.incidents.find((item) => item.videoId === video.id); const duration = ["14:22", "18:05", "12:48"][index % 3]; const monetization = video.monetizationStatus === "GREEN" ? { mark: "$", label: "Monetisasi Penuh", tone: "text-emerald-300 border-emerald-500/30" } : video.monetizationStatus === "YELLOW" ? { mark: "$", label: "Dolar Kuning / Terbatas", tone: "text-amber-200 border-amber-500/30" } : video.monetizationStatus === "CLAIMED" ? { mark: "©", label: "Klaim Hak Cipta", tone: "text-rose-300 border-rose-500/30" } : { mark: "!", label: "Copyright Strike", tone: "text-rose-300 border-rose-500/30" }; return <button key={video.id} onClick={() => videoIncident && selectIncident(videoIncident)} className={`w-full rounded-lg border bg-slate-950/30 p-3 text-left ${videoIncident ? "hover:border-cyan-500/50" : "cursor-default"}`}><div className="flex gap-3"><div className="relative aspect-video w-28 shrink-0 overflow-hidden rounded-md bg-slate-800 sm:w-36">{video.mode === "LIVE" && /^[a-zA-Z0-9_-]{11}$/.test(video.externalVideoId) ? <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`https://i.ytimg.com/vi/${video.externalVideoId}/hqdefault.jpg`} alt={video.title} className="h-full w-full object-cover" onError={(event) => { event.currentTarget.style.display = "none"; }}/>
              </> : <div className="flex h-full flex-col justify-between bg-gradient-to-br from-slate-800 via-slate-950 to-rose-950/70 p-2"><span className="text-[8px] font-semibold tracking-wider text-cyan-200">HD · 48H WINDOW</span><span className="self-end rounded bg-black/80 px-1.5 py-0.5 font-mono text-[9px] text-white">{duration}</span></div>}</div><div className="min-w-0 flex-1"><div className="flex items-start justify-between gap-2"><h3 className="line-clamp-2 text-xs font-medium leading-relaxed">{video.title}</h3><span title={monetization.label} className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-1 text-[9px] ${monetization.tone}`}><b className="text-xs">{monetization.mark}</b><span className="hidden sm:inline">{monetization.label}</span></span></div><div className="mt-2 flex flex-wrap items-center gap-3 text-[10px] text-slate-500"><span className="inline-flex items-center gap-1"><Gauge size={11}/> {formatNumber(video.viewsPerHour)} tayangan/jam</span><span>{formatRelativeTime(video.publishedAt)}</span></div><div className="mt-2 flex flex-wrap gap-1">{video.tags.slice(0, 4).map((tag) => <span key={tag} className="rounded bg-slate-800 px-1.5 py-1 text-[9px] text-slate-400">{tag}</span>)}</div></div></div></button>; })}{dashboard?.channel.videos.length === 0 && <p className="py-5 text-center text-xs text-slate-500">Belum ada video terdaftar.</p>}</div>}</section></div>
      <IncidentInspector incident={selected} onRefresh={refresh} onFeedback={feedback}/>
    </div>}
    <footer className="mt-8 border-t border-slate-800 py-4 text-center text-[10px] tracking-wide text-slate-600">SENTINEL48 · CREATOR OPERATIONS CONTROL · DETERMINISTIC RISK · HUMAN-APPROVED EXECUTION</footer>
  </main>;
}
