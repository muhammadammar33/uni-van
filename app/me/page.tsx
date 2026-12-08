import type { Metadata } from "next";
import { TransportBanner } from "@/components/TransportBanner";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, BadgeCheck, BellRing, BusFront, Car, Heart, LogOut, Phone, Plus, Route, Ticket, UserRound } from "lucide-react";
import { myFavorites } from "@/lib/favorites";
import { transportFor } from "@/lib/transport";
import { Logo } from "@/components/Logo";
import { DeleteAccount } from "@/components/DeleteAccount";
import { currentUser, myTrips, setupNeeded } from "@/lib/account";
import { displayPhone, formatDate, formatTime, todayLocal } from "@/lib/format";
import { identityByPhone } from "@/lib/identity";
import { describeSchedule } from "@/lib/schedule";
import { myRouteAlerts } from "@/lib/routeAlerts";
import { removeRouteAlert } from "./actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "My account", robots: { index: false } };

const STATUS: Record<string, [string, string]> = {
  active: ["Live", "bg-emerald-50 text-emerald-700"],
  pending: ["Waiting for ID check", "bg-amber-50 text-amber-800"],
  paused: ["Paused", "bg-slate-100 text-slate-600"],
  cancelled: ["Cancelled", "bg-red-50 text-red-700"],
};
const ID_LABEL: Record<string, string> = { none: "Not sent yet", pending: "Being checked (within 24 hours)", approved: "Verified", rejected: "Not approved: send it again" };

