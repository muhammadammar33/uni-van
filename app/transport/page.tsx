import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BusFront, Clock, MapPin, Phone, UserCheck, UserX } from "lucide-react";
import { Logo } from "@/components/Logo";
import { ComingToggle } from "@/components/ComingToggle";
import { currentUser } from "@/lib/account";
import { displayPhone, formatTime, todayLocal } from "@/lib/format";
import { busList, transportFor } from "@/lib/transport";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "My transport", robots: { index: false } };

/** An organisation member's bus (stops, times, driver, coming today?) and, for bus drivers, today's list. */
export default async function TransportPage() {
  const u = await currentUser();
  if (!u) redirect("/signin?next=/transport");
  const t = await transportFor(u.email);
  const today = todayLocal();
  const lists = await Promise.all(t.driver.map((d) => busList(d.busId, today)));
  return (
    <div className="min-h-dvh pb-16">
      <header className="bg-hero px-4 pb-16 pt-4 text-white">
        <div className="mx-auto max-w-xl">
          <Link href="/" aria-label="Home">
            <Logo light />
          </Link>
          <h1 className="mt-6 text-3xl font-extrabold tracking-tight">My transport</h1>
          <p className="mt-1 text-teal-50/90">Your organisation&apos;s bus or van, signed in as {u.email}.</p>
        </div>
      </header>
      <main className="mx-auto -mt-10 max-w-xl space-y-4 px-4">
        {!t.member.length && !t.driver.length && (
          <div className="card text-sm text-slate-600">
            This email isn&apos;t on any organisation&apos;s transport list. If your university or company uses Hamsafar, ask its transport office to add <b>{u.email}</b>.
          </div>
        )}
        {t.member.map((m) => {
          const myStop = m.bus?.stops.find((x) => m.stop && x.name.toLowerCase() === m.stop.toLowerCase());
          return (
            <section key={m.riderId} className="card space-y-4">
              <div className="flex items-center gap-3">
                <span className="grid size-11 place-items-center rounded-2xl bg-brand-lt text-brand-dk">
                  <BusFront className="size-6" />
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-400">{m.org}</div>
                  <div className="text-lg font-extrabold">{m.bus?.name ?? "No bus assigned yet"}</div>
                </div>
              </div>
              {m.bus && (
                <>
                  <dl className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <dt className="text-xs font-bold uppercase tracking-wider text-slate-400">Your stop</dt>
                      <dd className="font-semibold">
                        {m.stop ?? "Not set"}
                        {myStop?.time ? ` · ${formatTime(myStop.time)}` : ""}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-bold uppercase tracking-wider text-slate-400">Times</dt>
                      <dd className="font-semibold">
                        {[m.bus.morningTime && `Morning ${formatTime(m.bus.morningTime)}`, m.bus.eveningTime && `Evening ${formatTime(m.bus.eveningTime)}`].filter(Boolean).join(" · ") || "Ask your transport office"}
                      </dd>
                    </div>
                    {m.bus.driverName && (
                      <div className="col-span-2">
                        <dt className="text-xs font-bold uppercase tracking-wider text-slate-400">Driver</dt>
                        <dd className="flex items-center gap-2 font-semibold">
                          {m.bus.driverName}
                          {m.bus.driverPhone && (
                            <a href={`tel:+${m.bus.driverPhone}`} className="flex items-center gap-1 text-brand underline">
                              <Phone className="size-3.5" /> {displayPhone(m.bus.driverPhone)}
                            </a>
                          )}
                        </dd>
                      </div>
                    )}
                  </dl>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {m.days.map((d, i) => (
                      <ComingToggle key={d.date} riderId={m.riderId} date={d.date} label={i === 0 ? "Today" : "Tomorrow"} initial={d.coming} />
                    ))}
                  </div>
                  {m.bus.stops.length > 0 && (
                    <ol className="space-y-1.5 border-t border-slate-100 pt-3 text-sm">
                      {m.bus.stops.map((x, i) => (
                        <li key={i} className={`flex items-center gap-2 ${myStop === x ? "font-bold text-brand-dk" : "text-slate-600"}`}>
                          <MapPin className="size-3.5 shrink-0" /> <span className="flex-1">{x.name}</span>
                          {x.time && (
                            <span className="flex items-center gap-1 text-xs">
                              <Clock className="size-3" /> {formatTime(x.time)}
                            </span>
                          )}
                        </li>
                      ))}
                    </ol>
                  )}
                  {m.bus.notes && <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">{m.bus.notes}</p>}
                </>
              )}
            </section>
          );
        })}
        {t.driver.map((d, i) => {
          const list = lists[i];
          const coming = list.filter((r) => r.coming);
          return (
            <section key={d.busId} className="card space-y-3">
              <div className="flex items-center gap-3">
                <span className="grid size-11 place-items-center rounded-2xl bg-accent-lt text-amber-800">
                  <BusFront className="size-6" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-400">{d.org} · you drive</div>
                  <div className="text-lg font-extrabold">{d.name}</div>
                </div>
                <div className="text-right text-sm">
                  <b className="text-2xl text-emerald-700">{coming.length}</b>
                  <span className="text-slate-500"> / {list.length} today</span>
                </div>
              </div>
              <ul className="divide-y divide-slate-100 text-sm">
                {list.map((r, j) => (
                  <li key={j} className={`flex items-center gap-2 py-2 ${r.coming ? "" : "text-slate-400 line-through"}`}>
                    {r.coming ? <UserCheck className="size-4 shrink-0 text-emerald-600" /> : <UserX className="size-4 shrink-0" />}
                    <span className="min-w-0 flex-1 truncate font-medium">{r.name}</span>
                    <span className="text-xs">{r.stop ?? ""}</span>
                    {r.phone && r.coming && (
                      <a href={`tel:+${r.phone}`} className="p-1 text-brand" aria-label={`Call ${r.name}`}>
                        <Phone className="size-4" />
                      </a>
                    )}
                  </li>
                ))}
                {!list.length && <li className="py-2 text-slate-500">Nobody is assigned to this bus yet.</li>}
              </ul>
            </section>
          );
        })}
        <p className="text-center text-sm text-slate-500">
          You can also use Hamsafar carpool:{" "}
          <Link href="/search" className="font-semibold text-brand underline">
            find a ride
          </Link>
          .
        </p>
      </main>
    </div>
  );
}
