import { getGalleryBySlug, type GalleryImage } from "./gallery";

export const NIGHT_PORTRAIT: GalleryImage = {
  src: "/hero.jpg",
  width: 4000,
  height: 5000,
  alt: "Person seated beside an open orange car door under streetlights",
};

const PRILEP = "Car-Meet-Prilep";
const LOCALY_HATED = "Localy-Hated";

const FEATURED_ORDER = [
  { album: LOCALY_HATED, file: "carmeet_5-1024x768.jpg" },
  NIGHT_PORTRAIT,
  { album: PRILEP, file: "cupra_1.jpg" },
  { album: PRILEP, file: "integra.jpg" },
  { album: PRILEP, file: "cupra_3.jpg" },
  { album: LOCALY_HATED, file: "carmeet_11-1-1024x768.jpg" },
  { album: PRILEP, file: "integra_2.jpg" },
  { album: PRILEP, file: "integra_3.jpg" },
  { album: PRILEP, file: "cupra_2.jpg" },
  { album: PRILEP, file: "cupra_4.jpg" },
] as const;

export async function getSelectedWork() {
  const albums = await Promise.all([getGalleryBySlug("albums", PRILEP), getGalleryBySlug("albums", LOCALY_HATED)]);
  const imagesBySource = new Map(albums.flatMap((album) => album?.images ?? []).map((image) => [image.src, image]));
  return FEATURED_ORDER.flatMap((item): GalleryImage[] => {
    if ("src" in item) return [item];
    const image = imagesBySource.get(`/albums/${item.album}/${item.file}`);
    return image ? [image] : [];
  });
}
