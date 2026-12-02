import "server-only";
import sharp from "sharp";
import { masterKey, originalKey, previewKey, putImmutable } from "./aws";
import { invalid, mediaConfig } from "./config";
import type { Asset, Mime } from "./schema";

sharp.concurrency(1);
sharp.cache(false);

const formatToMime: Record<string, Mime> = { jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };
const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function allowedFormat(bytes: Buffer) {
  if (bytes.length < 16) return null;
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "jpeg";
  if (bytes.subarray(0, 8).equals(pngSignature)) return "png";
  if (bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return "webp";
  return null;
}

function isAnimated(bytes: Buffer, format: string) {
  if (format === "webp") return bytes.toString("ascii", 12, 16) === "VP8X" && Boolean(bytes[20] & 2);
  if (format !== "png") return false;
  for (let offset = 8; offset + 12 <= bytes.length;) {
    const chunk = bytes.toString("ascii", offset + 4, offset + 8);
    if (chunk === "acTL") return true;
    if (chunk === "IDAT" || chunk === "IEND") break;
    offset += 12 + bytes.readUInt32BE(offset);
  }
  return false;
}

export async function processImage(bytes: Buffer, mime: Mime, filename: string, revisionId: string, signal: AbortSignal) {
  const { maxPixels, maxBytes, maxEdge, quality } = mediaConfig();
  const format = allowedFormat(bytes);
  if (bytes.byteLength > maxBytes || !format || formatToMime[format] !== mime || isAnimated(bytes, format)) {
    throw invalid("Use a still JPEG, PNG or WebP within the upload size limit.");
  }

  try {
    signal.throwIfAborted();
    const image = sharp(bytes, { limitInputPixels: maxPixels, failOn: "warning", sequentialRead: true });
    const details = await image.metadata();
    if (details.format !== format || !details.width || !details.height ||
        details.width * details.height > maxPixels || (details.pages ?? 1) > 1) {
      throw invalid("The photograph exceeds the pixel limit or has an unsupported format.");
    }
    const remaining = await image.rotate().resize(maxEdge, maxEdge, { fit: "inside", withoutEnlargement: true })
      .toColourspace("srgb").webp({ quality, effort: 3 }).timeout({ seconds: 25 }).toBuffer({ resolveWithObject: true });
    signal.throwIfAborted();
    const preview = await sharp(remaining.data).resize(480, 480, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 78 }).timeout({ seconds: 5 }).toBuffer();
    signal.throwIfAborted();
    const rotated = (details.orientation ?? 1) >= 5;
    const asset: Asset = {
      revisionId, filename, mime, originalBytes: bytes.length, masterBytes: remaining.data.length, previewBytes: preview.length,
      inputWidth: rotated ? details.height : details.width, inputHeight: rotated ? details.width : details.height,
      width: remaining.info.width, height: remaining.info.height,
    };
    return { asset, master: remaining.data, preview };
  } catch (error) {
    signal.throwIfAborted();
    if (error instanceof Error && /timeout/i.test(error.message)) throw error;
    throw invalid("The photograph is corrupt, unsupported or exceeds the decoded size limit.");
  }
}

export async function savePrivatePhoto(photoId: string, bytes: Buffer, image: Awaited<ReturnType<typeof processImage>>, signal: AbortSignal) {
  const { asset, master, preview } = image;
  await putImmutable(originalKey(photoId, asset), bytes, asset.mime, signal);
  await putImmutable(masterKey(photoId, asset.revisionId), master, "image/webp", signal);
  await putImmutable(previewKey(photoId, asset.revisionId), preview, "image/webp", signal);
}
