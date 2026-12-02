import { cache } from "react";
import { promises as fs, Dirent } from "fs";
import path from "path";
import { fileNameToAlt, slugToTitle } from "./format";
import { PHOTO_DESCRIPTIONS } from "./media-descriptions";

export type GalleryKind = "events" | "albums";

export interface ExifRecord {
  [key: string]: string | number;
}

export interface GalleryImage {
  src: string;
  alt: string;
  width: number;
  height: number;
  caption?: string;
  exif?: ExifRecord;
  focal?: { x: number; y: number };
}

export interface GallerySummary {
  slug: string;
  title: string;
  type: GalleryKind;
  href: string;
  coverImage: GalleryImage | null;
  imageCount: number;
  tags: string[];
  updatedAt: string | null;
  unlisted?: boolean;
  description?: string;
}

export interface GalleryCollection extends GallerySummary {
  images: GalleryImage[];
}

const PUBLIC_DIR = path.join(process.cwd(), "public");
const IMAGE_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp", ".svg"]);
const AUTOMOTIVE_ALBUMS = new Set(["Car-Meet-Prilep", "Localy-Hated"]);

async function readDirSafe(dirPath: string): Promise<Dirent[]> {
  try {
    return await fs.readdir(dirPath, { withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return [];
    }
    throw error;
  }
}

function parseSvgDimensions(content: string): { width: number; height: number } | null {
  const widthMatch = content.match(/width="([0-9.]+)"/i);
  const heightMatch = content.match(/height="([0-9.]+)"/i);
  if (widthMatch && heightMatch) {
    return { width: Number(widthMatch[1]), height: Number(heightMatch[1]) };
  }
  const viewBoxMatch = content.match(/viewBox="([0-9.\s-]+)"/i);
  if (viewBoxMatch) {
    const parts = viewBoxMatch[1].trim().split(/\s+/);
    if (parts.length === 4) {
      const width = Number(parts[2]);
      const height = Number(parts[3]);
      if (!Number.isNaN(width) && !Number.isNaN(height)) {
        return { width, height };
      }
    }
  }
  return null;
}

function parsePngDimensions(buffer: Buffer): { width: number; height: number } | null {
  if (buffer.length < 24) return null;
  const signature = buffer.subarray(0, 8).toString("hex");
  if (signature !== "89504e470d0a1a0a") return null;
  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  return { width, height };
}

function parseJpegDimensions(buffer: Buffer): { width: number; height: number } | null {
  if (buffer.length < 4) return null;
  if (buffer[0] !== 0xff || buffer[1] !== 0xd8) return null;
  let offset = 2;
  while (offset < buffer.length) {
    if (buffer[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = buffer[offset + 1];
    if (marker === 0xd9 || marker === 0xda) break;
    const length = buffer.readUInt16BE(offset + 2);
    if (length < 2 || offset + length > buffer.length) break;
    if (marker >= 0xc0 && marker <= 0xc3) {
      const height = buffer.readUInt16BE(offset + 5);
      const width = buffer.readUInt16BE(offset + 7);
      return { width, height };
    }
    offset += length + 2;
  }
  return null;
}

function parseWebpDimensions(buffer: Buffer): { width: number; height: number } | null {
  if (buffer.length < 30) return null;
  if (buffer.subarray(0, 4).toString("ascii") !== "RIFF") return null;
  if (buffer.subarray(8, 12).toString("ascii") !== "WEBP") return null;
  const chunkHeader = buffer.subarray(12, 16).toString("ascii");
  if (chunkHeader === "VP8 ") {
    const start = 26;
    if (buffer.length < start + 4) return null;
    const width = buffer.readUInt16LE(start);
    const height = buffer.readUInt16LE(start + 2);
    return { width, height };
  }
  if (chunkHeader === "VP8L") {
    const byte4 = buffer[21];
    const width = 1 + (((buffer[20] | ((byte4 & 0x3) << 8))) >>> 0);
    const height = 1 + (((buffer[21] >> 2) | (buffer[22] << 6) | ((buffer[23] & 0x0f) << 14)) >>> 0);
    return { width, height };
  }
  if (chunkHeader === "VP8X") {
    if (buffer.length < 30) return null;
    const width = 1 + buffer.readUIntLE(24, 3);
    const height = 1 + buffer.readUIntLE(27, 3);
    return { width, height };
  }
  return null;
}

async function getImageDimensions(filePath: string): Promise<{ width: number; height: number }> {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".svg") {
    const content = await fs.readFile(filePath, "utf8");
    const dims = parseSvgDimensions(content);
    if (dims) return dims;
  } else {
    const parseDimensions = ext === ".png" ? parsePngDimensions
      : ext === ".webp" ? parseWebpDimensions : parseJpegDimensions;
    const header = Buffer.alloc(128 * 1024);
    const file = await fs.open(filePath);
    let bytesRead: number;
    try {
      ({ bytesRead } = await file.read(header, 0, header.length, 0));
    } finally {
      await file.close();
    }
    const dimensions = parseDimensions(header.subarray(0, bytesRead));
    if (dimensions) return dimensions;

    // JPEG metadata can move the frame header beyond the first chunk.
    if (bytesRead === header.length) {
      const fallback = parseDimensions(await fs.readFile(filePath));
      if (fallback) return fallback;
    }
  }
  return { width: 1600, height: 1066 };
}

async function readExifCompanion(imagePath: string): Promise<ExifRecord | undefined> {
  const base = imagePath.replace(/\.[^/.]+$/, "");
  const jsonPath = `${base}.json`;
  try {
    const raw = await fs.readFile(jsonPath, "utf8");
    const data = JSON.parse(raw) as ExifRecord;
    return data;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return undefined;
    }
    console.warn(`Failed to read EXIF companion for ${imagePath}`, error);
    return undefined;
  }
}

async function readImage(type: GalleryKind, slug: string, fileName: string): Promise<GalleryImage> {
  const imagePath = path.join(PUBLIC_DIR, type, slug, fileName);
  const dims = await getImageDimensions(imagePath);
  const exif = await readExifCompanion(imagePath);
  const src = `/${type}/${encodeURIComponent(slug)}/${encodeURIComponent(fileName)}`;
  const alt = PHOTO_DESCRIPTIONS[src] ?? fileNameToAlt(fileName);
  return {
    src,
    alt,
    width: dims.width,
    height: dims.height,
    caption: alt,
    exif,
  };
}

async function getCollection(type: GalleryKind, slug: string, coverOnly = false): Promise<GalleryCollection | null> {
  if (!slug || slug === "." || slug === ".." || path.basename(slug) !== slug) return null;
  const dirPath = path.join(PUBLIC_DIR, type, slug);
  const entries = await readDirSafe(dirPath);
  if (!entries.length) return null;
  const files = entries
    .filter((entry) => entry.isFile() && IMAGE_EXTENSIONS.has(path.extname(entry.name).toLowerCase()))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));

  const selectedFiles = coverOnly ? files.slice(0, 1) : files;
  const images = await Promise.all(selectedFiles.map((file) => readImage(type, slug, file)));
  const coverImage = images[0] ?? null;
  const stats = await fs.stat(dirPath);
  const tags = new Set<string>([type]);
  slug.split(/[-_]+/g).forEach((part) => {
    if (part) tags.add(part.toLowerCase());
  });

  if (type === "albums" && AUTOMOTIVE_ALBUMS.has(slug)) tags.add("automotive");

  return {
    slug,
    title: slugToTitle(slug),
    type,
    href: `/${type}/${encodeURIComponent(slug)}`,
    coverImage,
    imageCount: files.length,
    images,
    tags: Array.from(tags),
    updatedAt: stats.mtime.toISOString(),
  };
}

