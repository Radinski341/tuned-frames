import { createHash, randomUUID } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

type Version = { version: string; tag: string; bytes: Buffer; type: string; metadata: Record<string, string>; deleted?: boolean };

async function bytes(request: IncomingMessage) {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks);
}

function respond(response: ServerResponse, status: number, body = "", headers: Record<string, string | number> = {}) {
  response.writeHead(status, headers);
  response.end(body);
}

function failure(response: ServerResponse, status: number, code: string) {
  respond(response, status, `<Error><Code>${code}</Code><Message>Fixture response</Message></Error>`, { "Content-Type": "application/xml" });
}

function splitPresignedPost(payload: Buffer, contentType: string) {
  const boundary = /(?:^|;)\s*boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(contentType);
  const token = boundary?.[1] ?? boundary?.[2];
  if (!token) return null;
  const separator = `\r\n--${token}\r\n`;
  const closing = `\r\n--${token}--`;
  const end = payload.lastIndexOf(closing);
  const start = end < 0 ? -1 : payload.lastIndexOf(separator, end - 1);
  if (start < 0) return null;
  const headersEnd = payload.indexOf("\r\n\r\n", start + separator.length);
  if (headersEnd < 0 || headersEnd + 4 > end) return null;
  const headers = payload.toString("utf8", start + separator.length, headersEnd);
  if (!/^Content-Disposition: form-data; name="file"; filename=/im.test(headers)) return null;

  // The presigned form puts the file last. Keep its exact wire bytes and parse only the small text fields.
  return {
    file: payload.subarray(headersEnd + 4, end),
    fields: Buffer.concat([payload.subarray(0, start), Buffer.from(`${closing}\r\n`)]),
  };
}

