import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { applyEdit, editInput, editLibrary } from "../lib/media/edits";
import { newManifest } from "../lib/media/schema";
import { ensureManifest, readManifest, validateManifest } from "../lib/media/manifest";
import { publicProjection } from "../lib/media/projection";
import { mediaFixture } from "./media-fixture";

const now = "2026-12-05T00:00:00.000Z";
function setup() {
  const manifest = newManifest(now);
  const categoryId = randomUUID();
  applyEdit(manifest, editInput.parse({ type: "category-save", value: { name: "Automotive" } }), categoryId, now);
  const galleryId = randomUUID();
  const gallery = { kind: "albums", slug: "Test", title: "Test", description: "", state: "published", visibility: "listed", featured: false, tags: ["old-keyword"], categoryIds: [categoryId], photos: [], coverId: null };
  applyEdit(manifest, editInput.parse({ type: "gallery-save", value: gallery }), galleryId, now);
  return { manifest, categoryId, galleryId, gallery };
}

test("old manifests load with empty categories without importing tags or changing publication", () => {
  const { manifest, galleryId } = setup();
  const legacy = JSON.parse(JSON.stringify(manifest));
  delete legacy.categories;
  delete legacy.galleries[galleryId].categoryIds;
  const result = validateManifest(legacy);
  assert.deepEqual(result.categories, {});
  assert.deepEqual(result.galleries[galleryId].categoryIds, []);
  assert.equal(result.galleries[galleryId].state, "published");
  assert.deepEqual(result.galleries[galleryId].tags, ["old-keyword"]);
  assert.deepEqual(publicProjection(result, "https://cdn.example.com").portfolio[0].categories, []);
});

test("category names are trimmed and unique; renaming preserves slug and assignments", () => {
  const { manifest, categoryId, galleryId } = setup();
  assert.throws(() => editInput.parse({ type: "category-save", value: { name: " " } }));
  assert.throws(() => applyEdit(manifest, editInput.parse({ type: "category-save", value: { name: " automotive " } }), randomUUID(), now), /already uses/);
  applyEdit(manifest, editInput.parse({ type: "category-save", id: categoryId, value: { name: "  Cars & Motion  " } }), randomUUID(), now);
  assert.deepEqual(manifest.categories[categoryId], { id: categoryId, name: "Cars & Motion", slug: "automotive" });
  assert.deepEqual(manifest.galleries[galleryId].categoryIds, [categoryId]);
  assert.equal(publicProjection(validateManifest(manifest), "https://cdn.example.com").portfolio[0].categories[0].name, "Cars & Motion");
});

test("category slugs handle collisions, reserved names, and non-Latin names", () => {
  const manifest = newManifest(now);
  for (const name of ["Cars!", "Cars?", "All", "Сватби"]) applyEdit(manifest, editInput.parse({ type: "category-save", value: { name } }), randomUUID(), now);
  assert.deepEqual(Object.values(manifest.categories).map(({ slug }) => slug), ["cars", "cars-2", "all-2", "category"]);
  validateManifest(manifest);
});

test("multiple categories, clearing, and deletion keep public galleries and legacy tags intact", () => {
  const { manifest, categoryId, galleryId, gallery } = setup();
  const secondId = randomUUID();
  applyEdit(manifest, editInput.parse({ type: "category-save", value: { name: "Events" } }), secondId, now);
  applyEdit(manifest, editInput.parse({ type: "gallery-save", id: galleryId, value: { ...gallery, categoryIds: [categoryId, secondId] } }), randomUUID(), now);
  assert.equal(publicProjection(validateManifest(manifest), "https://cdn.example.com").portfolio[0].categories.length, 2);
  assert.equal(applyEdit(manifest, { type: "category-delete", id: categoryId }, randomUUID(), now).refresh, true);
  assert.deepEqual(manifest.galleries[galleryId].categoryIds, [secondId]);
  assert.deepEqual(manifest.galleries[galleryId].tags, ["old-keyword"]);
  assert.equal(manifest.galleries[galleryId].state, "published");
  applyEdit(manifest, editInput.parse({ type: "gallery-save", id: galleryId, value: { ...gallery, categoryIds: [] } }), randomUUID(), now);
  assert.deepEqual(publicProjection(validateManifest(manifest), "https://cdn.example.com").portfolio[0].categories, []);
});

test("invalid and duplicate category references are rejected; private galleries stay out of public indexes", () => {
  const { manifest, categoryId, galleryId } = setup();
  manifest.galleries[galleryId].categoryIds = [categoryId, categoryId];
  assert.throws(() => validateManifest(manifest), /categories/);
  manifest.galleries[galleryId].categoryIds = [randomUUID()];
  assert.throws(() => validateManifest(manifest), /categories/);
  manifest.galleries[galleryId].categoryIds = [categoryId];
  manifest.galleries[galleryId].visibility = "unlisted";
  assert.deepEqual(publicProjection(validateManifest(manifest), "https://cdn.example.com").portfolio, []);
  manifest.galleries[galleryId].state = "draft";
  assert.deepEqual(publicProjection(validateManifest(manifest), "https://cdn.example.com").galleries, []);
});

test("category edits persist atomically and reject stale revisions and unknown references", async () => {
  const original = { ...process.env };
  const fixture = await mediaFixture({ appOrigin: "http://localhost:3167" });
  Object.assign(process.env, fixture.env);
  try {
    await ensureManifest();
    const saved = await editLibrary(0, editInput.parse({ type: "category-save", value: { name: "Automotive" } }));
    assert.equal(saved.refresh, true);
    assert.equal((await readManifest())?.manifest.categories[saved.id!].slug, "automotive");
    await assert.rejects(editLibrary(0, { type: "category-delete", id: saved.id! }), /changed|Refresh/i);
    const { gallery } = setup();
    await assert.rejects(editLibrary(saved.revision, editInput.parse({ type: "gallery-save", value: gallery })), /categories/);
    assert.equal((await readManifest())?.manifest.revision, saved.revision);
    await editLibrary(saved.revision, { type: "category-delete", id: saved.id! });
    assert.deepEqual((await readManifest())?.manifest.categories, {});
  } finally {
    for (const key of Object.keys(process.env)) if (!(key in original)) delete process.env[key];
    Object.assign(process.env, original);
    await fixture.close();
  }
});
