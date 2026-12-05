import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import test from "node:test";
import sharp from "sharp";
import { makePasswordHash, verifyPassword } from "../lib/media/password";
import { processImage } from "../lib/media/images";
import { ensureManifest, readManifest, updateManifest, validateManifest } from "../lib/media/manifest";
import { editLibrary } from "../lib/media/edits";
import { newManifest } from "../lib/media/schema";
import { publicProjection } from "../lib/media/projection";
import { runOperation } from "../lib/media/operations";
import { mediaFixture } from "./media-fixture";

const env = { ...process.env };
const filename = "public/albums/Car-Meet-Prilep/cupra_1.jpg";

test("password hashes are salted and verify only the configured password", async () => {
  const password = "long fixture password";
  const hash = await makePasswordHash(password);
  assert.notEqual(hash, await makePasswordHash(password));
  assert.equal(await verifyPassword(password, hash), true);
  assert.equal(await verifyPassword("different password", hash), false);
});

test("manifest rejects folder cycles and unsafe public references; empty galleries are intentional", () => {
  const manifest = newManifest();
  const id = randomUUID();
  manifest.folders[id] = { id, title: "Cycle", parentId: id };
  assert.throws(() => validateManifest(manifest), /cycles/);
  manifest.folders = {};
  manifest.assignments.aboutPhotoId = id;
  assert.throws(() => validateManifest(manifest), /published photographs/);
  manifest.assignments.aboutPhotoId = null;
  manifest.galleries[id] = {
    id, kind: "albums", slug: "Empty", title: "Empty", description: "", state: "published",
    visibility: "listed", featured: false, tags: [], categoryIds: [], photos: [], coverId: null, updatedAt: manifest.updatedAt,
  };
  manifest.assignments.albums.push(id);
  const valid = validateManifest(manifest);
  assert.equal(publicProjection(valid, "https://cdn.example.com").albums[0].imageCount, 0);
});

