import { z } from "zod";
import { mediaCdnOrigin } from "./cdn.mjs";

export class MediaError extends Error {
  constructor(public readonly status: number, public readonly code: string, message: string) {
    super(message);
  }
}

export const invalid = (message: string) => new MediaError(422, "invalid", message);
export const conflict = (message: string) => new MediaError(409, "conflict", message);
export const missing = (message: string) => new MediaError(404, "missing", message);
export const unavailable = (message: string) => new MediaError(503, "unavailable", message);
export const mediaEnabled = () => process.env.MEDIA_ENABLED === "true";

const MAX_UPLOAD_MB = 40;
const limits = z.object({
  maxUploadMB: z.coerce.number().int().min(1).max(MAX_UPLOAD_MB),
  maxPixels: z.coerce.number().int().min(1).max(50_000_000),
  maxEdge: z.coerce.number().int().min(1).max(3200),
  quality: z.coerce.number().int().min(1).max(100),
  cacheSeconds: z.coerce.number().int().min(1).max(3600),
});

export function mediaConfig() {
  const region = process.env.MEDIA_AWS_REGION || "eu-central-1";
  const bucket = process.env.MEDIA_S3_BUCKET;
  const cdn = mediaCdnOrigin(process.env.MEDIA_CDN_BASE_URL);
  const distribution = process.env.MEDIA_CLOUDFRONT_DISTRIBUTION_ID;
  const role = process.env.MEDIA_AWS_ROLE_ARN || undefined;
  const settings = limits.safeParse({
    maxUploadMB: process.env.MEDIA_MAX_UPLOAD_MB || MAX_UPLOAD_MB,
    maxPixels: process.env.MEDIA_MAX_INPUT_PIXELS || 50_000_000,
    maxEdge: process.env.MEDIA_MAX_IMAGE_WIDTH || 3200,
    quality: process.env.MEDIA_WEBP_QUALITY || 85,
    cacheSeconds: process.env.MEDIA_CACHE_SECONDS || 60,
  });
  if (!bucket || !/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket) || !cdn ||
      !distribution || !/^[A-Z0-9]{6,32}$/.test(distribution) || !/^[a-z]{2}(?:-[a-z]+)+-\d+$/.test(region) ||
      (role && !/^arn:aws:iam::\d{12}:role\/[\w+=,.@/-]+$/.test(role)) || !settings.success) {
    throw unavailable("Media storage settings are missing or invalid.");
  }
  return { ...settings.data, region, bucket, cdn, distribution, role, maxBytes: settings.data.maxUploadMB * 1024 ** 2 };
}

export function authConfig() {
  const origin = process.env.APP_URL;
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const hash = process.env.ADMIN_PASSWORD_HASH;
  const secret = process.env.ADMIN_SESSION_SECRET;
  const url = z.string().url().safeParse(origin);
  const secure = process.env.NODE_ENV === "production";
  if (!url.success || !email || !z.string().email().safeParse(email).success ||
      !hash || !/^scrypt:[a-f0-9]{32}:[a-f0-9]{128}$/.test(hash) || !secret || Buffer.byteLength(secret) < 32) {
    throw unavailable("Administrator settings are missing or invalid.");
  }
  const parsed = new URL(url.data);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname);
  if (parsed.origin !== origin || (parsed.protocol !== "https:" && (secure || !local || parsed.protocol !== "http:"))) {
    throw unavailable("APP_URL must be the exact website origin.");
  }
  return { origin: parsed.origin, email, hash, secret, secure };
}
