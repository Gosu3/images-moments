import type { Library } from "./library-model";

export function publicLibrary(source: Library): Library {
  const hiddenSlugs = new Set(source.albums.filter(a => a.hidden).map(a => a.slug));
  const library: Library = { ...source, albums: source.albums.filter(a => !a.hidden), photos: source.photos.filter(p => !hiddenSlugs.has(p.album)) };
  return {
    revision: library.revision,
    settings: { title: library.settings.title, adminName: "" },
    albums: library.albums.map(({ slug, name, time }) => ({ slug, name, time })),
    photos: library.photos.filter(p => !p.demo && (!p.status || p.status === "ready")).map(p => ({
      id: p.id, album: p.album, filename: p.filename, alt: p.alt,
      width: p.width, height: p.height, takenAt: p.takenAt, status: "ready",
      // Marks a real hosted photo: its src may be a signed variant URL, never the original.
      storage: p.storage ?? "binding",
      src: `/api/library/photo/${encodeURIComponent(p.id)}?variant=preview`,
      preview: `/api/library/photo/${encodeURIComponent(p.id)}?variant=thumbnail`,
    })),
  };
}
