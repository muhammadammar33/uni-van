import { handle, readJson } from "@/lib/api";
import { currentUser } from "@/lib/account";
import { setComing } from "@/lib/transport";
import { BookingError } from "@/lib/trips";

/** A member says whether they're coming: { riderId, date, coming }. */
export async function POST(req: Request) {
  return handle(async () => {
    const user = await currentUser();
    if (!user) throw new BookingError("Sign in first.", 401);
    const b = await readJson(req);
    await setComing(user.email, Number(b.riderId), String(b.date ?? ""), b.coming === true);
    return { ok: true };
  });
}
