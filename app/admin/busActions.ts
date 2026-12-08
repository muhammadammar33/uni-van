"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { requireOrg } from "@/lib/auth";
import { requireDb, schema as s } from "@/lib/db";
import { normalizePhone } from "@/lib/format";
import { cleanEmail } from "@/lib/riders";

const hhmm = (v: FormDataEntryValue | null) => {
  const t = String(v ?? "").trim();
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(t) ? t : null;
};

/** "Saddar Chowk 7:15" or "Saddar Chowk, 07:15" per line → stops with optional morning times. */
function parseStops(text: string): s.BusStop[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 40)
    .map((l) => {
      const m = /^(.*?)[,\s-]*\b(\d{1,2})[:.](\d{2})\s*(am|pm)?$/i.exec(l);
      if (!m || !m[1].trim()) return { name: l.slice(0, 80), time: null };
      let h = Number(m[2]);
      if (m[4]?.toLowerCase() === "pm" && h < 12) h += 12;
      if (m[4]?.toLowerCase() === "am" && h === 12) h = 0;
      const time = h < 24 && Number(m[3]) < 60 ? `${String(h).padStart(2, "0")}:${m[3]}` : null;
      return { name: m[1].trim().slice(0, 80), time };
    });
}

/** Adds or changes a bus: number, driver (and the email they sign in with), times and stops. */
export async function saveBus(id: number | null, fd: FormData) {
  const { org } = await requireOrg();
  const back = (q: string) => redirect(`/admin/buses?${q}`);
  const again = id ? `edit=${id}&` : "new=1&";
  const name = String(fd.get("name") ?? "").replace(/\s+/g, " ").trim().slice(0, 40);
  if (name.length < 1) back(`${again}error=${encodeURIComponent("Enter the bus or van number")}`);
  const emailRaw = String(fd.get("driverEmail") ?? "").trim();
  const driverEmail = emailRaw ? cleanEmail(emailRaw) : null;
  if (emailRaw && !driverEmail) back(`${again}error=${encodeURIComponent("The driver's email doesn't look right")}`);
  const phoneRaw = String(fd.get("driverPhone") ?? "").trim();
  const values = {
    name,
    driverName: String(fd.get("driverName") ?? "").trim().slice(0, 60) || null,
    driverPhone: phoneRaw ? normalizePhone(phoneRaw) : null,
    driverEmail,
    morningTime: hhmm(fd.get("morningTime")),
    eveningTime: hhmm(fd.get("eveningTime")),
    stops: parseStops(String(fd.get("stops") ?? "")),
    notes: String(fd.get("notes") ?? "").trim().slice(0, 500) || null,
  };
  const db = requireDb();
  const [dupe] = await db.select({ id: s.buses.id }).from(s.buses).where(and(eq(s.buses.orgId, org.id), eq(s.buses.name, name)));
  if (dupe && dupe.id !== id) back(`${again}error=${encodeURIComponent(`You already have "${name}"`)}`);
  if (id) await db.update(s.buses).set(values).where(and(eq(s.buses.id, id), eq(s.buses.orgId, org.id)));
  else await db.insert(s.buses).values({ ...values, orgId: org.id });
  revalidatePath("/admin/buses");
  back(`saved=${encodeURIComponent(name)}`);
}

/** Removes a bus; its members stay on the list, unassigned. */
export async function deleteBus(id: number) {
  const { org } = await requireOrg();
  await requireDb()
    .delete(s.buses)
    .where(and(eq(s.buses.id, id), eq(s.buses.orgId, org.id)));
  revalidatePath("/admin/buses");
  revalidatePath("/admin/riders");
}
