"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * Calls an app API route and returns its `data`. Throws an Error carrying the server's message
 * (the API returns messages that say what went wrong and how to fix it).
 * A 401 means the session ended (idle timeout or sign-out elsewhere): reload to the sign-in page.
 */
export async function api(path, { method = "GET", body } = {}) {
  const res = await fetch(path, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 401) {
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full reload drops in-memory state after the session ended
    window.location.assign("/?reason=timeout");
    throw new Error("Your session ended. Sign in again.");
  }
  const json = await res.json().catch(() => null);
  if (!res.ok || json?.success === false) {
    throw new Error(json?.message || `Request failed (${res.status}). Try again.`);
  }
  return json?.data;
}

/** Loads `path` on mount and whenever it changes. `path` null skips loading. */
export function useApi(path) {
  const [version, setVersion] = useState(0);
  const key = path ? `${path}#${version}` : null;
  // `key` records which request the stored result belongs to; loading is derived from it.
  const [state, setState] = useState({ key: null, data: undefined, error: null });

  useEffect(() => {
    if (!path) return;
    let cancelled = false;
    api(path)
      .then((data) => !cancelled && setState({ key, data, error: null }))
      .catch((error) => !cancelled && setState((s) => ({ key, data: s.data, error: error.message })));
    return () => {
      cancelled = true;
    };
  }, [path, key]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  const current = state.key === key;
  return { data: state.data, error: current ? state.error : null, loading: Boolean(key) && !current, reload };
}

/** Builds a query string, dropping empty values. */
export function query(params) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}

/** Downloads a CSV from an API route (the browser keeps the session cookie). */
export async function downloadCsv(path, filename) {
  const res = await fetch(path);
  if (!res.ok) {
    const json = await res.json().catch(() => null);
    throw new Error(json?.message || `Export failed (${res.status}).`);
  }
  const url = URL.createObjectURL(await res.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export const ROLE_LABELS = { admin: "Administrator", staff: "Records Staff", viewer: "Viewer" };

export function formatDateTime(value) {
  return value ? new Date(value).toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" }) : "—";
}

export function formatDate(value) {
  return value ? new Date(value).toLocaleDateString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium" }) : "—";
}
