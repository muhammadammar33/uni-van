import { handle, readJson } from "@/lib/api";
import { currentUser } from "@/lib/account";
import { setFavorite } from "@/lib/favorites";
import { take } from "@/lib/rateLimit";
import { BookingError } from "@/lib/trips";

/** Save or remove a favourite: { kind, slug } or { kind: "route", from, to, rideKind }, plus { on }. */
export async function POST(req: Request) {
  return handle(async () => {
    const user = await currentUser();
    if (!user) throw new BookingError("Sign in to save favourites.", 401, { code: "signin_required" });
    await take(`favorites:${user.id}`, 120, 3600, "Too many changes at once. Please try again later.");
    const b = await readJson(req);
    return setFavorite(user.id, b, b.on !== false);
  });
}
