import "server-only";
import { and, asc, desc, eq, inArray, or } from "drizzle-orm";
import { requireDb, schema as s } from "@/lib/db";
import { RIDE_KINDS, type RideKind } from "@/lib/cities";
import { decodePoint, encodePoint } from "@/lib/places";
import { BookingError } from "@/lib/trips";

/** Saved rides, drivers and routes, for one-tap access from "My account". */
const MAX_FAVORITES = 60;
const first = (n: string) => n.trim().split(/\s+/)[0];

async function rideBySlug(slug: unknown) {
  if (typeof slug !== "string" || !/^[\w-]{3,20}$/.test(slug)) throw new BookingError("Ride not found", 404);
  const [r] = await requireDb()
    .select({ id: s.rides.id, driverPhone: s.rides.driverPhone, driverName: s.rides.driverName })
    .from(s.rides)
    .where(eq(s.rides.slug, slug));
  if (!r) throw new BookingError("Ride not found", 404);
  return r;
}

const routeKey = (kind: RideKind, from: string, to: string) => `${kind}|${from}|${to}`.slice(0, 400);

/** Saves (`on`) or removes a favourite: { kind: "ride" | "driver", slug } or { kind: "route", from, to, rideKind }. */
export async function setFavorite(userId: number, raw: Record<string, unknown>, on: boolean) {
  const db = requireDb();
  const none = { rideId: null, driverPhone: null, driverName: null, rideKind: null, fromCode: null, toCode: null, fromName: null, toName: null };
  let values: Omit<s.Favorite, "id" | "userId" | "createdAt">;
  if (raw.kind === "ride" || raw.kind === "driver") {
    const r = await rideBySlug(raw.slug);
    values =
      raw.kind === "ride"
        ? { ...none, kind: "ride", key: String(r.id), rideId: r.id }
        : { ...none, kind: "driver", key: r.driverPhone, driverPhone: r.driverPhone, driverName: first(r.driverName) };
  } else if (raw.kind === "route") {
    const from = decodePoint(String(raw.from ?? ""));
    const to = decodePoint(String(raw.to ?? ""));
    if (!from || !to) throw new BookingError("Choose both a pickup and a drop-off first.");
    const kind: RideKind = (RIDE_KINDS as readonly string[]).includes(String(raw.rideKind)) ? (raw.rideKind as RideKind) : "city";
    const [fc, tc] = [encodePoint(from), encodePoint(to)];
    values = { ...none, kind: "route", key: routeKey(kind, fc, tc), rideKind: kind, fromCode: fc, toCode: tc, fromName: from.name, toName: to.name };
  } else throw new BookingError("Unknown favourite");
  if (!on) {
    await db.delete(s.favorites).where(and(eq(s.favorites.userId, userId), eq(s.favorites.kind, values.kind), eq(s.favorites.key, values.key)));
    return { on: false };
  }
  const mine = await db.select({ id: s.favorites.id }).from(s.favorites).where(eq(s.favorites.userId, userId));
  if (mine.length >= MAX_FAVORITES) throw new BookingError(`You can keep ${MAX_FAVORITES} favourites. Remove some first.`);
  await db.insert(s.favorites).values({ ...values, userId }).onConflictDoNothing();
  return { on: true };
}

/** Is this ride (and its driver) a favourite of the person? */
export async function favoriteState(userId: number | undefined, slug: string) {
  if (!userId) return { ride: false, driver: false };
  const [r] = await requireDb().select({ id: s.rides.id, phone: s.rides.driverPhone }).from(s.rides).where(eq(s.rides.slug, slug));
  if (!r) return { ride: false, driver: false };
  const rows = await requireDb()
    .select({ kind: s.favorites.kind, key: s.favorites.key })
    .from(s.favorites)
    .where(and(eq(s.favorites.userId, userId), inArray(s.favorites.key, [String(r.id), r.phone])));
  return { ride: rows.some((x) => x.kind === "ride"), driver: rows.some((x) => x.kind === "driver") };
}

export async function routeIsFavorite(userId: number | undefined, from: string, to: string, kind: RideKind) {
  if (!userId) return false;
  const [row] = await requireDb()
    .select({ id: s.favorites.id })
    .from(s.favorites)
    .where(and(eq(s.favorites.userId, userId), eq(s.favorites.kind, "route"), eq(s.favorites.key, routeKey(kind, from, to))));
  return !!row;
}

type RideLine = { slug: string; from: string; to: string; departTime: string; status: s.Ride["status"] };

/** Everything saved, ready to show: rides (with route and time), drivers (with their live rides), routes. */
export async function myFavorites(userId: number) {
  const db = requireDb();
  const favs = await db.select().from(s.favorites).where(eq(s.favorites.userId, userId)).orderBy(desc(s.favorites.createdAt));
  const rideIds = favs.filter((f) => f.rideId).map((f) => f.rideId!);
  const phones = favs.filter((f) => f.driverPhone).map((f) => f.driverPhone!);
  const rides =
    rideIds.length || phones.length
      ? await db
          .select()
          .from(s.rides)
          .where(or(rideIds.length ? inArray(s.rides.id, rideIds) : undefined, phones.length ? inArray(s.rides.driverPhone, phones) : undefined))
      : [];
  const wanted = rides.filter((r) => rideIds.includes(r.id) || (phones.includes(r.driverPhone) && r.status === "active"));
  const pts = wanted.length
    ? await db.select().from(s.ridePoints).where(inArray(s.ridePoints.rideId, wanted.map((r) => r.id))).orderBy(asc(s.ridePoints.idx))
    : [];
  const line = (r: s.Ride): RideLine => {
    const p = pts.filter((x) => x.rideId === r.id);
    return { slug: r.slug, from: p[0]?.name ?? "", to: p[p.length - 1]?.name ?? "", departTime: r.departTime, status: r.status };
  };
  return {
    rides: favs
      .filter((f) => f.kind === "ride")
      .flatMap((f) => {
        const r = wanted.find((x) => x.id === f.rideId);
        return r ? [line(r)] : [];
      }),
    drivers: favs
      .filter((f) => f.kind === "driver")
      .map((f) => ({ name: f.driverName ?? "Driver", rides: wanted.filter((r) => r.driverPhone === f.driverPhone && r.status === "active").map(line) })),
    routes: favs.filter((f) => f.kind === "route").map((f) => ({ from: f.fromCode!, to: f.toCode!, fromName: f.fromName!, toName: f.toName!, kind: f.rideKind ?? "city" })),
  };
}
