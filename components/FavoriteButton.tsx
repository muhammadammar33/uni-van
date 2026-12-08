"use client";

import { useState } from "react";
import { Heart } from "lucide-react";

/** Saves a ride, driver or route to favourites (signed-out visitors sign in first and come back). */
export function FavoriteButton({
  body,
  initial,
  signedIn,
  label,
  savedLabel,
  className = "",
}: {
  body: Record<string, string>;
  initial: boolean;
  signedIn: boolean;
  label: string;
  savedLabel: string;
  className?: string;
}) {
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);
  async function toggle() {
    if (!signedIn) {
      window.location.assign(`/signin?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
      return;
    }
    setBusy(true);
    const res = await fetch("/api/me/favorites", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...body, on: !on }) }).catch(() => null);
    if (res?.ok) setOn(!on);
    setBusy(false);
  }
  return (
    <button
      type="button"
      onClick={toggle}
      disabled={busy}
      aria-pressed={on}
      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-semibold ring-1 transition ${on ? "bg-accent text-ink ring-accent" : "bg-white/10 ring-white/20 hover:bg-white/20"} ${className}`}
    >
      <Heart className={`size-4 ${on ? "fill-current" : ""}`} /> {on ? savedLabel : label}
    </button>
  );
}
