import "server-only";
import { and, asc, eq, inArray } from "drizzle-orm";
import { requireDb, schema as s } from "@/lib/db";
import { todayLocal } from "@/lib/format";
import { addDays } from "@/lib/schedule";
import { BookingError } from "@/lib/trips";

/**
 * Organisation transport for signed-in people, recognised by the (Google-verified) email of their account:
 * members of an organisation (riders with that email, assigned to a bus) and bus drivers (driverEmail).
 * Members say each day whether they're coming (no answer = coming); drivers see the list.
 */
export type MemberBus = {
  riderId: number;
  org: string;
  orgPhone: string | null;
  name: string;
  stop: string | null;
  bus: { id: number; name: string; driverName: string | null; driverPhone: string | null; morningTime: string | null; eveningTime: string | null; stops: s.BusStop[]; notes: string | null } | null;
  /** Today and tomorrow: coming or not. */
  days: { date: string; coming: boolean }[];
};
export type DriverBus = { busId: number; org: string; name: string; morningTime: string | null; eveningTime: string | null; stops: s.BusStop[] };
export type Transport = { member: MemberBus[]; driver: DriverBus[] };

const busOut = (b: s.Bus) => ({ id: b.id, name: b.name, driverName: b.driverName, driverPhone: b.driverPhone, morningTime: b.morningTime, eveningTime: b.eveningTime, stops: b.stops, notes: b.notes });

export async function transportFor(email: string | null | undefined): Promise<Transport> {
  const e = email?.trim().toLowerCase();
  if (!e) return { member: [], driver: [] };
  const db = requireDb();
  const days = [todayLocal(), addDays(todayLocal(), 1)];
  const [members, drives] = await Promise.all([
    db
      .select({ r: s.riders, org: s.organizations, bus: s.buses })
      .from(s.riders)
      .innerJoin(s.organizations, eq(s.organizations.id, s.riders.orgId))
      .leftJoin(s.buses, eq(s.buses.id, s.riders.busId))
      .where(and(eq(s.riders.email, e), eq(s.riders.active, true), eq(s.organizations.active, true))),
    db
      .select({ b: s.buses, org: s.organizations.name })
      .from(s.buses)
      .innerJoin(s.organizations, eq(s.organizations.id, s.buses.orgId))
      .where(and(eq(s.buses.driverEmail, e), eq(s.organizations.active, true)))
      .orderBy(asc(s.buses.name)),
  ]);
  const answers = members.length
    ? await db
        .select()
        .from(s.busAttendance)
        .where(and(inArray(s.busAttendance.riderId, members.map((m) => m.r.id)), inArray(s.busAttendance.date, days)))
    : [];
  return {
    member: members.map(({ r, org, bus }) => ({
      riderId: r.id,
      org: org.name,
      orgPhone: org.phone,
      name: r.name,
      stop: r.stop,
      bus: bus ? busOut(bus) : null,
      days: days.map((date) => ({ date, coming: answers.find((a) => a.riderId === r.id && a.date === date)?.coming ?? true })),
    })),
    driver: drives.map(({ b, org }) => ({ busId: b.id, org, name: b.name, morningTime: b.morningTime, eveningTime: b.eveningTime, stops: b.stops })),
  };
}

/** A member says whether they're coming today or tomorrow. */
export async function setComing(email: string, riderId: number, date: string, coming: boolean) {
  const days = [todayLocal(), addDays(todayLocal(), 1)];
  if (!days.includes(date)) throw new BookingError("You can answer for today and tomorrow.");
  const [r] = await requireDb()
    .select({ id: s.riders.id })
    .from(s.riders)
    .where(and(eq(s.riders.id, riderId), eq(s.riders.email, email.toLowerCase()), eq(s.riders.active, true)));
  if (!r) throw new BookingError("Not found", 404);
  await requireDb()
    .insert(s.busAttendance)
    .values({ riderId, date, coming })
    .onConflictDoUpdate({ target: [s.busAttendance.riderId, s.busAttendance.date], set: { coming, updatedAt: new Date() } });
}

export type BusListRow = { name: string; gender: s.Rider["gender"]; stop: string | null; phone: string | null; refNo: string | null; coming: boolean };

/** The driver's (or the admin's) list for a bus on a day: everyone assigned, coming first, by stop order. */
export async function busList(busId: number, date: string): Promise<BusListRow[]> {
  const db = requireDb();
  const [bus] = await db.select().from(s.buses).where(eq(s.buses.id, busId));
  if (!bus) return [];
  const rows = await db
    .select({ r: s.riders, coming: s.busAttendance.coming })
    .from(s.riders)
    .leftJoin(s.busAttendance, and(eq(s.busAttendance.riderId, s.riders.id), eq(s.busAttendance.date, date)))
    .where(and(eq(s.riders.busId, busId), eq(s.riders.active, true)))
    .orderBy(asc(s.riders.name));
  const order = (stop: string | null) => {
    const i = bus.stops.findIndex((x) => stop && x.name.toLowerCase() === stop.toLowerCase());
    return i < 0 ? 999 : i;
  };
  return rows
    .map(({ r, coming }) => ({ name: r.name, gender: r.gender, stop: r.stop, phone: r.phone, refNo: r.refNo, coming: coming ?? true }))
    .sort((a, b) => Number(b.coming) - Number(a.coming) || order(a.stop) - order(b.stop) || a.name.localeCompare(b.name));
}
