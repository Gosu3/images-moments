"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Library } from "./library-model";
import { guestPollDelay } from "./poll-delay";
import { sortPhotosByName } from "./photo-order";
const emptyLibrary = (): Library => ({ albums: [], photos: [], settings: { adminName: "", title: "" }, revision: 0 });
// Guests see the last gallery they loaded instantly on return, then it refreshes.
// Signed image URLs inside stay valid >= 18h, so only reuse a copy < 12h old.
const GALLERY_CACHE = "wm-gallery-cache-v1", GALLERY_CACHE_MAX_AGE = 12 * 3600 * 1000;
function readGalleryCache(): Library | null {
  try {
    const cached = JSON.parse(localStorage.getItem(GALLERY_CACHE) || "null") as { savedAt: number; library: Library } | null;
    return cached && Date.now() - cached.savedAt < GALLERY_CACHE_MAX_AGE && Array.isArray(cached.library?.photos) ? cached.library : null;
  } catch { return null; }
}
function writeGalleryCache(library: Library) {
  try { localStorage.setItem(GALLERY_CACHE, JSON.stringify({ savedAt: Date.now(), library })); } catch { /* storage full or disabled */ }
}
export function useLibrary(admin = false) {
  // Start empty (not the demo album list) so nothing flashes before real data arrives.
  const [data, setData] = useState<Library>(emptyLibrary);
  const [error, setError] = useState("");
  const [authRequired, setAuthRequired] = useState(false);
  const [ready, setReady] = useState(false);
  const inFlight = useRef(false);
  const etag = useRef("");
  const lastRevision = useRef(-1);
  const changedAt = useRef(0);
  const reload = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const response = await fetch(admin ? "/api/library" : "/api/gallery", {
        cache: "no-store", signal: AbortSignal.timeout(15000),
        headers: !admin && etag.current ? { "If-None-Match": etag.current } : {},
      });
      if (response.status === 304) { setError(""); setReady(true); return; }
      const result = await response.json() as Library & { error?: string };
      if (!response.ok) {
        setAuthRequired(response.status === 401);
        if (response.status === 401) setReady(false);
        throw new Error(result.error || "Không thể tải thư viện.");
      }
      etag.current = response.headers.get("etag") || "";
      if (result.revision !== lastRevision.current) { lastRevision.current = result.revision; changedAt.current = Date.now(); }
      if (!admin) writeGalleryCache(result);
      setData(previous => result.revision < previous.revision ? previous : { ...result, photos: sortPhotosByName(result.photos.filter(p => p.status !== "deleted")) }); setError(""); setAuthRequired(false); setReady(true);
    } catch (e) { setError((e as Error).message); }
    finally { inFlight.current = false; }
  }, [admin]);
  // reload synchronizes an external HTTP resource; its state updates occur
  // after await, not synchronously during the effect.
  useEffect(() => {
    const cached = admin ? null : readGalleryCache();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (cached) { setData({ ...cached, photos: sortPhotosByName(cached.photos.filter(p => p.status !== "deleted")) }); setReady(true); }
    void reload();
    const refresh = () => { if (document.visibilityState === "visible") void reload(); };
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => { timer = setTimeout(() => { refresh(); schedule(); }, admin ? 5000 : guestPollDelay(Date.now() - changedAt.current)); };
    changedAt.current = Date.now();
    schedule();
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => { clearTimeout(timer); window.removeEventListener("focus", refresh); window.removeEventListener("online", refresh); document.removeEventListener("visibilitychange", refresh); };
  }, [reload, admin]);
  async function mutate(operation: Record<string, unknown>) {
    const response = await fetch("/api/library", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...operation, revision: data.revision }) });
    const result = await response.json() as Library & { error?: string };
    if (!response.ok) throw new Error(result.error);
    setData(previous => result.revision < previous.revision ? previous : { ...result, photos: sortPhotosByName(result.photos.filter(p => p.status !== "deleted")) });
  }
  return { data, error, authRequired, ready, reload, mutate };
}