export async function mediaFixture({ appOrigin, bucket = "m01-fixture-bucket" }: { appOrigin: string; bucket?: string }) {
  const versions = new Map<string, Version[]>();
  const invalidations: string[] = [];
  const failures = { invalidation: false, oneOriginal: false };
  const writes: string[] = [];
  const deletes: string[] = [];
  function write(key: string, value: Buffer, type: string, metadata: Record<string, string>, deleted = false) {
    const record = {
      version: randomUUID(), tag: `"${createHash("sha256").update(value).digest("hex")}"`,
      bytes: value, type, metadata, deleted,
    };
    versions.set(key, [...(versions.get(key) ?? []), record]);
    writes.push(key);
    return record;
  }
  const current = (key: string) => versions.get(key)?.at(-1);
  const keys = () => Array.from(versions.keys()).filter((key) => !current(key)?.deleted);
  const manifest = (index = -1) => JSON.parse(versions.get("private/manifests/library.json")!.at(index)!.bytes.toString("utf8"));

  const server = createServer((request, response) => void handle(request, response).catch((error: unknown) => {
    if (!response.headersSent) failure(response, 500, "InternalError");
    if (error instanceof Error) process.stderr.write(`Fixture failed: ${error.message}\n`);
  }));

  async function handle(request: IncomingMessage, response: ServerResponse) {
    const url = new URL(request.url ?? "/", "http://localhost");
    const method = request.method;
    const prefix = `/${bucket}/`;
    const cors = {
      "access-control-allow-origin": appOrigin, "access-control-allow-methods": "POST, OPTIONS",
      "access-control-allow-headers": "*", "access-control-expose-headers": "etag, x-amz-version-id",
    };
    if (method === "OPTIONS") {
      respond(response, 200, "", cors);
      return;
    }
    if (method === "POST" && url.pathname.endsWith("/invalidation")) {
      if (failures.invalidation) return failure(response, 503, "ServiceUnavailable");
      const batch = (await bytes(request)).toString("utf8");
      if (!invalidations.includes(batch)) invalidations.push(batch);
      return respond(response, 201, "<Invalidation><Id>IFIXTURE</Id><Status>InProgress</Status></Invalidation>", { "content-type": "application/xml" });
    }
    if (!url.pathname.startsWith(prefix) && url.pathname !== `/${bucket}`) return failure(response, 404, "NoSuchBucket");
    if (method === "POST") {
      const payload = await bytes(request);
      const contentType = request.headers["content-type"] ?? "";
      const parts = splitPresignedPost(payload, contentType);
      if (!parts) return failure(response, 403, "AccessDenied");
      const multipart = await new Request("http://fixture.invalid", {
        method: "POST", headers: { "content-type": contentType }, body: new Uint8Array(parts.fields),
      }).formData();
      const policy = JSON.parse(Buffer.from(String(multipart.get("Policy")), "base64").toString("utf8"));
      const key = String(multipart.get("key"));
      const intent = String(multipart.get("x-amz-meta-intent"));
      const type = String(multipart.get("Content-Type"));
      if (!key.startsWith("staging/uploads/") ||
          !policy.conditions.some((condition: { key?: string }) => condition.key === key) ||
          !policy.conditions.some((condition: Record<string, string>) => condition["x-amz-meta-intent"] === intent) ||
          !policy.conditions.some((condition: Record<string, string>) => condition["Content-Type"] === type) ||
          !policy.conditions.some((condition: unknown) => Array.isArray(condition) && condition[0] === "content-length-range" &&
            condition[1] === parts.file.length && condition[2] === parts.file.length)) return failure(response, 403, "AccessDenied");
      const stored = write(key, parts.file, type, { intent });
      return respond(response, 201, "", { ...cors, etag: stored.tag, "x-amz-version-id": stored.version });
    }
    const key = decodeURIComponent(url.pathname.slice(prefix.length));
    const version = url.searchParams.get("versionId");
    const value = version ? versions.get(key)?.find((item) => item.version === version) : current(key);
    if (method === "GET" || method === "HEAD") {
      if (!value || value.deleted) return failure(response, 404, version ? "NoSuchVersion" : "NoSuchKey");
      response.writeHead(200, {
        "Content-Length": value.bytes.length, "Content-Type": value.type, ETag: value.tag,
        "x-amz-version-id": value.version,
        ...Object.fromEntries(Object.entries(value.metadata).map(([name, value]) => [`x-amz-meta-${name}`, value])),
        ...(url.searchParams.get("response-content-disposition") ? { "Content-Disposition": url.searchParams.get("response-content-disposition")! } : {}),
      });
      return response.end(method === "GET" ? value.bytes : undefined);
    }
    if (method === "PUT") {
      const payload = await bytes(request);
      if (failures.oneOriginal && key.startsWith("private/originals/")) return failure(response, 503, "ServiceUnavailable");
      if ((request.headers["if-none-match"] === "*" && value && !value.deleted) ||
          (request.headers["if-match"] && request.headers["if-match"] !== value?.tag)) return failure(response, 412, "PreconditionFailed");
      const metadata = Object.fromEntries(Object.entries(request.headers)
        .filter(([name]) => name.startsWith("x-amz-meta-")).map(([name, value]) => [name.slice(11), String(value)]));
      const saved = write(key, payload, request.headers["content-type"] ?? "application/octet-stream", metadata);
      return respond(response, 200, "", { ETag: saved.tag, "x-amz-version-id": saved.version });
    }
    if (method === "DELETE") {
      deletes.push(key);
      if (version) return failure(response, 403, "AccessDenied");
      if (request.headers["if-match"] !== value?.tag) return failure(response, 412, "PreconditionFailed");
      write(key, Buffer.alloc(0), "", {}, true);
      return respond(response, 204, "");
    }
    return failure(response, 405, "MethodNotAllowed");
  }

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const endpoint = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    endpoint, bucket, keys, current, write, writes, deletes, manifest, failures, invalidations,
    env: {
      MEDIA_ENABLED: "true", MEDIA_MAX_UPLOAD_MB: "", MEDIA_AWS_REGION: "eu-central-1", MEDIA_S3_BUCKET: bucket,
      MEDIA_CDN_BASE_URL: "https://cdn.example.com", MEDIA_CLOUDFRONT_DISTRIBUTION_ID: "EFIXTURE12345",
      MEDIA_AWS_ROLE_ARN: "", AWS_ACCESS_KEY_ID: "fixture-access", AWS_SECRET_ACCESS_KEY: "fixture-secret",
      AWS_SESSION_TOKEN: "", AWS_ENDPOINT_URL_S3: endpoint, AWS_ENDPOINT_URL_CLOUDFRONT: endpoint, APP_URL: appOrigin,
    },
    close: () => { server.closeAllConnections(); return new Promise<void>((resolve) => server.close(() => resolve())); },
  };
}
