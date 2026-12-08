import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { BellRing, Download, ExternalLink, MapPinned, MessageCircle, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/Logo";
import { appJoinUrl, isAndroidBrowser, openInAppLink } from "@/lib/appGate";
import { safeNext } from "@/lib/userSession";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Get the Hamsafar app", description: "Find and offer carpool rides in the Hamsafar app for Android." };

const FEATURES = [
  [ShieldCheck, "ID-checked drivers and riders"],
  [MapPinned, "Live location on the trip"],
  [BellRing, "Alerts for new rides on your route"],
  [MessageCircle, "Chat with your driver"],
] as const;

/** Android browsers land here for carpool pages: open them in the app, or get the app (Play Store beta). */
export default async function GetAppPage({ searchParams }: PageProps<"/get-app">) {
  const next = safeNext((await searchParams).next);
  const join = appJoinUrl();
  const android = isAndroidBrowser((await headers()).get("user-agent"));
  const canOpen = android && next !== "/";
  return (
    <div className="min-h-dvh pb-16">
      <header className="bg-hero px-4 pb-16 pt-4 text-white">
        <div className="mx-auto max-w-xl">
          <Link href="/" aria-label="Home">
            <Logo light />
          </Link>
          <h1 className="mt-6 text-3xl font-extrabold tracking-tight">Hamsafar is in the app</h1>
          <p className="mt-1 text-teal-50/90">On Android, find rides, book seats and offer rides in the Hamsafar app.</p>
        </div>
      </header>
      <main className="mx-auto -mt-10 max-w-xl space-y-4 px-4">
        <section className="card space-y-3">
          {canOpen && (
            <a href={openInAppLink(next, join ?? "https://hamsafar.website/get-app")} className="btn-primary w-full py-3.5 text-base">
              <ExternalLink className="size-5" /> Open in the Hamsafar app
            </a>
          )}
          {join ? (
            <a href={join} className={`${canOpen ? "btn-ghost" : "btn-primary"} w-full py-3.5 text-base`}>
              <Download className="size-5" /> Get the app (beta, Google Play)
            </a>
          ) : (
            <p className="text-sm text-slate-600">The Android app is coming soon.</p>
          )}
          <p className="text-xs text-slate-500">The beta is free. Tap the link, join the beta with your Google account, then install Hamsafar from Google Play.</p>
        </section>
        <section className="card grid gap-3 sm:grid-cols-2">
          {FEATURES.map(([Icon, text]) => (
            <div key={text} className="flex items-center gap-2.5 text-sm font-semibold">
              <Icon className="size-5 shrink-0 text-brand" /> {text}
            </div>
          ))}
        </section>
        {!android && (
          <p className="text-center text-sm text-slate-500">
            On an iPhone or a computer?{" "}
            <Link href={next} className="font-semibold text-brand underline">
              Continue on the website
            </Link>
          </p>
        )}
      </main>
    </div>
  );
}
