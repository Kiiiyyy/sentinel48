"use client";

import { Activity, CircleAlert, Clapperboard, RotateCcw, ShieldCheck, LoaderCircle } from "lucide-react";
import { useState } from "react";
import type { AppMode, DashboardStats, Incident, IncidentType } from "@/lib/types";
import { formatIdr } from "@/lib/types";
import LiveBleedTicker from "@/components/LiveBleedTicker";
import GuidedDemoStrip from "@/components/GuidedDemoStrip";

type Props = {
  mode: AppMode; setMode: (mode: AppMode) => void; stats: DashboardStats | null;
  channelName?: string;
  incidents?: Incident[];
  onIncident: (incident: Incident) => void; onRefresh: () => Promise<void>;
  onFeedback: (message: string, error?: boolean) => void;
};
const scenarios: { type: IncidentType; label: string }[] = [
  { type: "FALSE_CONTENT_ID", label: "Trigger: False Content ID" },
  { type: "YELLOW_DOLLAR", label: "Trigger: Dolar Kuning" },
  { type: "FAST_REUPLOADER", label: "Trigger: Fast Re-uploader" },
];

export default function CommandHeader({ mode, setMode, stats, channelName, incidents = [], onIncident, onRefresh, onFeedback }: Props) {
  const [pending, setPending] = useState<string | null>(null);
  async function trigger(type: IncidentType) {
    setPending(type);
    try {
      const response = await fetch("/api/sandbox/trigger", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ scenario: type }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Trigger gagal");
      onIncident(data.incident as Incident);
      await onRefresh();
      onFeedback(data.reused ? "Insiden aktif yang sama dipilih kembali." : "Skenario berhasil dipicu.");
    } catch (error) { onFeedback(error instanceof Error ? error.message : "Trigger gagal", true); }
    finally { setPending(null); }
  }
  async function reset() {
    setPending("reset");
    try {
      const response = await fetch("/api/sandbox/reset", { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Reset gagal");
      await onRefresh(); onFeedback(`Sandbox direset: ${data.channelName}`);
    } catch (error) { onFeedback(error instanceof Error ? error.message : "Reset gagal", true); }
    finally { setPending(null); }
  }
  const kpis = [
    { label: "Video Terpantau (48 Jam)", value: String(stats?.active48hVideos ?? "—"), detail: "Video dalam jendela peluncuran", icon: Clapperboard, tone: "text-cyan-300" },
    { label: "Insiden Aktif", value: String(stats?.openIncidentsCount ?? "—"), detail: `${stats?.waitingApprovalCount ?? 0} menunggu HITL`, icon: CircleAlert, tone: "text-amber-300" },
    { label: "Revenue-at-Risk / Jam", value: formatIdr(stats?.totalRevenueAtRiskPerHourIdr ?? 0), detail: `Proyeksi 24 jam · ${formatIdr((stats?.totalRevenueAtRiskPerHourIdr ?? 0) * 24)}`, icon: Activity, tone: "text-rose-300" },
    { label: "Revenue Terselamatkan (24 Jam)", value: formatIdr(stats?.protectedRevenue24hIdr ?? 0), detail: "Nilai terlindungi setelah resolusi", icon: ShieldCheck, tone: "text-emerald-300" },
  ];
  return <header className="space-y-5">
    <div className="flex flex-col gap-4 border-b border-slate-700/80 pb-5 md:flex-row md:items-center md:justify-between">
      <div className="flex items-center gap-3"><div className="grid size-11 place-items-center rounded-lg border border-cyan-400/40 bg-cyan-950/40 text-cyan-300"><ShieldCheck size={24}/></div><div><h1 className="text-xl font-semibold tracking-tight">SENTINEL<span className="text-cyan-300">48</span></h1><p className="text-xs text-slate-400">48-Hour Launch Guardian</p></div></div>
      <div className="flex flex-wrap items-center gap-3"><span className="rounded-full border border-slate-600 bg-slate-900 px-3 py-2 text-xs text-slate-200">{channelName ?? (mode === "LIVE" ? "Live YouTube Workspace" : "Layar Gelap Cinema")}</span><div className="flex rounded-lg border border-slate-700 bg-slate-900 p-1"><button className={`min-h-10 rounded-md px-3 text-xs ${mode === "SANDBOX" ? "bg-cyan-950 text-cyan-200" : "text-slate-400"}`} onClick={() => setMode("SANDBOX")}>SANDBOX DEMO</button><button className={`min-h-10 rounded-md px-3 text-xs ${mode === "LIVE" ? "bg-cyan-950 text-cyan-200" : "text-slate-400"}`} onClick={() => setMode("LIVE")}>LIVE YOUTUBE</button></div></div>
    </div>
    {mode === "SANDBOX" && <><GuidedDemoStrip incidents={incidents} mode={mode}/><div className="surface-panel flex flex-col gap-3 rounded-xl p-4"><div className="flex items-center justify-between"><div><p className="text-sm font-medium">Incident Simulator</p><p className="text-xs text-slate-400">Picu skenario untuk demo alur investigasi dan HITL.</p></div><span className="rounded-full border border-emerald-500/30 px-2 py-1 text-[10px] tracking-wide text-emerald-300">SANDBOX READY</span></div><div className="flex flex-wrap gap-2">{scenarios.map(({ type, label }) => <button key={type} disabled={pending !== null} onClick={() => void trigger(type)} className="inline-flex min-h-11 items-center gap-2 rounded-md border border-slate-600 bg-slate-900 px-3 text-xs font-medium hover:border-cyan-400/60 disabled:opacity-50">{pending === type ? <LoaderCircle className="animate-spin" size={15}/> : <CircleAlert size={15}/>} {label}</button>)}<button disabled={pending !== null} onClick={() => void reset()} className="inline-flex min-h-11 items-center gap-2 rounded-md border border-rose-900/70 px-3 text-xs text-rose-200 hover:bg-rose-950/40 disabled:opacity-50">{pending === "reset" ? <LoaderCircle className="animate-spin" size={15}/> : <RotateCcw size={15}/>} Reset Sandbox</button></div></div></>}
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{kpis.map(({ label, value, detail, icon: Icon, tone }) => <article key={label} className="surface-panel min-w-0 rounded-xl p-4"><div className="flex items-center justify-between gap-2"><p className="text-xs text-slate-400">{label}</p><Icon size={17} className={tone}/></div><p className={`mt-3 truncate text-xl font-semibold ${tone} tabular-nums`}>{value}</p><p className="mt-1 truncate text-[11px] text-slate-500">{detail}</p>{label === "Revenue-at-Risk / Jam" && <LiveBleedTicker revenueAtRiskPerHour={stats?.totalRevenueAtRiskPerHourIdr ?? 0} protectedRevenue24hIdr={stats?.protectedRevenue24hIdr ?? 0}/>}</article>)}</div>
  </header>;
}