function migrate(arguments_: string[], options: Record<string, string>) {
  return new Promise<{ exit: number | null; stdout: string; stderr: string }>((resolve, reject) => {
    const child = spawn(process.execPath, ["--conditions=react-server", "--import", "tsx", "scripts/media-migrate.ts", ...arguments_], {
      env: { ...env, ...options }, stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("error", reject);
    child.on("close", (exit) => resolve({ stdout, stderr, exit }));
  });
}

test("S3 fixture: initialization, concurrent edits, processing and resumable migration", { timeout: 150_000 }, async () => {
  const fixture = await mediaFixture({ appOrigin: "http://localhost:3167" });
  Object.assign(process.env, fixture.env);
  try {
    await Promise.all([ensureManifest(), ensureManifest()]);
    const results = await Promise.allSettled(["One", "Two"].map((title) => editLibrary(0, {
      type: "folder-save", value: { title, parentId: null },
    })));
    assert.equal(results.filter((item) => item.status === "fulfilled").length, 1);
    assert.equal(Object.keys((await readManifest())!.manifest.folders).length, 1);
    const operationId = randomUUID();
    const photoId = randomUUID();
    const retiredKey = `public/images/${photoId}/${randomUUID()}.webp`;
    const stagedKey = `staging/uploads/${photoId}/${operationId}.upload`;
    const payload = Buffer.from("fixture image");
    const retired = fixture.write(retiredKey, payload, "image/webp", {});
    fixture.write(stagedKey, payload, "image/webp", {});
    const stagedReplay = fixture.write(stagedKey, payload, "image/webp", {});
    await updateManifest((manifest) => {
      manifest.operations[operationId] = {
        id: operationId, kind: "change", phase: "committed", change: { action: "unpublish", photoIds: [photoId], confirm: true },
        publications: {}, cleanup: [retiredKey, stagedKey], refresh: false, createdAt: manifest.updatedAt, updatedAt: manifest.updatedAt,
      };
    });
    fixture.failures.invalidation = true;
    assert.deepEqual(await runOperation(operationId, () => {}), { pending: true });
    assert.equal(fixture.current(stagedKey)?.version, stagedReplay.version);
    assert.deepEqual(fixture.deletes, [retiredKey]);
    const restored = fixture.write(retiredKey, payload, "image/webp", {});
    assert.equal(restored.tag, retired.tag);
    assert.notEqual(restored.version, retired.version);
    assert.deepEqual(await runOperation(operationId, () => {}), { pending: true });
    assert.equal(fixture.current(retiredKey)?.version, restored.version);
    assert.deepEqual(fixture.deletes, [retiredKey]);
    fixture.failures.invalidation = false;
    fixture.write(retiredKey, Buffer.alloc(0), "", {}, true);
    assert.deepEqual(await runOperation(operationId, () => {}), { pending: false });
    assert.equal(fixture.invalidations.length, 1);
    const input = await readFile(filename);
    const signal = AbortSignal.timeout(30_000);
    const revision = randomUUID();
    const result = await processImage(input, "image/jpeg", "cupra.jpg", revision, signal);
    assert.equal(Math.max(result.asset.width, result.asset.height), 3200);
    assert.equal((await sharp(result.master).metadata()).exif, undefined);
    await assert.rejects(processImage(input, "image/png", "cupra.png", revision, signal), /JPEG, PNG or WebP/);
    await assert.rejects(processImage(input.subarray(0, 1000), "image/jpeg", "bad.jpg", revision, signal), /corrupt|unsupported/);
    const tooLarge = await sharp({ create: { width: 7500, height: 7000, channels: 3, background: "#151515" } }).png().toBuffer();
    await assert.rejects(processImage(tooLarge, "image/png", "large.png", revision, signal), /size limit|pixel limit/);

    const largest = await sharp({ create: { width: 10_000, height: 5000, channels: 3, background: "#232323" } }).png().toBuffer();
    const start = performance.now();
    const baseline = process.resourceUsage().maxRSS;
    const upperLimit = await processImage(largest, "image/png", "50mp.png", revision, AbortSignal.timeout(45_000));
    assert.equal(upperLimit.asset.width, 3200);
    console.log(`50 MP synthetic PNG processed in ${Math.round(performance.now() - start)} ms, process peak RSS ${Math.round(process.resourceUsage().maxRSS / 1024)} MB (baseline peak ${Math.round(baseline / 1024)} MB)`);
  } finally {
    await fixture.close();
  }

  const migration = await mediaFixture({ appOrigin: "http://localhost:3167" });
  try {
    const dryRun = await migrate(["--dry-run"], migration.env);
    assert.equal(dryRun.exit, 0, dryRun.stderr);
    const inventory = JSON.parse(dryRun.stdout);
    assert.equal(inventory.distinct, 15);
    assert.equal(inventory.assignments.selectedWork.length, 10);
    assert.equal(inventory.assignments.signatureGallery, "Car-Meet-Prilep");
    assert.equal(inventory.assignments.automotive, "/albums/Car-Meet-Prilep/cupra_1.jpg");
    assert.equal(inventory.assignments.about, "/about-me-selica.jpg");
    assert.equal(inventory.lightboxMetadata["/albums/Localy-Hated/carmeet_11-1-1024x768.jpg"]?.camera, "Sony A7R V");
    assert.equal(migration.writes.length, 0);
    const args = ["--apply", "--expected-bucket", migration.bucket];
    migration.failures.oneOriginal = true;
    const interrupted = await migrate(args, migration.env);
    assert.equal(interrupted.exit, 1);
    assert.deepEqual(Object.values(validateManifest(migration.manifest(0)).operations).map((operation) =>
      [operation.kind, operation.phase]), [["migration", "prepared"]]);
    assert.equal(Object.values(migration.manifest().operations)[0] && Object.values(migration.manifest().photos).length, 0);
    migration.failures.oneOriginal = false;
    const initial = await migrate(args, migration.env);
    assert.equal(initial.exit, 0, initial.stderr);
    assert.equal(JSON.parse(initial.stdout).status, "imported");
    const stored = validateManifest(migration.manifest());
    assert.equal(Object.keys(stored.photos).length, 15);
    assert.equal(stored.assignments.selectedWork.length, 10);
    assert.equal(stored.assignments.portfolio.length, 2);
    assert.equal(migration.keys().filter((key) => key.startsWith("public/images/")).length, 15);
    const rerun = await migrate(args, migration.env);
    assert.equal(rerun.exit, 0, rerun.stderr);
    assert.equal(JSON.parse(rerun.stdout).status, "already-imported");
    assert.equal(migration.keys().filter((key) => key.startsWith("public/images/")).length, 15);
    assert.equal(migration.manifest().revision, stored.revision);
  } finally {
    await migration.close();
  }
});
