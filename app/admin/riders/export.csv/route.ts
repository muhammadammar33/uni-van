import { asc, eq } from "drizzle-orm";
import { requireOrg } from "@/lib/auth";
import { requireDb, schema as s } from "@/lib/db";
import { displayPhone } from "@/lib/format";
import { slugify } from "@/lib/orgTypes";
import { toCsv } from "@/lib/riders";

/** The organisation's rider list as CSV, in the same layout the import accepts. */
export async function GET() {
  const { org } = await requireOrg();
  const rows = await requireDb()
    .select({ r: s.riders, bus: s.buses.name })
    .from(s.riders)
    .leftJoin(s.buses, eq(s.buses.id, s.riders.busId))
    .where(eq(s.riders.orgId, org.id))
    .orderBy(asc(s.riders.name));
  const csv = toCsv([
    ["Name", "Email", "Bus", "Gender", "Roll No", "Stop", "Phone", "Class", "Active"],
    ...rows.map(({ r, bus }) => [r.name, r.email, bus, r.gender === "female" ? "Female" : "Male", r.refNo, r.stop, r.phone ? displayPhone(r.phone) : "", r.groupName, r.active ? "Yes" : "No"]),
  ]);
  return new Response("﻿" + csv + "\n", {
    headers: { "content-type": "text/csv; charset=utf-8", "cache-control": "private, no-store", "content-disposition": `attachment; filename="${slugify(org.name)}-riders.csv"` },
  });
}
