"use client";

import { FilePlus2, LoaderCircle, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { License, VaultResponse } from "@/lib/types";
import type { AppMode } from "@/lib/types";
import { formatRelativeTime } from "@/lib/types";

export default function LicenseVaultPanel({ mode, onFeedback }: { mode: AppMode; onFeedback: (message: string, error?: boolean) => void }) {
  const [licenses, setLicenses] = useState<License[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [pending, setPending] = useState(false);
  const [formError, setFormError] = useState("");
  const [form, setForm] = useState({ assetTitle: "", artistOrCreator: "", provider: "", licenseCode: "", assetType: "AUDIO", validFrom: new Date().toISOString().slice(0, 10), validUntil: "", notes: "" });
  const refresh = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch(`/api/vault?mode=${mode}`); const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Gagal memuat License Vault");
      setLicenses((data as VaultResponse).licenses);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Gagal memuat vault"); }
    finally { setLoading(false); }
  }, [mode]);
  useEffect(() => { const timer = window.setTimeout(() => { void refresh(); }, 0); return () => window.clearTimeout(timer); }, [refresh]);
  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setPending(true); setFormError("");
    try {
      const response = await fetch("/api/vault", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...form, mode, validUntil: form.validUntil || undefined }) });
      const data = await response.json(); if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : "Periksa kembali kolom lisensi.");
      setForm({ assetTitle: "", artistOrCreator: "", provider: "", licenseCode: "", assetType: "AUDIO", validFrom: new Date().toISOString().slice(0, 10), validUntil: "", notes: "" });
      await refresh(); setShowForm(false); onFeedback("Lisensi berhasil ditambahkan ke vault.");
    } catch (cause) { const message = cause instanceof Error ? cause.message : "Gagal menambah lisensi"; setFormError(message); onFeedback(message, true); }
    finally { setPending(false); }
  }
  async function remove(id: string) {
    setPending(true);
    try {
      const response = await fetch(`/api/vault/${id}`, { method: "DELETE" }); const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Gagal menghapus lisensi");
      await refresh(); onFeedback("Lisensi dihapus dari vault.");
    } catch (cause) { onFeedback(cause instanceof Error ? cause.message : "Gagal menghapus", true); }
    finally { setPending(false); }
  }
  return <section className="space-y-4"><div className="surface-panel rounded-xl p-4 sm:p-5"><div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-[10px] tracking-[.18em] text-cyan-300">EVIDENCE REGISTRY</p><h2 className="mt-1 text-lg font-semibold">License Vault</h2><p className="mt-1 text-xs text-slate-400">Bukti lisensi yang siap dirujuk saat sengketa klaim.</p></div><button onClick={() => setShowForm((visible) => !visible)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-cyan-500/40 px-3 text-sm text-cyan-200"><FilePlus2 size={16}/>{showForm ? "Tutup Form" : "Tambah Lisensi"}</button></div>
    {showForm && <form onSubmit={(event) => void create(event)} className="mt-4 grid gap-3 rounded-lg border border-slate-700 bg-slate-950/50 p-4 sm:grid-cols-2"><FormField label="Judul aset" name="assetTitle" value={form.assetTitle} onChange={(value) => setForm({ ...form, assetTitle: value })} required/><FormField label="Artis / kreator" name="artistOrCreator" value={form.artistOrCreator} onChange={(value) => setForm({ ...form, artistOrCreator: value })} required/><FormField label="Provider" name="provider" value={form.provider} onChange={(value) => setForm({ ...form, provider: value })} required/><FormField label="Kode lisensi" name="licenseCode" value={form.licenseCode} onChange={(value) => setForm({ ...form, licenseCode: value })} required/><label htmlFor="assetType" className="grid gap-1 text-xs text-slate-300">Jenis aset<select id="assetType" value={form.assetType} onChange={(event) => setForm({ ...form, assetType: event.target.value })} className="min-h-11 rounded-md border border-slate-600 bg-slate-900 px-3 text-sm"><option value="AUDIO">AUDIO</option><option value="FOOTAGE">FOOTAGE</option><option value="SFX">SFX</option></select></label><FormField label="Berlaku sejak" name="validFrom" type="date" value={form.validFrom} onChange={(value) => setForm({ ...form, validFrom: value })} required min="1970-01-01" max="2099-12-31"/><FormField label="Berlaku hingga (opsional)" name="validUntil" type="date" value={form.validUntil} onChange={(value) => setForm({ ...form, validUntil: value })} min="1970-01-01" max="2099-12-31"/><FormField label="Catatan (opsional)" name="notes" value={form.notes} onChange={(value) => setForm({ ...form, notes: value })}/>{formError && <p className="text-xs text-rose-300 sm:col-span-2">{formError}</p>}<div className="sm:col-span-2"><button disabled={pending} className="inline-flex min-h-11 items-center gap-2 rounded-md bg-cyan-400 px-4 text-sm font-semibold text-slate-950 disabled:opacity-50">{pending && <LoaderCircle size={15} className="animate-spin"/>}Simpan lisensi</button></div></form>}
    {error && <div className="mt-4 rounded border border-rose-500/30 p-3 text-sm text-rose-200">{error} <button onClick={() => void refresh()} className="ml-2 underline">Coba lagi</button></div>}
    {loading ? <div className="mt-4 animate-pulse rounded bg-slate-800/60 p-8 text-center text-sm text-slate-500">Memuat lisensi…</div> : licenses.length === 0 ? <p className="mt-4 rounded-lg border border-dashed border-slate-700 p-8 text-center text-sm text-slate-500">Vault kosong. Tambahkan lisensi untuk menyiapkan bukti.</p> : <div className="mt-4 space-y-2">{licenses.map((license) => <article key={license.id} className="grid gap-3 rounded-lg border border-slate-700 bg-slate-950/40 p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-medium">{license.assetTitle}</h3><span className="rounded border border-cyan-500/30 px-2 py-0.5 text-[10px] text-cyan-200">{license.assetType}</span></div><p className="mt-1 text-xs text-slate-400">{license.artistOrCreator} · {license.provider}</p><div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px]"><span className="font-mono text-slate-200">{license.licenseCode}</span><span className="text-slate-500">Valid hingga: {license.validUntil ? new Date(license.validUntil).toLocaleDateString("id-ID") : "Perpetual"}</span><span className="text-slate-600">Ditambahkan {formatRelativeTime(license.createdAt)}</span></div>{license.notes && <p className="mt-1 text-xs text-slate-500">{license.notes}</p>}</div><button disabled={pending} onClick={() => void remove(license.id)} aria-label={`Hapus lisensi ${license.assetTitle}`} className="inline-flex min-h-11 items-center justify-center gap-2 rounded border border-rose-900/60 px-3 text-xs text-rose-300 disabled:opacity-50"><Trash2 size={14}/> Hapus</button></article>)}</div>}</div></section>;
}
function FormField({ label, name, value, onChange, required = false, type = "text", min, max }: { label: string; name: string; value: string; onChange: (value: string) => void; required?: boolean; type?: string; min?: string; max?: string }) { return <label htmlFor={name} className="grid gap-1 text-xs text-slate-300">{label}<input id={name} type={type} value={value} required={required} min={min} max={max} onChange={(event) => onChange(event.target.value)} className="min-h-11 rounded-md border border-slate-600 bg-slate-900 px-3 text-sm text-slate-100 outline-none focus:border-cyan-400"/></label>; }
