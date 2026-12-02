// Natural alphabetical order by filename: "IMG_2.jpg" before "IMG_10.jpg",
// case- and accent-insensitive, independent of upload order.
const collator = new Intl.Collator("vi", { numeric: true, sensitivity: "base" });

export function sortPhotosByName<T extends { id: string; filename?: string }>(photos: T[]): T[] {
  return [...photos].sort((a, b) => collator.compare(a.filename ?? "", b.filename ?? "") || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
