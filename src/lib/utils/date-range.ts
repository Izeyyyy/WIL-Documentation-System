const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Date-only bounds are whole days in office time (Asia/Manila, UTC+8, no DST):
 * `from` starts at 00:00 and `to` ends at 23:59:59.999. Datetimes pass through.
 */
export function toTimestampRange(from?: string, to?: string) {
  return {
    from: from && DATE_ONLY.test(from) ? `${from}T00:00:00.000+08:00` : from,
    to: to && DATE_ONLY.test(to) ? `${to}T23:59:59.999+08:00` : to,
  };
}
