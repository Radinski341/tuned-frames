import "server-only";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { isConflict, readJson, sha256, writeJson } from "./aws";
import { authConfig, MediaError, mediaConfig, mediaEnabled, unavailable } from "./config";
import { verifyPassword } from "./password";
import { id } from "./schema";

export const SESSION_SECONDS = 8 * 60 * 60;
const WINDOW_SECONDS = 15 * 60;
const MAX_RECORD = 2048;
const sessionRecord = z.object({ expires: z.number().int(), credential: z.string(), revoked: z.boolean() }).strict();
const counterRecord = z.object({ window: z.number().int(), count: z.number().int().nonnegative() }).strict();
export const sessionCookie = () => authConfig().secure ? "__Host-mofko-admin" : "mofko-admin";
export const csrfCookie = () => authConfig().secure ? "__Host-mofko-csrf" : "mofko-csrf";
export const cookieOptions = () => ({
  secure: authConfig().secure, httpOnly: true, sameSite: "strict" as const, path: "/",
});

const sign = (purpose: string, value: string) =>
  createHmac("sha256", authConfig().secret).update(`${purpose}:${value}`).digest("hex");
const nowSeconds = () => Math.floor(Date.now() / 1000);

function matches(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

function decode(purpose: string, token?: string) {
  if (!token || token.length > 200) return null;
  const [sessionId, expiry, signature, extra] = token.split(".");
  if (extra !== undefined || !id.safeParse(sessionId).success || !/^\d{10}$/.test(expiry ?? "") ||
      Number(expiry) <= nowSeconds() || !signature ||
      !matches(signature, sign(purpose, `${sessionId}.${expiry}`))) return null;
  return { id: sessionId, expires: Number(expiry) };
}

function encode(purpose: string, sessionId: string, seconds: number) {
  const value = `${sessionId}.${nowSeconds() + seconds}`;
  return `${value}.${sign(purpose, value)}`;
}

function credential() {
  const { email, hash } = authConfig();
  return sign("credential", `${email}:${hash}`);
}

function assertConfigured() {
  if (!mediaEnabled()) throw unavailable("Media management is disabled.");
  mediaConfig();
  authConfig();
}

export function requireOrigin(request: Request) {
  assertConfigured();
  const fetchSite = request.headers.get("sec-fetch-site");
  if (request.headers.get("origin") !== authConfig().origin || (fetchSite !== null && fetchSite !== "same-origin")) {
    throw new MediaError(403, "origin", "The request origin could not be verified.");
  }
}

export function issueCsrf(previous?: string) {
  assertConfigured();
  return previous && decode("csrf", previous) ? previous : encode("csrf", randomUUID(), SESSION_SECONDS);
}

export function requireCsrf(request: Request, cookie?: string) {
  requireOrigin(request);
  const token = request.headers.get("x-csrf-token");
  if (!token || !cookie || !decode("csrf", cookie) || !matches(token, cookie)) {
    throw new MediaError(403, "csrf", "The request expired. Reload the page and retry.");
  }
}

async function reserveAttempt(key: string, limit: number) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const state = await readJson(key, MAX_RECORD);
    const previous = state ? counterRecord.parse(state.data) : null;
    const window = Math.floor(nowSeconds() / WINDOW_SECONDS);
    if (previous && previous.window > window) throw unavailable("Sign-in is temporarily unavailable.");
    const count = previous?.window === window ? previous.count : 0;
    if (count >= limit) throw new MediaError(429, "rate_limit", "Too many sign-in attempts. Try again later.");
    try {
      await writeJson(key, { window, count: count + 1 }, state?.etag ?? null, MAX_RECORD);
      return;
    } catch (error) {
      if (!isConflict(error)) throw error;
      await new Promise((resolve) => setTimeout(resolve, (attempt + 1) * 25));
    }
  }
  throw unavailable("Sign-in is temporarily unavailable.");
}

const sessionKey = (sessionId: string) => `private/auth/sessions/${sessionId}.json`;

export async function signIn(email: string, password: string, request: Request) {
  const config = authConfig();
  // Vercel overwrites this header at its trusted edge. Other hosts share a fixed budget.
  const ip = process.env.VERCEL === "1" ?
    request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim().slice(0, 100) : undefined;
  await reserveAttempt(`private/auth/limits/${sign("ip", ip || "shared")}.json`, 8);
  await reserveAttempt("private/auth/limits/administrator.json", 60);
  const correctPassword = await verifyPassword(password, config.hash);
  if (!correctPassword || !matches(sha256(email.trim().toLowerCase()), sha256(config.email))) {
    throw new MediaError(401, "credentials", "Email or password is incorrect.");
  }

  const sessionId = randomUUID();
  const token = encode("session", sessionId, SESSION_SECONDS);
  const decoded = decode("session", token)!;
  await writeJson(sessionKey(sessionId), { expires: decoded.expires, credential: credential(), revoked: false }, null, MAX_RECORD);
  return token;
}

export async function getSession(token?: string) {
  assertConfigured();
  const decoded = decode("session", token);
  if (!decoded) return null;
  const response = await readJson(sessionKey(decoded.id), MAX_RECORD);
  if (!response) return null;
  const session = sessionRecord.safeParse(response.data);
  if (!session.success || session.data.revoked || session.data.expires !== decoded.expires ||
      !matches(session.data.credential, credential())) return null;
  return decoded;
}

export async function requireSession(token?: string) {
  const session = await getSession(token);
  if (!session) throw new MediaError(401, "session", "Sign in to continue.");
  return session;
}

export async function revokeSession(token?: string) {
  const decoded = decode("session", token);
  if (!decoded) return;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const response = await readJson(sessionKey(decoded.id), MAX_RECORD);
    if (!response) return;
    const record = sessionRecord.parse(response.data);
    if (record.revoked) return;
    try {
      await writeJson(sessionKey(decoded.id), { ...record, revoked: true }, response.etag, MAX_RECORD);
      return;
    } catch (error) {
      if (!isConflict(error)) throw error;
    }
  }
  throw unavailable("The session could not be revoked. Try signing out again.");
}
