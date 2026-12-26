"use client";

import { Mail, ShieldAlert } from "lucide-react";
import type { Incident } from "@/lib/types";
import { formatDurationSec, formatNumber, formatRelativeTime } from "@/lib/types";

const record = (value: unknown): Record<string, unknown> => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
const text = (value: unknown, fallback = "Tidak tersedia") => typeof value === "string" || typeof value === "number" ? String(value) : fallback;
const keywords = ["pembunuhan", "sadis", "darah", "berdarah", "kriminal", "kekerasan", "mayat", "senjata", "bunuh diri", "narkoba", "teror", "murder", "blood", "graphic violence"];

export default function IncidentSourcePreview({ incident }: { incident: Incident }) {
  const raw = record(incident.rawPayloadJson);
  const evidence = record(incident.evidenceSummaryJson);
  const flagged = Array.isArray(evidence.flaggedKeywords) ? evidence.flaggedKeywords.filter((item): item is string => typeof item === "string") : keywords.filter((word) => `${incident.video.title} ${JSON.stringify(raw)}`.toLowerCase().includes(word));
  if (incident.type === "FALSE_CONTENT_ID") {
    const start = typeof raw.timestampStartSec === "number" ? raw.timestampStartSec : 0;
    const end = typeof raw.timestampEndSec === "number" ? raw.timestampEndSec : start;
    const timestampRange = typeof raw.timestampRange === "string" && raw.timestampRange.trim() ? raw.timestampRange : `${formatDurationSec(start)} – ${formatDurationSec(end)}`;
    return <article className="rounded-xl border border-rose-500/30 bg-rose-950/10 p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2 text-rose-200"><Mail size={16}/><span className="text-xs font-semibold">Notifikasi Email YouTube Masuk</span></div><span className="rounded-full border border-rose-500/30 px-2 py-1 text-[9px] text-rose-200">Email-as-Webhook Trigger</span></div><p className="mt-3 text-[10px] text-slate-500">From: YouTube Copyright &lt;noreply@youtube.com&gt;</p><p className="mt-1 text-xs text-slate-300">Subject: {text(raw.sourceEmailSubject ?? raw.subject, incident.summary)}</p><div className="mt-3 grid gap-2 sm:grid-cols-2"><SourceFact label="Pengklaim" value={text(raw.claimantName)}/><SourceFact label="Aset" value={text(raw.claimedAsset)}/><SourceFact label="Segmen Timestamp" value={timestampRange}/><SourceFact label="Kebijakan" value="Pendapatan dialihkan ke pengklaim"/></div></article>;
  }
  if (incident.type === "YELLOW_DOLLAR") return <article className="rounded-xl border border-amber-500/30 bg-amber-950/10 p-4"><div className="flex items-center gap-2"><span className="grid size-8 place-items-center rounded-full border border-amber-400/40 text-xl font-bold text-amber-300">$</span><div><p className="text-xs font-semibold text-amber-200">Peringatan Ad Suitability YouTube Studio</p><p className="text-[10px] text-slate-500">Konten ditandai untuk peninjauan kelayakan iklan</p></div></div><div className="mt-3 flex flex-wrap gap-1.5">{flagged.length ? flagged.map((word) => <span key={word} className="rounded border border-rose-500/30 bg-rose-950/30 px-2 py-1 text-[10px] text-rose-200">{word}</span>) : <span className="text-xs text-slate-500">Belum ada kata sensitif yang dikonfirmasi.</span>}</div></article>;
  const original = incident.video as typeof incident.video & { viewsCount?: number; publishedAt?: string };
  const similarity = typeof raw.transcriptSimilarityPercent === "number" ? Math.max(0, Math.min(100, raw.transcriptSimilarityPercent)) : 0;
  return <article className="rounded-xl border border-rose-500/30 bg-rose-950/10 p-4"><div className="mb-3 flex items-center gap-2 text-rose-200"><ShieldAlert size={16}/><span className="text-xs font-semibold">Perbandingan Video Asli vs Video Bajakan</span></div><div className="grid gap-2 sm:grid-cols-2"><div className="rounded-lg border border-emerald-500/20 bg-slate-950/50 p-3"><p className="text-[9px] tracking-widest text-emerald-300">VIDEO ASLI KREATOR</p><p className="mt-2 text-xs font-medium text-slate-200">{incident.video.title}</p><p className="mt-2 text-[10px] text-slate-500">{formatNumber(original.viewsCount ?? 0)} views · {original.publishedAt ? formatRelativeTime(original.publishedAt) : "Waktu rilis tercatat"}</p></div><div className="rounded-lg border border-rose-500/20 bg-slate-950/50 p-3"><p className="text-[9px] tracking-widest text-rose-300">DIDUGA RE-UPLOADER</p><p className="mt-2 text-xs font-medium text-slate-200">{text(raw.suspectTitle, text(raw.suspectVideoRef))}</p><p className="mt-1 text-[10px] text-slate-400">Kanal: {text(raw.suspectChannelName)} · {formatNumber(typeof raw.suspectViewsCount === "number" ? raw.suspectViewsCount : 0)} views</p><p className="mt-1 text-[10px] text-slate-500">Segmen cocok: {text(raw.matchedSegmentRange)}</p><div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-800"><div className="h-full bg-rose-400" style={{ width: `${similarity}%` }}/></div><p className="mt-1 text-right font-mono text-[10px] text-rose-200">Kemiripan {similarity}%</p></div></div></article>;
}

export function BeforeAfterPreview({ originalTitle, originalTags, safeTitle, safeTags }: { originalTitle: string; originalTags: string[]; safeTitle: string; safeTags: string[] }) {
  const mark = (value: string) => {
    const parts = value.split(new RegExp(`(${keywords.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi"));
    return parts.map((part, index) => keywords.some((word) => part.toLowerCase() === word) ? <mark key={index} className="rounded bg-rose-900/70 px-0.5 text-rose-100">{part}</mark> : <span key={index}>{part}</span>);
  };
  return <div className="grid gap-2 sm:grid-cols-2"><div className="rounded-md border border-rose-500/25 bg-rose-950/10 p-3"><p className="text-[9px] font-semibold tracking-widest text-rose-300">SEBELUM — DOLAR KUNING</p><p className="mt-2 text-xs">{mark(originalTitle)}</p><div className="mt-2 flex flex-wrap gap-1">{originalTags.map((tag) => <span key={tag} className="rounded bg-slate-800 px-1.5 py-1 text-[9px]">{mark(tag)}</span>)}</div></div><div className="rounded-md border border-emerald-500/25 bg-emerald-950/10 p-3"><p className="text-[9px] font-semibold tracking-widest text-emerald-300">SESUDAH — USULAN AMAN</p><p className="mt-2 text-xs">{safeTitle || "Judul aman belum diisi"}</p><div className="mt-2 flex flex-wrap gap-1">{safeTags.map((tag) => <span key={tag} className="rounded bg-slate-800 px-1.5 py-1 text-[9px]">{tag}</span>)}</div><span className="mt-3 inline-flex rounded-full border border-emerald-500/30 px-2 py-1 text-[9px] text-emerald-200">$ Hijau · Ramah Pengiklan</span></div></div>;
}

function SourceFact({ label, value }: { label: string; value: string }) { return <div className="rounded-md border border-slate-700 bg-slate-950/40 p-2"><p className="text-[9px] text-slate-500">{label}</p><p className="mt-1 text-xs text-slate-200">{value}</p></div>; }
