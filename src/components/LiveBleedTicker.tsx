"use client";

import { useEffect, useState } from "react";
import type { IncidentStatus } from "@/lib/types";

export default function LiveBleedTicker({ revenueAtRiskPerHour, status, createdAt, protectedRevenue24hIdr = 0 }: { revenueAtRiskPerHour: number; status?: IncidentStatus; createdAt?: string; protectedRevenue24hIdr?: number }) {
  const [elapsed, setElapsed] = useState(0);
  const active = revenueAtRiskPerHour > 0 && status !== "RESOLVED";
  useEffect(() => {
    if (!active) return;
    const start = createdAt ? new Date(createdAt).getTime() : Date.now();
    const update = () => setElapsed(Math.min(3600, Math.max(0, Math.floor((Date.now() - start) / 1000))));
    const initialTimer = window.setTimeout(update, 0);
    const interval = window.setInterval(() => setElapsed((previous) => Math.min(3600, Math.max(previous + 1, Math.floor((Date.now() - start) / 1000)))), 1000);
    return () => { window.clearTimeout(initialTimer); window.clearInterval(interval); };
  }, [active, createdAt]);

  if (active) {
    const perSecond = revenueAtRiskPerHour / 3600;
    const loss = perSecond * elapsed;
    return <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-rose-200"><span className="size-2 rounded-full bg-rose-500 animate-pulse"/><span className="mono-telemetry">Rp {perSecond.toLocaleString("id-ID", { maximumFractionDigits: 2 })}/detik</span><span className="text-slate-500">(Simulasi detak kebocoran)</span><span className="mono-telemetry text-rose-300">−Rp {loss.toLocaleString("id-ID", { maximumFractionDigits: 0 })}</span></div>;
  }
  if ((revenueAtRiskPerHour === 0 || status === "RESOLVED") && protectedRevenue24hIdr > 0) return <span className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 px-2 py-1 text-[10px] text-emerald-300"><span className="size-1.5 rounded-full bg-emerald-400"/>Kebocoran Dihentikan</span>;
  return null;
}
