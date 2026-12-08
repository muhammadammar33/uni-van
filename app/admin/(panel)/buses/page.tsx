import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, count, eq } from "drizzle-orm";
import { Bus, Clock, MapPin, Pencil, Phone, Plus, Trash2, UserCheck, UserX } from "lucide-react";
import { ConfirmButton } from "@/components/admin/ConfirmButton";
import { requireOrg } from "@/lib/auth";
import { requireDb, schema as s } from "@/lib/db";
import { displayPhone, formatTime, todayLocal } from "@/lib/format";
import { orgInfo } from "@/lib/orgTypes";
import { busList } from "@/lib/transport";
import { deleteBus, saveBus } from "../../busActions";

export const metadata = { title: "Buses" };

const stopsText = (b: s.Bus) => b.stops.map((x) => (x.time ? `${x.name} ${x.time}` : x.name)).join("\n");

/** The organisation's buses and vans: driver, times, stops, and who's coming today. */
export default async function BusesPage({ searchParams }: PageProps<"/admin/buses">) {
  const { org } = await requireOrg();
  const info = orgInfo(org.type);
  if (!info.roster) notFound();
  const sp = await searchParams;
  const editId = Number(sp.edit) || null;
  const adding = sp.new === "1";
  const db = requireDb();
  const [buses, counts] = await Promise.all([
    db.select().from(s.buses).where(eq(s.buses.orgId, org.id)).orderBy(asc(s.buses.name)),
    db
      .select({ busId: s.riders.busId, n: count() })
      .from(s.riders)
      .where(and(eq(s.riders.orgId, org.id), eq(s.riders.active, true)))
      .groupBy(s.riders.busId),
  ]);
  const today = todayLocal();
  const lists = await Promise.all(buses.map((b) => busList(b.id, today)));
  const editing = buses.find((b) => b.id === editId) ?? null;
  const unassigned = counts.find((c) => c.busId === null)?.n ?? 0;

  const form = (b: s.Bus | null) => (
    <section className="card mb-5">
      <h2 className="mb-3 font-bold">{b ? `Edit ${b.name}` : "Add a bus or van"}</h2>
      <form action={saveBus.bind(null, b?.id ?? null)} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <input name="name" required maxLength={40} placeholder="Bus / van number, e.g. Bus 4 or LEB-1234" className="input" defaultValue={b?.name} aria-label="Bus or van number" />
          <input name="driverName" maxLength={60} placeholder="Driver's name" className="input" defaultValue={b?.driverName ?? ""} aria-label="Driver's name" />
          <input name="driverPhone" type="tel" placeholder="Driver's phone, e.g. 0300 1234567" className="input" defaultValue={b?.driverPhone ? displayPhone(b.driverPhone) : ""} aria-label="Driver's phone" />
          <input name="driverEmail" type="email" placeholder="Driver's email (Google), to see who's coming" className="input" defaultValue={b?.driverEmail ?? ""} aria-label="Driver's email" />
          <label className="text-sm font-semibold text-slate-600">
            Morning: leaves the first stop
            <input name="morningTime" type="time" className="input mt-1" defaultValue={b?.morningTime ?? ""} />
          </label>
          <label className="text-sm font-semibold text-slate-600">
            Evening: leaves for home
            <input name="eveningTime" type="time" className="input mt-1" defaultValue={b?.eveningTime ?? ""} />
          </label>
        </div>
        <label className="block text-sm font-semibold text-slate-600">
          Stops in order, one per line, with the morning pickup time
          <textarea name="stops" rows={5} className="input mt-1 font-normal" defaultValue={b ? stopsText(b) : ""} placeholder={"Saddar Chowk 7:10\nCommittee Chowk 7:20\nFaizabad 7:35"} />
        </label>
        <input name="notes" maxLength={500} placeholder="Note for members (optional), e.g. Wait time 2 minutes" className="input" defaultValue={b?.notes ?? ""} aria-label="Note for members" />
        {typeof sp.error === "string" && <p className="text-sm text-red-600">{sp.error}</p>}
        <div className="flex gap-2">
          <button className="btn-primary">{b ? "Save changes" : "Add bus"}</button>
          <Link href="/admin/buses" className="btn-ghost">
            Cancel
          </Link>
        </div>
      </form>
    </section>
  );

  return (
    <>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Buses & vans</h1>
        <Link href="/admin/buses?new=1" className="btn-primary">
          <Plus className="size-4" /> Add bus
        </Link>
      </div>
      <p className="mb-5 text-sm text-slate-600">
        Assign {info.riders} to a bus on the {info.riders} list (or with the Bus column in your Excel file). They sign in to Hamsafar with their email, see their bus,
        stop and time, and say each day whether they&apos;re coming. The driver signs in with their email to see the list.
        {unassigned > 0 && (
          <b className="text-amber-700">
            {" "}
            {unassigned} {info.riders} have no bus yet.
          </b>
        )}
      </p>
      {typeof sp.saved === "string" && <p className="mb-4 rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">Saved {sp.saved}.</p>}
      {(adding || (typeof sp.error === "string" && !editing)) && form(null)}
      {editing && form(editing)}
      {buses.length === 0 && !adding ? (
        <div className="card text-center text-slate-600">No buses yet. Add one, or import your {info.riders} with a Bus column and they&apos;re created for you.</div>
      ) : (
        <ul className="space-y-3">
          {buses.map((b, i) => {
            const list = lists[i];
            const coming = list.filter((r) => r.coming).length;
            return (
              <li key={b.id} className="card !p-4">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="grid size-10 place-items-center rounded-xl bg-brand-lt text-brand-dk">
                    <Bus className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="font-bold">{b.name}</div>
                    <div className="flex flex-wrap gap-x-3 text-xs text-slate-500">
                      {b.driverName && <span>Driver: {b.driverName}</span>}
                      {b.driverPhone && (
                        <span className="flex items-center gap-1">
                          <Phone className="size-3" /> {displayPhone(b.driverPhone)}
                        </span>
                      )}
                      {!b.driverEmail && <span className="text-amber-700">No driver email yet</span>}
                      {(b.morningTime || b.eveningTime) && (
                        <span className="flex items-center gap-1">
                          <Clock className="size-3" /> {[b.morningTime && `Morning ${formatTime(b.morningTime)}`, b.eveningTime && `Evening ${formatTime(b.eveningTime)}`].filter(Boolean).join(" · ")}
                        </span>
                      )}
                      {b.stops.length > 0 && (
                        <span className="flex items-center gap-1">
                          <MapPin className="size-3" /> {b.stops.length} stops
                        </span>
                      )}
                    </div>
                  </div>
                  <span className="text-sm font-semibold text-slate-600">
                    Today: <b className="text-emerald-700">{coming}</b> / {list.length} coming
                  </span>
                  <div className="flex">
                    <Link href={`/admin/buses?edit=${b.id}`} className="p-1.5 text-slate-400 hover:text-ink" aria-label={`Edit ${b.name}`}>
                      <Pencil className="size-4" />
                    </Link>
                    <ConfirmButton action={deleteBus.bind(null, b.id)} confirm={`Delete ${b.name}? Its ${info.riders} stay on your list without a bus.`} className="p-1.5 text-slate-400 hover:text-red-600" title={`Delete ${b.name}`}>
                      <Trash2 className="size-4" />
                    </ConfirmButton>
                  </div>
                </div>
                {list.length > 0 && (
                  <details className="mt-3 border-t border-slate-100 pt-2">
                    <summary className="cursor-pointer text-sm font-semibold text-brand">Today&apos;s list</summary>
                    <ul className="mt-2 divide-y divide-slate-100 text-sm">
                      {list.map((r, j) => (
                        <li key={j} className={`flex items-center gap-2 py-1.5 ${r.coming ? "" : "text-slate-400"}`}>
                          {r.coming ? <UserCheck className="size-4 text-emerald-600" /> : <UserX className="size-4" />}
                          <span className="flex-1 font-medium">{r.name}</span>
                          <span className="text-xs">{r.stop ?? ""}</span>
                          <span className="text-xs">{r.coming ? "Coming" : "Not coming"}</span>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