async function listCollections(type: GalleryKind): Promise<GallerySummary[]> {
  const typeDir = path.join(PUBLIC_DIR, type);
  const entries = await readDirSafe(typeDir);
  const slugs = entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name);
  const collections = await Promise.all(slugs.map((slug) => getCollection(type, slug, true)));
  return collections.flatMap((collection) => {
    if (!collection) return [];
    const { images: _images, ...summary } = collection;
    return [summary];
  });
}

export const getGallerySummaries = cache(async (type: GalleryKind): Promise<GallerySummary[]> => {
  return listCollections(type);
});

export const getAllGallerySummaries = cache(async (): Promise<GallerySummary[]> => {
  const [events, albums] = await Promise.all([
    listCollections("events"),
    listCollections("albums"),
  ]);
  return [...events, ...albums].sort((a, b) => {
    const aTime = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
    const bTime = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
    return bTime - aTime;
  });
});

export const getGalleryBySlug = cache(async (
  type: GalleryKind,
  slug: string
): Promise<GalleryCollection | null> => {
  const exact = await getCollection(type, slug);
  if (exact || !slug.includes("%")) return exact;

  // Next can supply an encoded segment for routes generated from folder names.
  let decoded: string;
  try {
    decoded = decodeURIComponent(slug);
  } catch {
    return null;
  }
  return getCollection(type, decoded);
});

export const getGallerySlugs = cache(async (type: GalleryKind): Promise<string[]> => {
  const entries = await readDirSafe(path.join(PUBLIC_DIR, type));
  return entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name);
});