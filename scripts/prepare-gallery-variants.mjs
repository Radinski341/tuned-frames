import { promises as fs } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const publicDirectory = path.resolve("public");
const variantWidths = [360, 480, 768, 1024, 1600, 2560];
const minimumOriginalSize = 96 * 1024;
const manifest = {};

async function findJpegs(folder) {
  const entries = await fs.readdir(folder, { withFileTypes: true });
  const groups = await Promise.all(entries.map((entry) => {
    const filename = path.join(folder, entry.name);
    if (entry.isDirectory()) return findJpegs(filename);
    return entry.isFile() && /\.jpe?g$/i.test(entry.name) ? [filename] : [];
  }));
  return groups.flat();
}

const originals = [
  path.join(publicDirectory, "hero.jpg"),
  path.join(publicDirectory, "about-me-selica.jpg"),
  ...await findJpegs(path.join(publicDirectory, "albums")),
  ...await findJpegs(path.join(publicDirectory, "events")).catch((err) => {
    if (err.code === "ENOENT") return [];
    throw err;
  }),
];

for (const original of originals.sort()) {
  const { size } = await fs.stat(original);
  if (size < minimumOriginalSize) continue;

  const relative = path.relative(publicDirectory, original);
  const source = "/" + relative.split(path.sep).map(encodeURIComponent).join("/");
  const directory = path.join(publicDirectory, "mofko-media", relative);
  const metadata = await sharp(original).metadata();
  const rotated = metadata.orientation >= 5;
  const originalWidth = rotated ? metadata.height : metadata.width;
  const widths = variantWidths.filter((width) => width <= originalWidth);
  if (!widths.length) continue;

  await fs.mkdir(directory, { recursive: true });
  for (const width of widths) {
    await sharp(original)
      .rotate()
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: width >= 1600 ? 83 : 78 })
      .toFile(path.join(directory, `${width}.webp`));
  }
  manifest[source] = widths;
}

await fs.writeFile("lib/photography/gallery-variants.json", JSON.stringify(manifest, null, 2) + "\n");
