import type { Photo } from "./mock-data";
import type { LibraryPhoto } from "./library-model";
import { getOriginalDownloadEndpoint } from "./photo-urls";

// Hosted photos only; bundled demo photos have no separate original.
export function hasHostedOriginal(photo: Photo & Partial<LibraryPhoto>) {
  return !!photo.key || !!photo.pipeline || !!photo.storage || photo.src.startsWith("/api/");
}
// Resolves a URL that renders the full-resolution original in an <img>, after
// the bytes are fully downloaded so the viewer can swap preview -> original.
export async function loadOriginalForView(photoId: string, signal: AbortSignal): Promise<string> {
  const response = await fetch(getOriginalDownloadEndpoint(photoId), { method: "POST", signal });
  const ticket = await response.json() as { url?: string };
  if (!response.ok || !ticket.url) throw new Error("Không lấy được ảnh gốc.");
  await new Promise<void>((resolve, reject) => {
    const image = new Image();
    const abort = () => { image.src = ""; reject(new DOMException("Aborted", "AbortError")); };
    signal.addEventListener("abort", abort, { once: true });
    image.onload = () => { signal.removeEventListener("abort", abort); resolve(); };
    image.onerror = () => { signal.removeEventListener("abort", abort); reject(new Error("Không tải được ảnh gốc.")); };
    image.src = ticket.url!;
  });
  return ticket.url;
}
