// Server-side idle timeout (NFR-SE-08). The proxy refreshes this cookie on every request from a
// signed-in user and ends the session when the previous request is more than 20 minutes old.
export const IDLE_MINUTES = 20;
export const LAST_SEEN_COOKIE = "wil_last_seen";

export const lastSeenCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
};

/** A missing or unreadable timestamp counts as expired, so old sessions cannot skip the check. */
export function isIdleExpired(lastSeen: string | undefined, now: number): boolean {
  const last = Number(lastSeen);
  return !Number.isFinite(last) || last <= 0 || now - last > IDLE_MINUTES * 60_000;
}
