"use client";

import { useState } from "react";
import { Check, X } from "lucide-react";

/** "Coming / Not coming" for one day on the organisation's bus (no answer = coming). */
export function ComingToggle({ riderId, date, label, initial }: { riderId: number; date: string; label: string; initial: boolean }) {
  const [coming, setComing] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  async function set(v: boolean) {
    if (v === coming || busy) return;
    setBusy(true);
    setError(false);
    const res = await fetch("/api/me/transport", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ riderId, date, coming: v }) }).catch(() => null);
    if (res?.ok) setComing(v);
    else setError(true);
    setBusy(false);
  }
  return (
    <div>
      <div className="mb-1 text-xs font-bold uppercase tracking-wider text-slate-400">{label}</div>
      <div className="grid grid-cols-2 gap-2" role="group" aria-label={label}>
        <button type="button" aria-pressed={coming} disabled={busy} onClick={() => set(true)} className={`btn py-2.5 ${coming ? "bg-emerald-600 text-white" : "border border-slate-200 text-slate-600"}`}>
          <Check className="size-4" /> Coming
        </button>
        <button type="button" aria-pressed={!coming} disabled={busy} onClick={() => set(false)} className={`btn py-2.5 ${!coming ? "bg-slate-700 text-white" : "border border-slate-200 text-slate-600"}`}>
          <X className="size-4" /> Not coming
        </button>
      </div>
      {error && <p className="mt-1 text-xs text-red-600">Couldn&apos;t save. Please try again.</p>}
    </div>
  );
}
