"use client";

import { Check, Circle, ChevronDown, ChevronUp } from "lucide-react";
import { useState } from "react";
import type { Incident } from "@/lib/types";

export default function GuidedDemoStrip({ incidents, mode }: { incidents: Incident[]; mode: "SANDBOX" | "LIVE" }) {
  const [open, setOpen] = useState(mode === "SANDBOX");
  if (mode !== "SANDBOX") return null;
  const triggered = incidents.length > 0;
  const investigated = incidents.some((incident) => ["WAITING_APPROVAL", "HELD", "RESOLVED"].includes(incident.status));
  const decided = incidents.some((incident) => incident.status === "RESOLVED");
  const steps = [
    { title: "Picu Musibah 48 Jam", done: triggered },
    { title: "Investigasi Agen AI", done: investigated },
    { title: "Keputusan Manusia (HITL)", done: decided },
  ];
  return <section className="surface-panel rounded-xl px-4 py-3"><button onClick={() => setOpen((value) => !value)} className="flex min-h-10 w-full items-center justify-between gap-3 text-left"><div><p className="text-[10px] font-semibold tracking-[.16em] text-cyan-300">DEMO 48 JAM · 3 LANGKAH</p><p className="mt-1 text-xs text-slate-300">Ikuti alur dari alert hingga keputusan kreator.</p></div>{open ? <ChevronUp size={16} className="text-slate-400"/> : <ChevronDown size={16} className="text-slate-400"/>}</button>{open && <><p className="mt-2 max-w-4xl text-xs leading-relaxed text-slate-400">48 jam pertama pasca-upload adalah puncak pendapatan AdSense. Lihat bagaimana agen AI menyelidiki klaim/dolar kuning secara otonom lalu berhenti di gerbang HITL sebelum mengeksekusi aksi berisiko.</p><ol className="mt-3 grid gap-2 sm:grid-cols-3">{steps.map((step, index) => <li key={step.title} className={`flex items-center gap-2 rounded-md border px-3 py-2 text-xs ${step.done ? "border-emerald-500/30 bg-emerald-950/20 text-emerald-200" : "border-slate-700 text-slate-400"}`}><span className="grid size-5 shrink-0 place-items-center rounded-full border border-current">{step.done ? <Check size={12}/> : <Circle size={8} fill="currentColor"/>}</span><span className="text-[10px] text-slate-500">0{index + 1}</span>{step.title}</li>)}</ol></>}</section>;
}