/** The signed-in rider/driver: their details, rides they offer and seats they booked, on any phone. */
export default async function MePage() {
  const u = await currentUser();
  if (!u) redirect("/signin?next=/me");
  const [{ rides, bookings }, ident, unfinished, alerts, favs, transport] = await Promise.all([
    myTrips(u),
    u.phone ? identityByPhone(u.phone) : null,
    setupNeeded(u),
    myRouteAlerts(u.id),
    myFavorites(u.id),
    transportFor(u.email),
  ]);
  const routeHref = (r: { from: string; to: string; kind: string }) => `/search?${new URLSearchParams({ from: r.from, to: r.to, ...(r.kind === "intercity" ? { kind: r.kind } : {}) })}`;
  const today = todayLocal();
  return (
    <div className="min-h-dvh pb-16">
      <TransportBanner />
      <header className="bg-hero px-4 pb-16 pt-4 text-white">
        <div className="mx-auto max-w-2xl">
          <Link href="/" aria-label="Home">
            <Logo light />
          </Link>
          <div className="mt-6 flex items-center gap-4">
            <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-full bg-white/15 text-2xl font-bold ring-2 ring-white/30">
              {u.picture ? (
                // eslint-disable-next-line @next/next/no-img-element -- Google profile picture
                <img src={u.picture} alt="" referrerPolicy="no-referrer" className="size-full object-cover" />
              ) : (
                u.name.slice(0, 1).toUpperCase()
              )}
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-2xl font-extrabold tracking-tight">{u.name}</h1>
              <p className="truncate text-teal-50/90">{u.email}</p>
            </div>
          </div>
        </div>
      </header>
      <main className="mx-auto -mt-10 max-w-2xl space-y-4 px-4">
        {unfinished && (
          <Link href="/welcome?next=/me" className="card flex items-center gap-3 !bg-amber-50 ring-1 ring-amber-200">
            <BadgeCheck className="size-6 shrink-0 text-amber-600" />
            <span className="min-w-0 flex-1">
              <span className="block font-bold text-amber-900">Finish setting up</span>
              <span className="block text-sm text-amber-800">Verify your WhatsApp number and ID (once) to book and offer rides.</span>
            </span>
            <ArrowRight className="size-4 shrink-0 text-amber-700" />
          </Link>
        )}
        <section className="card divide-y divide-slate-100 !py-2">
          <div className="flex items-center gap-3 py-3">
            <Phone className="size-5 shrink-0 text-brand" />
            <div className="min-w-0 flex-1">
              <div className="text-sm text-slate-500">WhatsApp number</div>
              <div className="font-semibold">{u.phone ? displayPhone(u.phone) : "Not added yet: it's checked the first time you offer or book a ride"}</div>
            </div>
          </div>
          <div className="flex items-center gap-3 py-3">
            <BadgeCheck className="size-5 shrink-0 text-brand" />
            <div className="min-w-0 flex-1">
              <div className="text-sm text-slate-500">ID check</div>
              <div className="font-semibold">
                {!ident ? "Not sent yet: asked the first time you offer or book" : ident.driverStatus !== "none" ? `Driver: ${ID_LABEL[ident.driverStatus]}` : `Rider: ${ID_LABEL[ident.riderStatus]}`}
              </div>
            </div>
          </div>
        </section>

        <section className="card">
          <div className="mb-2 flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 font-bold">
              <Ticket className="size-5 text-brand" /> My bookings
            </h2>
            <Link href="/search" className="text-sm font-semibold text-brand">
              Find a ride
            </Link>
          </div>
          {bookings.length === 0 ? (
            <p className="py-2 text-sm text-slate-500">No upcoming bookings.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {bookings.map(({ ride, booking, from, to }) => (
                <li key={booking.id}>
                  <Link href={`/r/${ride.slug}`} className="flex items-center gap-3 py-3">
                    <div className="w-14 shrink-0 text-center">
                      <div className="text-xs font-bold uppercase text-brand">{booking.date === today ? "Today" : formatDate(booking.date)}</div>
                      <div className="text-sm font-extrabold">{formatTime(ride.departTime)}</div>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-semibold">
                        {from} → {to}
                      </div>
                      <div className="text-xs text-slate-500">
                        {ride.driverName.split(" ")[0]} · {ride.car} · code <span className="font-mono font-bold">{booking.code}</span>
                        {booking.boardedAt && " · on board ✓"}
                      </div>
                    </div>
                    <ArrowRight className="size-4 shrink-0 text-slate-300" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card">
          <div className="mb-2 flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 font-bold">
              <Car className="size-5 text-brand" /> Rides I offer
            </h2>
            <Link href="/offer" className="inline-flex items-center gap-1 text-sm font-semibold text-brand">
              <Plus className="size-4" /> Offer a ride
            </Link>
          </div>
          {rides.length === 0 ? (
            <p className="py-2 text-sm text-slate-500">None yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {rides.map(({ ride, route }) => {
                const [label, cls] = STATUS[ride.status] ?? [ride.status, "bg-slate-100"];
                return (
                  <li key={ride.id}>
                    <Link href={`/r/manage/${ride.manageToken}`} className="flex items-center gap-3 py-3">
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-semibold">
                          {route[0]} → {route[route.length - 1]}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                          <span>
                            {formatTime(ride.departTime)} · {describeSchedule({ kind: ride.schedule, date: ride.date, days: ride.days, until: ride.until })}
                          </span>
                          <span className={`rounded-full px-2 font-bold ${cls}`}>{label}</span>
                        </div>
                      </div>
                      <span className="shrink-0 text-sm font-semibold text-brand">Manage</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {(transport.member.length > 0 || transport.driver.length > 0) && (
          <Link href="/transport" className="card flex items-center gap-3">
            <BusFront className="size-6 shrink-0 text-brand" />
            <span className="min-w-0 flex-1">
              <span className="block font-bold">My transport</span>
              <span className="block truncate text-sm text-slate-500">
                {transport.member[0] ? `${transport.member[0].org} · ${transport.member[0].bus?.name ?? "No bus yet"}` : `${transport.driver[0].org} · you drive ${transport.driver[0].name}`}
              </span>
            </span>
            <ArrowRight className="size-4 text-slate-400" />
          </Link>
        )}

        <section className="card">
          <h2 className="flex items-center gap-2 font-bold">
            <Heart className="size-5 text-brand" /> Favourites
          </h2>
          {favs.rides.length + favs.drivers.length + favs.routes.length === 0 ? (
            <p className="mt-1 text-sm text-slate-500">Save rides, drivers and routes with the heart button to find them here in one tap.</p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100 text-sm">
              {favs.rides.map((r) => (
                <li key={`r${r.slug}`}>
                  <Link href={`/r/${r.slug}`} className="flex items-center gap-3 py-2">
                    <Car className="size-4 shrink-0 text-brand" />
                    <span className="min-w-0 flex-1 truncate">
                      <b>{r.from}</b> → <b>{r.to}</b> · {formatTime(r.departTime)}
                      {r.status !== "active" && <span className="text-slate-500"> ({STATUS[r.status]?.[0] ?? r.status})</span>}
                    </span>
                    <ArrowRight className="size-4 text-slate-400" />
                  </Link>
                </li>
              ))}
              {favs.drivers.map((d, i) => (
                <li key={`d${i}`} className="py-2">
                  <div className="flex items-center gap-3">
                    <UserRound className="size-4 shrink-0 text-brand" />
                    <b className="flex-1">{d.name}</b>
                    <span className="text-xs text-slate-500">{d.rides.length ? `${d.rides.length} live ride${d.rides.length === 1 ? "" : "s"}` : "No live rides now"}</span>
                  </div>
                  {d.rides.map((r) => (
                    <Link key={r.slug} href={`/r/${r.slug}`} className="ml-7 block truncate py-0.5 text-brand underline">
                      {r.from} → {r.to} · {formatTime(r.departTime)}
                    </Link>
                  ))}
                </li>
              ))}
              {favs.routes.map((r, i) => (
                <li key={`t${i}`}>
                  <Link href={routeHref(r)} className="flex items-center gap-3 py-2">
                    <Route className="size-4 shrink-0 text-brand" />
                    <span className="min-w-0 flex-1 truncate">
                      <b>{r.fromName}</b> → <b>{r.toName}</b>
                    </span>
                    <span className="text-xs text-brand">Search</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        {alerts.length > 0 && (
          <section className="card">
            <h2 className="flex items-center gap-2 font-bold">
              <BellRing className="size-5 text-brand" /> Route alerts
            </h2>
            <p className="mt-1 text-sm text-slate-500">You’ll get a notification in the app when a ride is offered on these routes.</p>
            <ul className="mt-3 divide-y divide-slate-100">
              {alerts.map((a) => (
                <li key={a.id} className="flex items-center gap-3 py-2 text-sm">
                  <span className="min-w-0 flex-1">
                    <b>{a.fromName}</b> → <b>{a.toName}</b>
                    <span className="block text-xs text-slate-500">Until {formatDate(a.expiresAt.toISOString().slice(0, 10))}</span>
                  </span>
                  <form action={removeRouteAlert}>
                    <input type="hidden" name="id" value={a.id} />
                    <button className="btn-ghost !py-1.5 text-xs">Stop</button>
                  </form>
                </li>
              ))}
            </ul>
          </section>
        )}

        <form action="/api/auth/logout" method="post">
          <button className="btn-ghost w-full">
            <LogOut className="size-4" /> Sign out
          </button>
        </form>
        <DeleteAccount />
      </main>
    </div>
  );
}
