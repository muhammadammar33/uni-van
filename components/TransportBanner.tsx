import Link from "next/link";
import { BusFront } from "lucide-react";
import { currentUser } from "@/lib/account";
import { formatTime } from "@/lib/format";
import { transportFor } from "@/lib/transport";

/**
 * At the top of the main pages for a signed-in member of an organisation (or one of its bus drivers): their
 * organisation, bus, stop and time, and whether they're coming today. Nothing for everyone else.
 */
export async function TransportBanner() {
  const u = await currentUser();
  if (!u) return null;
  const t = await transportFor(u.email);
  if (!t.member.length && !t.driver.length) return null;
  const m = t.member[0];
  const d = t.driver[0];
  let line: string;
  if (m) {
    const myStop = m.bus?.stops.find((x) => m.stop && x.name.toLowerCase() === m.stop.toLowerCase());
    const time = myStop?.time ?? m.bus?.morningTime ?? null;
    line = [m.org, m.bus?.name ?? "No bus assigned yet", m.stop, time ? formatTime(time) : null].filter(Boolean).join(" · ");
    line += m.days[0].coming ? " · Coming today" : " · Not coming today";
  } else line = `${d.org} · You drive ${d.name}${t.driver.length > 1 ? ` (+${t.driver.length - 1})` : ""} · See who's coming`;
  return (
    <Link href="/transport" className="flex items-center gap-2 bg-ink px-4 py-2 text-sm font-semibold text-white hover:bg-ink/90">
      <BusFront className="size-4 shrink-0 text-accent" />
      <span className="min-w-0 flex-1 truncate">{line}</span>
      <span className="shrink-0 text-xs text-white/70 underline">Open</span>
    </Link>
  );
}
