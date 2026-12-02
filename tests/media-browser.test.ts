import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHmac, randomUUID } from "node:crypto";
import { access } from "node:fs/promises";
import { createServer } from "node:net";
import test from "node:test";
import { chromium, expect } from "@playwright/test";
import sharp from "sharp";
import { makePasswordHash } from "../lib/media/password";
import type { LibraryData } from "../lib/media/admin-data";
import { mediaFixture } from "./media-fixture";

const email = "test@example.com";
const password = "fixture admin password";
const authSecret = "fixture-auth-secret-used-only-in-tests";

async function freePort() {
  const socket = createServer();
  await new Promise<void>((resolve) => socket.listen(0, "127.0.0.1", resolve));
  const address = socket.address();
  if (!address || typeof address === "string") throw new Error("Could not reserve a port.");
  await new Promise<void>((resolve) => socket.close(() => resolve()));
  return address.port;
}

test("browser and Next.js routes against isolated S3 and CloudFront wire fixtures", { timeout: 240_000 }, async (t) => {
  const systemChrome = process.env.MEDIA_TEST_CHROME || "/usr/bin/google-chrome";
  const executablePath = await access(systemChrome).then(() => systemChrome, () => undefined);
  const port = await freePort();
  const origin = `http://127.0.0.1:${port}`;
  const fixture = await mediaFixture({ appOrigin: origin });
  const app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--hostname", "127.0.0.1", "--port", String(port)], {
    env: { ...process.env, ...fixture.env, NODE_OPTIONS: "", NODE_ENV: "development", NEXT_TELEMETRY_DISABLED: "1",
      ADMIN_EMAIL: email, ADMIN_PASSWORD_HASH: await makePasswordHash(password), ADMIN_SESSION_SECRET: authSecret },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let appLog = "";
  for (const stream of [app.stdout, app.stderr]) stream.on("data", (chunk) => { appLog = (appLog + chunk).slice(-20_000); });
  let stopping = false;
  app.on("exit", (code, signal) => {
    if (!stopping) t.diagnostic(`Next.js exited (${code ?? signal})\n${appLog}`);
  });
  t.after(async () => {
    stopping = true;
    app.kill();
    await fixture.close();
  });
  const deadline = Date.now() + 55_000;
  while (true) {
    const ready = await fetch(`${origin}/admin/login`, { signal: AbortSignal.timeout(35_000) }).then((response) => response.ok, () => false);
    if (ready) break;
    if (Date.now() > deadline || app.exitCode !== null) assert.fail(appLog || "Next.js did not start.");
    await new Promise((resolve) => setTimeout(resolve, 250));
  }

  const browser = await chromium.launch({ executablePath, headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  t.after(() => browser.close());
  const context = await browser.newContext({ baseURL: origin, viewport: { width: 1440, height: 900 } });
  // CDN and Next image optimization are verified separately on an authorized hosted deployment.
  await context.route("https://cdn.example.com/**", (route) => route.abort());
  await context.route("**/_next/image?**", (route) => route.abort());
  const page = await context.newPage();
  const client = page.request;
  const path = (action: string) => `/api/admin/${action}`;
  const token = async () => (await (await client.get(path("csrf"))).json()).token as string;
  async function post(action: string, data: unknown, csrf?: string) {
    return client.post(path(action), { headers: { origin, "x-csrf-token": csrf ?? await token() }, data: data as object });
  }
  async function library() {
    const result = await client.get(path("library"), { maxRetries: 2 });
    assert.equal(result.status(), 200, await result.text());
    return await result.json() as LibraryData;
  }

  await page.goto("/admin/media").catch((error: unknown) => {
    t.diagnostic(appLog);
    throw error;
  });
  await expect(page.getByRole("heading", { name: "Sign in to Studio" })).toBeVisible();
  assert.equal((await client.get(path("library"))).status(), 401);
  assert.match((await client.get(path("library"))).headers()["cache-control"], /no-store/);
  assert.equal((await client.post(path("login"), { headers: { origin: "https://different.example" }, data: { email, password } })).status(), 403);
  assert.equal((await client.post(path("login"), { headers: { origin }, data: { email, password } })).status(), 403);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  const loginResponse = page.waitForResponse((response) =>
    response.url().endsWith(path("login")) && response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Sign in" }).click();
  const loginAttempt = await loginResponse;
  const submitted = loginAttempt.request().postDataJSON();
  assert.ok(submitted.email === email && submitted.password === password, "Browser submitted different login inputs.");
  assert.equal(loginAttempt.status(), 200, "Fixture login rejected valid credentials.");
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("link", { name: "Open Settings" }).click();
  await page.getByRole("button", { name: "Initialize empty library" }).click();
  await page.getByRole("button", { name: "Confirm empty library" }).click();
  await expect(page.getByText("Empty library initialized.")).toBeVisible();
  await page.getByRole("navigation", { name: "Studio" }).getByRole("link", { name: "Media" }).click();
  await page.getByRole("button", { name: "New folder" }).click();
  await page.getByRole("dialog").getByLabel("Name").fill("Road trips");
  await page.getByRole("button", { name: "Save folder" }).click();
  await expect(page.getByRole("button", { name: "Road trips", exact: true })).toBeVisible();
  const folderId = (await library()).folders[0].id;

  const png = await sharp({ create: { width: 500, height: 350, channels: 3, background: "#875f45" } }).png().toBuffer();
  const jpeg = await sharp({ create: { width: 420, height: 520, channels: 3, background: "#456277" } }).jpeg().toBuffer();
  await page.getByRole("button", { name: "Road trips", exact: true }).click();
  await page.locator('input[type="file"][accept]').first().setInputFiles([
    { name: "Roadscape.png", mimeType: "image/png", buffer: png },
    { name: "Track-day.jpg", mimeType: "image/jpeg", buffer: jpeg },
  ]);
  await expect.poll(async () => (await library()).counts.draft, { timeout: 30_000 }).toBe(2);
  assert.equal(fixture.keys().filter((key) => key.startsWith("public/images/")).length, 0);
  assert.equal(fixture.keys().filter((key) => key.startsWith("staging/uploads/")).length, 2);
  await expect(page.getByRole("button", { name: "Open Roadscape" })).toBeVisible();
  await page.getByRole("button", { name: "Open Roadscape" }).click();
  await expect(page.getByRole("complementary", { name: "Photograph details" })).toBeVisible();
  await page.getByLabel("Alternative text").fill("Landscape from the road");
  await page.getByRole("button", { name: "Save details" }).click();
  await expect(page.getByText("Photograph details saved.")).toBeVisible();
  await expect.poll(async () => (await library()).photos.find((photo) => photo.title === "Roadscape")?.alt).toBe("Landscape from the road");
  assert.ok((await library()).photos.every((photo) => photo.folderId === folderId));
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Publish", exact: true }).click();
  await expect.poll(async () => (await library()).counts.published).toBe(1);

  let state = await library();
  const landscape = state.photos.find((photo) => photo.title === "Roadscape")!;
  const portrait = state.photos.find((photo) => photo.title === "Track day")!;
  assert.ok(landscape.publicRevision);
  const originalResponse = await post("download", { id: portrait.id });
  assert.equal(originalResponse.status(), 200);
  assert.match((await originalResponse.json()).url, /X-Amz-Signature/i);
  const edit = async (value: object) => post("edit", { revision: (await library()).revision, edit: value });
  assert.equal((await edit({ type: "folder-save", id: folderId, value: { title: "Moved archive", parentId: null } })).status(), 200);
  const parent = await edit({ type: "folder-save", value: { title: "Assignments", parentId: null } });
  const parentId = (await parent.json()).id;
  assert.equal((await edit({ type: "folder-save", id: folderId, value: { title: "Moved archive", parentId } })).status(), 200);
  assert.equal((await edit({ type: "folder-save", id: parentId, value: { title: "Assignments", parentId: folderId } })).status(), 422);

  await page.getByRole("navigation", { name: "Studio" }).getByRole("link", { name: "Galleries" }).click();
  await page.getByRole("button", { name: "New gallery" }).click();
  await page.getByLabel("Title").fill("Fixture Gallery");
  await page.getByLabel("URL slug").fill("Fixture-Gallery");
  await page.getByLabel("Status").selectOption("published");
  await page.getByRole("button", { name: "Add photographs" }).click();
  await page.getByRole("button", { name: "Roadscape" }).click();
  await page.getByRole("button", { name: "Save gallery" }).click();
  await expect(page.getByText("Gallery saved.")).toBeVisible();
  state = await library();
  const gallery = state.galleries.find((gallery) => gallery.slug === "Fixture-Gallery")!;
  assert.ok(gallery && gallery.state === "published");

  await page.getByRole("navigation", { name: "Studio" }).getByRole("link", { name: "Website" }).click();
  await page.getByLabel("Signature gallery").selectOption(gallery.id);
  const selected = page.getByRole("heading", { name: "Selected Work" }).locator("..");
  await selected.getByRole("button", { name: "Add photographs" }).click();
  await selected.getByRole("button", { name: "Roadscape" }).click();
  await page.getByRole("button", { name: "Save website assignments" }).click();
  await expect(page.getByText("Website assignments saved.")).toBeVisible();
  const oldPublicPath = `public/images/${landscape.id}/${landscape.publicRevision}.webp`;
  const retiredObject = fixture.current(oldPublicPath)!;
  const root = await client.get("/");
  assert.equal(root.status(), 200, (await root.text()).slice(0, 1000));
  const firstHtml = await root.text();
  assert.ok(firstHtml.includes(oldPublicPath));
  const galleryPage = await client.get("/albums/Fixture-Gallery");
  assert.equal(galleryPage.status(), 200);
  assert.ok((await galleryPage.text()).includes("Fixture Gallery"));
  assert.equal(/private\/(originals|masters|manifests|auth)|fixture-access|fixture-secret|AWS4-HMAC-SHA256/i.test(firstHtml), false, "Public response included private storage or credential data.");
  const flight = await client.get("/?_rsc=readiness", { headers: { RSC: "1" } });
  assert.match(flight.headers()["content-type"], /text\/x-component/);
  assert.doesNotMatch(await flight.text(), /private\/(originals|masters|manifests|auth)|fixture-(?:secret|access)|AWS4-HMAC-SHA256/i);
  for (const url of [`/api/admin/photo/${portrait.id}/thumbnail`, "https://cdn.example.com/private/test.webp", "https://other.example.com/public/images/test.webp"]) {
    const response = await client.get("/_next/image", { params: { url, w: 640, q: 75 } });
    assert.equal(response.status(), 400);
    assert.match(await response.text(), /"url" parameter is not allowed/);
  }
  assert.ok((await (await client.get("/sitemap.xml")).text()).includes("/albums/Fixture-Gallery"));

  async function stage(photoId?: string, buffer = png) {
    const result = await post("upload", {
      mime: "image/png", filename: "Replacement.png", bytes: buffer.length, folderId: null, replaceId: photoId,
    });
    assert.equal(result.status(), 201, await result.text());
    const stage = await result.json();
    const uploaded = async (file: Buffer) => {
      const fields = new FormData();
      for (const [name, value] of Object.entries(stage.authorization.fields)) fields.append(name, String(value));
      fields.append("file", new Blob([new Uint8Array(file)], { type: "image/png" }), "Replacement.png");
      const transfer = await fetch(stage.authorization.url, { method: "POST", body: fields });
      assert.equal(transfer.status, 201, await transfer.text());
      return transfer.headers.get("x-amz-version-id")!;
    };
    return { stage, uploaded };
  }

  fixture.failures.invalidation = true;
  const replacement = await stage(landscape.id);
  const firstVersion = await replacement.uploaded(png);
  const altered = Buffer.from(png);
  altered[0] ^= 1;
  const laterVersion = await replacement.uploaded(altered);
  const complete = await post("complete", { intentId: replacement.stage.intentId, version: firstVersion });
  assert.equal(complete.status(), 200, await complete.text());
  assert.equal((await complete.json()).pending, true);
  assert.equal((await post("complete", { intentId: replacement.stage.intentId, version: laterVersion })).status(), 409);
  const stageKey = replacement.stage.authorization.fields.key;
  assert.equal(fixture.current(stageKey)?.version, laterVersion);
  const replayVersion = await replacement.uploaded(png);
  assert.notEqual(replayVersion, firstVersion);
  state = await library();
  const replaced = state.photos.find((photo) => photo.id === landscape.id)!;
  assert.notEqual(replaced.publicRevision, landscape.publicRevision);
  assert.equal(state.assignments.selectedWork[0], landscape.id);
  assert.equal(fixture.keys().includes(oldPublicPath), false);
  assert.ok(fixture.current(oldPublicPath)?.deleted);
  fixture.failures.invalidation = false;
  const restored = fixture.write(oldPublicPath, retiredObject.bytes, retiredObject.type, retiredObject.metadata);
  assert.equal(restored.tag, retiredObject.tag);
  assert.notEqual(restored.version, retiredObject.version);
  const blockedCleanup = await post("retry", { id: replacement.stage.intentId });
  assert.equal((await blockedCleanup.json()).pending, true);
  assert.equal(fixture.current(oldPublicPath)?.version, restored.version);
  assert.equal(fixture.deletes.filter((key) => key === oldPublicPath).length, 1);
  // Simulate operator reconciliation before the next retry.
  fixture.write(oldPublicPath, Buffer.alloc(0), "", {}, true);
  assert.equal((await post("retry", { id: replacement.stage.intentId })).status(), 200);
  assert.equal(fixture.current(stageKey)?.version, replayVersion);
  assert.ok(fixture.deletes.every((key) => !key.startsWith("staging/uploads/")));
  assert.equal(fixture.invalidations.length, 1);
  const duplicate = await post("complete", { intentId: replacement.stage.intentId, version: firstVersion });
  assert.equal(duplicate.status(), 200);
  assert.equal((await duplicate.json()).photoId, landscape.id);
  assert.equal((await library()).totalPhotos, 2);

  const corrupt = await stage(undefined, altered);
  const corruptVersion = await corrupt.uploaded(altered);
  assert.equal((await post("complete", { intentId: corrupt.stage.intentId, version: corruptVersion })).status(), 422);
  assert.equal((await post("discard", { id: corrupt.stage.intentId })).status(), 200);
  assert.equal((await post("complete", { intentId: corrupt.stage.intentId, version: corruptVersion })).status(), 409);
  assert.equal((await post("upload", { mime: "image/png", filename: "large.png", bytes: 20 * 1024 ** 2 + 1, folderId: null })).status(), 422);

  const portraitAlt = await edit({ type: "photo-save", id: portrait.id, updatedAt: portrait.updatedAt, value: {
    title: portrait.title, alt: "Portrait composition", description: "", folderId, focal: null,
  } });
  assert.equal(portraitAlt.status(), 200, await portraitAlt.text());
  const secondPublication = await post("change", { revision: (await library()).revision, operationId: randomUUID(),
    change: { action: "publish", photoIds: [portrait.id] } });
  assert.equal(secondPublication.status(), 200, await secondPublication.text());
  const { id: _galleryId, updatedAt: _updated, ...galleryFields } = gallery;
  assert.equal((await edit({ type: "gallery-save", id: gallery.id,
    value: { ...galleryFields, photos: [landscape.id, portrait.id] } })).status(), 200);
  await page.goto(`/admin/galleries?gallery=${gallery.id}`);
  const order = page.getByRole("list", { name: "Gallery order" });
  await order.getByRole("button", { name: "Move item 2 up" }).click();
  await page.getByRole("button", { name: "Save gallery" }).click();
  await expect.poll(async () => (await library()).galleries.find((item) => item.id === gallery.id)?.photos[0]).toBe(portrait.id);

  const withdrawn = await post("change", { revision: (await library()).revision, operationId: randomUUID(),
    change: { action: "unpublish", photoIds: [landscape.id, portrait.id], confirm: true } });
  assert.equal(withdrawn.status(), 200, await withdrawn.text());
  assert.equal((await library()).counts.published, 0);
  assert.ok((await (await client.get("/albums/Fixture-Gallery")).text()).includes("No photographs in this collection yet."));
  assert.doesNotMatch(await (await client.get("/")).text(), /cdn\.example\.com\/public\/images\//);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin/media");
  await page.getByRole("button", { name: "Open Roadscape" }).click();
  await expect(page.getByRole("complementary", { name: "Photograph details" })).toBeVisible();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  await page.getByRole("button", { name: "View full-screen preview" }).click();
  await expect(page.getByRole("dialog", { name: "Roadscape" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Close photograph details" }).click();
  const cookie = (await context.cookies()).find((value) => value.name === "mofko-admin");
  assert.ok(cookie?.httpOnly);
  assert.ok(cookie.expires > Date.now() / 1000 + 7 * 60 * 60);
  assert.ok(cookie.expires <= Date.now() / 1000 + 8 * 60 * 60 + 10);
  const expiredValue = `${randomUUID()}.${Math.floor(Date.now() / 1000) - 1}`;
  const expiredSignature = createHmac("sha256", authSecret).update(`session:${expiredValue}`).digest("hex");
  const expired = await fetch(`${origin}${path("library")}`, { headers: { cookie: `${cookie.name}=${expiredValue}.${expiredSignature}` } });
  assert.equal(expired.status, 401);
  const adminHtml = await (await client.get("/admin")).text();
  assert.equal(adminHtml.includes(cookie.value), false, "Admin response included the HTTP-only session cookie.");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Sign in to Studio" })).toBeVisible();
  const replay = await fetch(`${origin}${path("library")}`, { headers: { cookie: `${cookie.name}=${cookie.value}` } });
  assert.equal(replay.status, 401);

  const rateToken = await token();
  let denied = false;
  for (let attempt = 0; attempt < 9; attempt += 1) {
    const status = (await post("login", { email, password: "incorrect" }, rateToken)).status();
    if (status === 429) { denied = true; break; }
    assert.equal(status, 401);
  }
  assert.equal(denied, true);
});
