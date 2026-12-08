/**
 * On Android, carpool (search, booking, offering rides, "My rides") is in the Hamsafar app. Android browsers are
 * sent to /get-app for those pages; iPhone and computer browsers keep using the website, and the app itself loads
 * the same pages. Switched on by APP_JOIN_URL (the Play Store beta join link): until it's set, nothing changes.
 */
export const APP_PACKAGE = "website.hamsafar.app";

/** Carpool pages that live in the app on Android (organisation pages and admin are not affected). */
export const APP_ONLY_PATHS = [/^\/search(\/|$)/, /^\/offer(\/|$)/, /^\/me(\/|$)/, /^\/r\//, /^\/welcome(\/|$)/];

export const appJoinUrl = () => {
  const u = process.env.APP_JOIN_URL?.trim();
  return u && /^https:\/\/(play\.google\.com|groups\.google\.com)\//.test(u) ? u : null;
};

/** An Android phone's own browser (not the Hamsafar app, which adds "HamsafarApp/" to its user agent). */
export const isAndroidBrowser = (ua: string | null) => !!ua && /\bAndroid\b/i.test(ua) && !/\bHamsafarApp\/\d/.test(ua);

/** Opens `path` in the installed app, or the join page when the app isn't installed (Chrome intent link). */
export function openInAppLink(path: string, fallback: string) {
  return `intent://hamsafar.website${path}#Intent;scheme=https;package=${APP_PACKAGE};S.browser_fallback_url=${encodeURIComponent(fallback)};end`;
}
