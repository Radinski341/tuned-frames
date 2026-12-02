import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { libraryData, libraryQuery } from "@/lib/media/admin-data";
import {
  cookieOptions, csrfCookie, issueCsrf, requireCsrf, requireSession, revokeSession, sessionCookie, SESSION_SECONDS, signIn,
} from "@/lib/media/auth";
import { masterKey, originalKey, previewKey, signedImage } from "@/lib/media/aws";
import { authConfig, invalid, MediaError, mediaConfig, mediaEnabled, missing, unavailable } from "@/lib/media/config";
import { editLibrary, editRequest } from "@/lib/media/edits";
import { ensureManifest, readManifest } from "@/lib/media/manifest";
import {
  changeRequest, completeRequest, completeUpload, discardOperation, runOperation, startChange, startUpload, uploadRequest,
} from "@/lib/media/operations";
import { revalidateWebsite } from "@/lib/media/public";
import { id } from "@/lib/media/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Context = { params: Promise<{ path: string[] }> };
const privateHeaders = {
  "Cache-Control": "private, no-store, max-age=0, must-revalidate",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
};

const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: privateHeaders });

function resultError(error: unknown) {
  if (error instanceof MediaError) return json({ error: error.message, code: error.code }, error.status);
  if (error instanceof z.ZodError) return json({ error: "Review the submitted fields and try again.", code: "validation" }, 422);
  return json({ error: "Media storage is temporarily unavailable. Review Settings or retry.", code: "unavailable" }, 503);
}

function checkConfigured() {
  if (!mediaEnabled()) throw unavailable("Media management is disabled.");
  mediaConfig();
  authConfig();
}

async function body<T>(request: NextRequest, schema: z.ZodType<T>): Promise<T> {
  const maxBytes = 131_072;
  if (!/^application\/json(?:;|$)/i.test(request.headers.get("content-type") ?? "")) throw invalid("Use a JSON request.");
  if (!request.body || Number(request.headers.get("content-length")) > maxBytes) throw invalid("The request is too large or empty.");
  const reader = request.body.getReader();
  const chunks: Buffer[] = [];
  let length = 0;
  try {
    for (;;) {
      const result = await reader.read();
      if (result.done) break;
      length += result.value.byteLength;
      if (length > maxBytes) {
        await reader.cancel();
        throw invalid("The request is too large.");
      }
      chunks.push(Buffer.from(result.value));
    }
  } finally {
    reader.releaseLock();
  }
  let input: unknown;
  try {
    input = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw invalid("The request JSON is invalid.");
  }
  return schema.parse(input);
}

const login = z.object({ email: z.string().max(254), password: z.string().max(1024) }).strict();
const emptyInput = z.object({}).strict();
const operationInput = z.object({ id }).strict();
const downloadInput = z.object({ id }).strict();

async function requireManifest() {
  const result = await readManifest();
  if (!result) throw new MediaError(503, "initialize", "Initialize an empty library in Settings or run the migration.");
  return result.manifest;
}

export async function GET(request: NextRequest, context: Context) {
  try {
    checkConfigured();
    const parts = (await context.params).path;
    const [page, identifier, variant] = parts;
    if (parts.length === 1 && page === "csrf") {
      const token = issueCsrf(request.cookies.get(csrfCookie())?.value);
      const response = json({ token });
      response.cookies.set(csrfCookie(), token, { ...cookieOptions(), maxAge: SESSION_SECONDS });
      return response;
    }

    await requireSession(request.cookies.get(sessionCookie())?.value);
    if (parts.length === 1 && page === "settings") {
      const current = await readManifest();
      const config = mediaConfig();
      return json({
        initialized: Boolean(current), region: config.region, cdn: config.cdn, credentials: config.role ? "Vercel OIDC" : "AWS credential provider chain",
        maxUploadMB: config.maxUploadMB, maxPixels: config.maxPixels, maxEdge: config.maxEdge, quality: config.quality, cacheSeconds: config.cacheSeconds,
        operations: current ? libraryData(current.manifest, libraryQuery.parse({})).operations : [],
      });
    }
    if (parts.length === 1 && page === "library") {
      return json(libraryData(await requireManifest(), libraryQuery.parse(Object.fromEntries(request.nextUrl.searchParams))));
    }
    if (parts.length === 1 && page === "labels") {
      const ids = z.array(id).max(100).parse(request.nextUrl.searchParams.getAll("id"));
      const manifest = await requireManifest();
      return json(Object.fromEntries(ids.flatMap((id) => manifest.photos[id] ? [[id, manifest.photos[id].title]] : [])));
    }
    if (page === "photo" && (parts.length === 2 || parts.length === 3)) {
      const photo = (await requireManifest()).photos[id.parse(identifier)];
      if (!photo) throw missing("Photograph not found.");
      if (parts.length === 2) return json(photo);
      if (variant !== "thumbnail" && variant !== "preview") throw missing("Image preview not found.");
      const key = variant === "thumbnail" ? previewKey(photo.id, photo.asset.revisionId) : masterKey(photo.id, photo.asset.revisionId);
      return NextResponse.redirect(await signedImage(key), { headers: privateHeaders });
    }
    throw missing("Operation not found.");
  } catch (error) {
    return resultError(error);
  }
}

export async function POST(request: NextRequest, context: Context) {
  try {
    checkConfigured();
    const parts = (await context.params).path;
    if (parts.length !== 1) throw missing("Operation not found.");
    const [action] = parts;
    requireCsrf(request, request.cookies.get(csrfCookie())?.value);
    if (action === "login") {
      const input = await body(request, login);
      const token = await signIn(input.email, input.password, request);
      const response = json({ ok: true });
      response.cookies.set(sessionCookie(), token, { ...cookieOptions(), maxAge: SESSION_SECONDS });
      return response;
    }
    const token = request.cookies.get(sessionCookie())?.value;
    if (action === "logout") {
      await body(request, emptyInput);
      await revokeSession(token);
      const response = json({ ok: true });
      for (const cookie of [sessionCookie(), csrfCookie()]) response.cookies.set(cookie, "", { ...cookieOptions(), maxAge: 0 });
      return response;
    }
    const session = await requireSession(token);
    switch (action) {
      case "initialize":
        await body(request, emptyInput);
        await ensureManifest();
        revalidateWebsite();
        return json({ ok: true });
      case "edit": {
        const input = await body(request, editRequest);
        const result = await editLibrary(input.revision, input.edit);
        if (result.refresh) revalidateWebsite();
        return json(result);
      }
      case "change":
        return json(await startChange(await body(request, changeRequest), revalidateWebsite));
      case "upload":
        return json(await startUpload(session.id, await body(request, uploadRequest)), 201);
      case "complete":
        return json(await completeUpload(session.id, await body(request, completeRequest), revalidateWebsite));
      case "retry":
        return json(await runOperation((await body(request, operationInput)).id, revalidateWebsite));
      case "discard":
        return json(await discardOperation((await body(request, operationInput)).id, revalidateWebsite));
      case "download": {
        const input = await body(request, downloadInput);
        const photo = (await requireManifest()).photos[input.id];
        if (!photo) throw missing("Photograph not found.");
        return json({ url: await signedImage(originalKey(photo.id, photo.asset), photo.asset.filename) });
      }
      default:
        throw missing("Operation not found.");
    }
  } catch (error) {
    return resultError(error);
  }
}
