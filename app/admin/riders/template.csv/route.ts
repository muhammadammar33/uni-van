import { toCsv } from "@/lib/riders";

/** Example file for the rider import, with Pakistani sample rows to overwrite. */
export function GET() {
  const csv = toCsv([
    ["Name", "Email", "Bus", "Gender", "Roll No", "Stop", "Phone", "Class"],
    ["Ayesha Khan", "ayesha.khan@gmail.com", "Bus 4", "Female", "FA21-BCS-001", "Saddar Chowk", "0300 1234567", "BSCS 7A"],
    ["Muhammad Ahmed", "m.ahmed@gmail.com", "Bus 2", "Male", "FA21-BCS-002", "Faizabad", "0301 7654321", "BSCS 7A"],
  ]);
  return new Response("﻿" + csv + "\n", {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="rider-list-template.csv"' },
  });
}
