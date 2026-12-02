import "server-only";
import {
  S3Client, DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand,
  type GetObjectCommandOutput, type PutObjectCommandInput,
} from "@aws-sdk/client-s3";
import { CloudFrontClient, CreateInvalidationCommand } from "@aws-sdk/client-cloudfront";
import { createPresignedPost } from "@aws-sdk/s3-presigned-post";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { awsCredentialsProvider } from "@vercel/oidc-aws-credentials-provider";
import { createHash } from "node:crypto";
import { mediaConfig, conflict, unavailable, invalid } from "./config";
import type { Asset, CleanupTarget, Mime } from "./schema";

type AwsError = { name?: string; $metadata?: { httpStatusCode?: number } };
const status = (error: unknown) => (error as AwsError | undefined)?.$metadata?.httpStatusCode;
export const isMissing = (error: unknown) =>
  status(error) === 404 || ["NoSuchKey", "NotFound", "NoSuchVersion"].includes((error as AwsError | undefined)?.name ?? "");
export const isConflict = (error: unknown) =>
  status(error) === 412 || status(error) === 409;
export const sha256 = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex");

const extension: Record<Mime, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
export const originalKey = (id: string, asset: Pick<Asset, "revisionId" | "mime">) =>
  `private/originals/${id}/${asset.revisionId}.${extension[asset.mime]}`;
export const masterKey = (id: string, revision: string) => `private/masters/${id}/${revision}.webp`;
export const previewKey = (id: string, revision: string) => `private/masters/${id}/${revision}-preview.webp`;
export const publicKey = (id: string, revision: string) => `public/images/${id}/${revision}.webp`;
export const stagingKey = (id: string, intent: string) => `staging/uploads/${id}/${intent}.upload`;

type ClientPair = { s3: S3Client; deletions: S3Client; edge: CloudFrontClient };
let clients: { key: string; pair: ClientPair } | undefined;

function storage() {
  const config = mediaConfig();
  const key = JSON.stringify([config.region, config.role]);
  if (clients?.key !== key) {
    const credentials = config.role ? awsCredentialsProvider({ roleArn: config.role }) : undefined;
    const s3Config = {
      region: config.region, credentials,
      // Allow the SDK's standard endpoint override to address the local wire fixture.
      forcePathStyle: Boolean(process.env.AWS_ENDPOINT_URL_S3),
    };
    clients = {
      key,
      pair: {
        s3: new S3Client({ ...s3Config, maxAttempts: 2 }),
        deletions: new S3Client({ ...s3Config, maxAttempts: 1 }),
        edge: new CloudFrontClient({ region: "us-east-1", credentials, maxAttempts: 2 }),
      },
    };
  }
  return { ...clients.pair, config };
}

const deadline = (signal?: AbortSignal) =>
  signal ? AbortSignal.any([signal, AbortSignal.timeout(12_000)]) : AbortSignal.timeout(12_000);

export async function readBytes(result: GetObjectCommandOutput, max: number, signal?: AbortSignal) {
  const body = result.Body;
  if (!body) throw unavailable("Storage returned an empty response.");
  if (!(Symbol.asyncIterator in body)) throw unavailable("Storage returned an unsupported response.");
  const chunks: Buffer[] = [];
  let length = 0;
  const timeout = deadline(signal);
  const destroy = () => { if ("destroy" in body && typeof body.destroy === "function") body.destroy(); };
  timeout.addEventListener("abort", destroy, { once: true });
  try {
    timeout.throwIfAborted();
    if (result.ContentLength !== undefined && result.ContentLength > max) throw invalid("The stored object exceeds the size limit.");
    for await (const chunk of body as AsyncIterable<Uint8Array>) {
      timeout.throwIfAborted();
      length += chunk.byteLength;
      if (length > max) throw invalid("The stored object exceeds the size limit.");
      chunks.push(Buffer.from(chunk));
    }
  } finally {
    timeout.removeEventListener("abort", destroy);
    destroy();
  }
  timeout.throwIfAborted();
  if (result.ContentLength !== undefined && length !== result.ContentLength) {
    throw unavailable("Storage returned an incomplete object.");
  }
  return Buffer.concat(chunks, length);
}

export async function getObject(key: string, version?: string, signal?: AbortSignal) {
  const { s3, config } = storage();
  return s3.send(new GetObjectCommand({ Bucket: config.bucket, Key: key, VersionId: version }), { abortSignal: deadline(signal) });
}

export async function headObject(key: string, version?: string, signal?: AbortSignal) {
  const { s3, config } = storage();
  return s3.send(new HeadObjectCommand({ Bucket: config.bucket, Key: key, VersionId: version }), { abortSignal: deadline(signal) });
}

