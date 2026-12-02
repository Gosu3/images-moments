export type SaveResult = "shared" | "downloaded" | "ready";
import type { Photo } from "./mock-data";
import type { LibraryPhoto } from "./library-model";
import { getOriginalDownloadEndpoint } from "./photo-urls";
import { fetchOriginal } from "./fetch-original";

let readyFile: File | null = null;
const listeners = new Set<() => void>();
export function subscribeReadyDownload(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
export function getReadyDownload() { return readyFile; }
export function clearReadyDownload() { readyFile = null; listeners.forEach(listener => listener()); }
function downloadBlob(blob: Blob, filename: string) {
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl; link.download = filename;
  (document.querySelector('[role="dialog"]') || document.body).appendChild(link);
  link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
}
export async function shareReadyDownload(): Promise<SaveResult> {
  const file = readyFile;
  if (!file) throw new Error("Ảnh chưa sẵn sàng. Hãy tải lại ảnh gốc.");
  await navigator.share({ files: [file], title: "Lưu ảnh cưới" });
  if (readyFile === file) clearReadyDownload();
  return "shared";
}

const prepared = new Map<string, { file?: File; promise: Promise<File> }>();
// Bundled demo photos only. Hosted photos (even guest ones whose src is a signed
// R2 preview URL) must always download through the original endpoint.
function staticSource(photo: Photo & Partial<LibraryPhoto>) { return !photo.key && !photo.pipeline && !photo.storage && !photo.src.startsWith("/api/"); }
function mobileDevice() { return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1); }
async function fetchImageFile(url: string, filename: string, photoId?: string) {
  const response = photoId ? await fetchOriginal(url, photoId) : await fetch(url);
  if (!response.ok) throw new Error("Không thể tải ảnh gốc.");
  const blob = await response.blob();
  if (!blob.size || !blob.type.startsWith("image/")) throw new Error("Phản hồi không chứa ảnh hợp lệ. Hãy tải lại ảnh gốc.");
  return new File([blob], filename.replace(/[\\/\u0000-\u001f\u007f]/g, "-"), { type: blob.type });
}
// Prefer a short-lived signed R2 URL: the browser downloads straight from R2
// (fast, near the guest) instead of streaming the original through a Vercel
// function. Falls back to the same-origin stream if the ticket is unavailable.
async function originalSource(photo: Photo & Partial<LibraryPhoto>): Promise<{ url: string; filename?: string; direct?: boolean }> {
  if (staticSource(photo)) return { url: photo.src };
  const endpoint = getOriginalDownloadEndpoint(photo.id);
  try {
    const response = await fetch(endpoint, { method: "POST" });
    const result = await response.json() as { url?: string; filename?: string };
    if (response.ok && result.url) return { url: result.url, filename: result.filename, direct: true };
  } catch { /* Use the same-origin stream below. */ }
  return { url: endpoint };
}
export function preparePreviewDownload(photo: Photo & Partial<LibraryPhoto>) {
  if (!mobileDevice() || photo.pipeline === "r2-v2") return Promise.resolve(null);
  const existing = prepared.get(photo.id);
  if (existing) return existing.promise;
  // Only keep the current and previous original, not an entire album.
  while (prepared.size >= 2) prepared.delete(prepared.keys().next().value!);
  const filename = photo.filename || `wedding-moment-${photo.id}.jpg`;
  const entry: { file?: File; promise: Promise<File> } = { promise: originalSource(photo).then(source => fetchImageFile(source.url, source.filename || filename, source.direct ? photo.id : undefined)) };
  prepared.set(photo.id, entry);
  entry.promise.then(file => { entry.file = file; }, () => { if (prepared.get(photo.id) === entry) prepared.delete(photo.id); });
  return entry.promise;
}
async function shareFile(file: File): Promise<SaveResult> {
  if (mobileDevice() && navigator.canShare?.({ files: [file] }) && typeof navigator.share === "function") {
    try { await navigator.share({ files: [file], title: "Lưu ảnh cưới" }); return "shared"; }
    catch (error) {
      if (!["NotAllowedError", "InvalidStateError"].includes((error as Error).name)) throw error;
      readyFile = file; listeners.forEach(listener => listener()); return "ready";
    }
  }
  downloadBlob(file, file.name); return "downloaded";
}

export async function downloadOriginal(photo: Photo & Partial<LibraryPhoto>): Promise<SaveResult> {
  const cached = prepared.get(photo.id);
  if (mobileDevice() && cached) {
    // A prepared file reaches Web Share synchronously within the click.
    if (cached.file) return shareFile(cached.file);
    return shareFile(await cached.promise);
  }
  const filename = photo.filename || `wedding-moment-${photo.id}.jpg`;
  if (staticSource(photo)) return savePhotoToDevice(photo.src, filename);
  const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const response = await fetch(getOriginalDownloadEndpoint(photo.id), { method: "POST" });
  const result = await response.json() as { url?: string; filename?: string; error?: string };
  if (!response.ok || !result.url) throw new Error(result.error || "Không thể tải ảnh gốc.");
  if (!mobile) {
    const link = document.createElement("a"); link.href = result.url; link.download = result.filename || filename;
    link.rel = "noopener"; document.body.appendChild(link); link.click(); link.remove();
    return "downloaded";
  }
  return savePhotoToDevice(result.url, result.filename || filename, photo.id);
}

export async function savePhotoToDevice(url:string,filename:string,photoId?:string):Promise<SaveResult>{
  return shareFile(await fetchImageFile(url, filename, photoId));
}