async function putObject(key: string, input: Omit<PutObjectCommandInput, "Bucket" | "Key">, signal?: AbortSignal) {
  const { s3, config } = storage();
  return s3.send(new PutObjectCommand({ Bucket: config.bucket, Key: key, ...input }), { abortSignal: deadline(signal) });
}

export async function readJson(key: string, max: number) {
  try {
    const result = await getObject(key);
    if (!result.ETag) throw unavailable("Storage returned a record without an ETag.");
    const body = await readBytes(result, max);
    try {
      return { data: JSON.parse(body.toString("utf8")) as unknown, etag: result.ETag };
    } catch {
      throw unavailable("A stored record is invalid. Review recovery settings.");
    }
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}

export async function writeJson(key: string, value: unknown, etag: string | null, max: number) {
  const body = JSON.stringify(value);
  if (Buffer.byteLength(body) > max) throw unavailable("The stored record has reached its size limit.");
  const written = await putObject(key, {
    Body: body, ContentType: "application/json", CacheControl: "private, no-store",
    ...(etag === null ? { IfNoneMatch: "*" } : { IfMatch: etag }),
  });
  if (!written.VersionId || written.VersionId === "null") throw unavailable("The media bucket must have versioning enabled.");
}

export async function putImmutable(key: string, bytes: Buffer, contentType: string, signal: AbortSignal) {
  const checksum = sha256(bytes);
  try {
    const result = await putObject(key, {
      Body: bytes, ContentType: contentType, IfNoneMatch: "*",
      CacheControl: key.startsWith("public/") ? "public, max-age=300, immutable" : "private, no-store",
      Metadata: { sha256: checksum },
    }, signal);
    if (!result.VersionId || result.VersionId === "null") throw unavailable("The media bucket must have versioning enabled.");
  } catch (error) {
    if (!isConflict(error)) throw error;
    const existing = await headObject(key, undefined, signal);
    if (!existing.VersionId || existing.VersionId === "null" ||
        existing.Metadata?.sha256 !== checksum || existing.ContentLength !== bytes.byteLength) {
      throw conflict("A saved image revision differs from this attempt. Review the operation before retrying.");
    }
  }
}

export async function inspectRetirementTarget(key: string, signal: AbortSignal): Promise<CleanupTarget | null> {
  // Presigned POSTs can create new versions until their policy expires.
  if (!/^(?:private\/(?:originals|masters)|public\/images)\//.test(key)) {
    throw invalid("Only immutable media revisions can be retired by the application.");
  }
  try {
    const current = await headObject(key, undefined, signal);
    if (!current.VersionId || current.VersionId === "null" || !current.ETag) {
      throw unavailable("Refusing to delete an object without a current version and ETag.");
    }
    return { version: current.VersionId, etag: current.ETag };
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}

export async function removeCurrent(key: string, target: CleanupTarget, signal: AbortSignal) {
  const { deletions, config } = storage();
  const current = await inspectRetirementTarget(key, signal);
  if (!current) return;
  if (current.version !== target.version || current.etag !== target.etag) {
    throw conflict("A retired object key now holds a different version. Review it before retrying cleanup.");
  }
  // Immutable keys have no concurrent application writer after retirement. S3
  // compares only the ETag atomically. Use a single request so a retry must
  // inspect the pinned version again before it can create a delete marker.
  await deletions.send(new DeleteObjectCommand({
    Bucket: config.bucket, Key: key, IfMatch: target.etag,
  }), { abortSignal: deadline(signal) });
}

export async function invalidateImages(keys: string[], operationId: string, signal: AbortSignal) {
  if (!keys.length) return;
  const { config, edge } = storage();
  await edge.send(new CreateInvalidationCommand({
    DistributionId: config.distribution,
    InvalidationBatch: {
      CallerReference: `media-${operationId}`,
      Paths: { Quantity: keys.length, Items: keys.map((key) => `/${key}`) },
    },
  }), { abortSignal: deadline(signal) });
}

export async function authorizePost(key: string, intent: string, type: Mime, bytes: number) {
  const { s3, config } = storage();
  return createPresignedPost(s3, {
    Bucket: config.bucket, Key: key, Expires: 300,
    Fields: { "Content-Type": type, "x-amz-meta-intent": intent, success_action_status: "201" },
    Conditions: [["content-length-range", bytes, bytes]],
  });
}

export async function signedImage(key: string, filename?: string) {
  const { s3, config } = storage();
  const safeFilename = filename?.replace(/[^a-zA-Z0-9._ -]/g, "_") || "photograph";
  return getSignedUrl(s3, new GetObjectCommand({
    Bucket: config.bucket, Key: key, ResponseCacheControl: "private, no-store",
    ...(filename ? { ResponseContentDisposition: `attachment; filename="${safeFilename}"` } : {}),
  }), { expiresIn: filename ? 60 : 300 });
}
