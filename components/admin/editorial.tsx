"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { FolderOpen, Image as ImageIcon, Plus } from "lucide-react";
import type { LibraryData } from "@/lib/media/admin-data";
import type { Assignments, Gallery, Photo } from "@/lib/media/schema";
import { studioPost, useStudioData } from "./client";
import { Feedback, OrderedList, queryId, Thumbnail, usePhotoLabels, type Manage } from "./shared";
import { CategoryManager } from "./categories";
import { PhotoPicker } from "./photo-picker";

function GalleryEdit({ data, gallery, manage, save, setEditing }: {
  data: LibraryData; gallery?: Gallery; manage: Manage; save: (id: string | undefined) => void; setEditing: (value: boolean) => void;
}) {
  const [photos, setPhotos] = useState(gallery?.photos ?? []);
  const [coverId, setCover] = useState(gallery?.coverId ?? "");
  const [state, setState] = useState<Gallery["state"]>(gallery?.state ?? "draft");
  const [categoryIds, setCategoryIds] = useState(gallery?.categoryIds ?? []);
  const [deleting, setDeleting] = useState(false);
  const [fieldsChanged, setFieldsChanged] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const labels = usePhotoLabels(photos);
  const dirty = !gallery || JSON.stringify([...categoryIds].sort()) !== JSON.stringify([...gallery.categoryIds].sort()) || fieldsChanged || state !== gallery.state || coverId !== (gallery.coverId ?? "") ||
    photos.length !== gallery.photos.length || photos.some((id, index) => id !== gallery.photos[index]);
  useEffect(() => {
    setEditing(dirty || deleting);
    return () => setEditing(false);
  }, [dirty, deleting, setEditing]);

  function trackFields(event: FormEvent<HTMLFormElement>) {
    if (!gallery) return;
    const fields = new FormData(event.currentTarget);
    setFieldsChanged(fields.get("title") !== gallery.title || fields.get("description") !== gallery.description ||
      fields.has("featured") !== gallery.featured || fields.get("visibility") !== gallery.visibility);
  }

  function discard() {
    if (!gallery) return save(undefined);
    form.current?.reset();
    setFieldsChanged(false);
    setPhotos(gallery.photos);
    setCover(gallery.coverId ?? "");
    setState(gallery.state);
    setCategoryIds(gallery.categoryIds);
  }
  const update = (images: string[]) => {
    setPhotos(images);
    if (!images.includes(coverId)) setCover(images[0] ?? "");
  };

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dirty) return;
    const fields = new FormData(event.currentTarget);
    const result = await manage(() => studioPost<{ id: string }>("edit", {
      revision: data.revision,
      edit: { type: "gallery-save", id: gallery?.id, value: {
        kind: gallery?.kind ?? fields.get("kind"), slug: gallery?.slug ?? fields.get("slug"),
        title: fields.get("title"), description: fields.get("description"), featured: fields.has("featured"),
        visibility: fields.get("visibility"), state, tags: gallery?.tags ?? [], categoryIds, photos, coverId: coverId || null,
      } },
    }), "Gallery saved.");
    if (result) save(result.id);
  }

  return <div className="studio-panel studio-stack">
    <h2>{gallery ? gallery.title : "New gallery"}</h2>
    {!deleting && <form ref={form} className="studio-stack" onSubmit={submit} onChange={trackFields}>
      <div className="studio-field-grid">
        <label>Title<input name="title" defaultValue={gallery?.title} maxLength={120} required /></label>
        <label>URL slug<input name="slug" defaultValue={gallery?.slug} readOnly={Boolean(gallery)} pattern="[A-Za-z0-9]+([_\-][A-Za-z0-9]+)*" maxLength={100} required /></label>
        <label>Route<select name="kind" defaultValue={gallery?.kind ?? "albums"} disabled={Boolean(gallery)}><option value="albums">Albums</option><option value="events">Events</option></select></label>
        <label>Visibility<select name="visibility" defaultValue={gallery?.visibility ?? "listed"}><option value="listed">Listed</option><option value="unlisted">Unlisted · direct link only</option></select></label>
        <label>Status<select value={state} onChange={(event) => setState(event.target.value as Gallery["state"])}><option value="draft">Draft</option><option value="published">Published</option></select></label>

      </div>
      <fieldset className="studio-stack">
        <legend>Categories</legend>
        {data.categories.length === 0 && <p className="studio-muted">No categories yet. Save or discard your changes, then use Manage categories.</p>}
        {data.categories.map((category) => <label className="studio-check" key={category.id}>
          <input type="checkbox" checked={categoryIds.includes(category.id)} onChange={(event) => setCategoryIds(event.target.checked ? [...categoryIds, category.id] : categoryIds.filter((id) => id !== category.id))} />{category.name}
        </label>)}
      </fieldset>
      <label>Description<textarea name="description" rows={3} maxLength={2000} defaultValue={gallery?.description} /></label>
      <label className="studio-check"><input name="featured" type="checkbox" defaultChecked={gallery?.featured} /> Featured gallery</label>
      <section className="studio-stack studio-separator" aria-label="Gallery photographs">
        <h3>Photographs</h3>
        <PhotoPicker label="Add photographs" published={state === "published"} selected={photos} pick={(id) => update([...photos, id])} multiple />
        {photos.length > 0 && <>
          <OrderedList ids={photos} label="Gallery order" onChange={update} render={(id) => <PhotoRow id={id} title={labels[id]} />} />
          <label>Cover photograph<select value={coverId} onChange={(event) => setCover(event.target.value)} required={state === "published"}>
            <option value="">Choose cover</option>{photos.map((id, index) => <option key={id} value={id}>{labels[id] || `Photograph ${index + 1}`}</option>)}
          </select></label>
        </>}
      </section>
      <div className="studio-row studio-wrap">
        {dirty && <>
          <button type="submit" className="studio-primary">Save gallery</button>
          <button type="button" onClick={discard}>Discard</button>
        </>}
        {!dirty && gallery?.state === "published" && <a className="studio-button" href={`/${gallery.kind}/${gallery.slug}`} target="_blank" rel="noreferrer">View gallery</a>}
      </div>
    </form>}
    {gallery?.state === "draft" && !dirty && <div className="studio-row studio-wrap">
      {deleting && <button type="button" onClick={() => setDeleting(false)}>Cancel</button>}
      <button type="button" className="studio-danger" onClick={async () => {
        if (!deleting) return setDeleting(true);
        const result = await manage(() => studioPost("edit", { revision: data.revision, edit: { type: "gallery-delete", id: gallery.id } }), "Gallery deleted.");
        if (result) save(undefined);
      }}>{deleting ? "Confirm gallery deletion" : "Delete gallery"}</button>
    </div>}
  </div>;
}

export function Galleries({ counter, manage }: { counter: number; manage: Manage }) {
  const { data, busy, error } = useStudioData<LibraryData>("library", counter);
  const [editing, setEditing] = useState(false);
  const [id, setId] = useState<string | undefined>(() => {
    if (typeof window === "undefined") return undefined;
    const query = new URLSearchParams(location.search);
    return query.has("create") ? "" : queryId(query.get("gallery"));
  });
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const current = data?.galleries.find((gallery) => gallery.id === id);
  return <>
    <Feedback busy={busy} error={error} />
    {data && !error && <div className="studio-editor-layout">
      <aside className="studio-stack" aria-label="Galleries" ref={(element) => { if (element) element.inert = editing; }}>
        <button type="button" onClick={() => setCategoriesOpen(true)}>Manage categories</button>
        <button className="studio-primary" onClick={() => setId("")}><Plus size={17} /> New gallery</button>
        {data.galleries.length === 0 && <p className="studio-muted">Your galleries will appear here.</p>}
        {data.galleries.map((gallery) => <button className="studio-gallery-button" key={gallery.id} aria-pressed={id === gallery.id} onClick={() => setId(gallery.id)}>
          {gallery.coverId ? <AssignedThumbnail id={gallery.coverId} /> : <FolderOpen size={22} />}
          <span><strong>{gallery.title}</strong><small>{gallery.photos.length} photos · {gallery.state}{gallery.featured ? " · Featured" : ""}</small></span>
        </button>)}
      </aside>
      {id === undefined ? <div className="studio-empty"><ImageIcon size={28} /><h2>Choose a gallery</h2><p>Select a gallery or create a collection.</p></div> :
        <GalleryEdit key={`${id}:${current?.updatedAt}`} data={data} gallery={current} manage={manage} save={setId} setEditing={setEditing} />}
    </div>}
    {categoriesOpen && data && <CategoryManager data={data} manage={manage} close={() => setCategoriesOpen(false)} />}
  </>;
}

function AssignedThumbnail({ id }: { id: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img alt="" src={`/api/admin/photo/${id}/thumbnail`} loading="lazy" decoding="async" referrerPolicy="no-referrer" />
  );
}

function PhotoRow({ id, title }: { id: string; title?: string }) {
  return <span className="studio-photo-row"><AssignedThumbnail id={id} />{title || "Photograph"}</span>;
}

function PhotoAssignment({ label, id, required, change }: {
  label: string; id: string | null; required?: boolean; change: (id: string | null) => void;
}) {
  const { data } = useStudioData<Photo>(id ? `photo/${id}` : null);
  const photo = data?.id === id ? data : undefined;
  return <section className="studio-panel studio-stack">
    <h2>{label}</h2>
    {photo ? <><div className="studio-assignment-preview"><Thumbnail photo={photo} /></div><p>{photo.title}</p></> :
      <p className="studio-muted">{id ? "Loading assigned photograph…" : "No photograph assigned."}</p>}
    <div className="studio-row studio-wrap"><PhotoPicker label={id ? "Replace photograph" : "Choose photograph"} published selected={id ? [id] : []} pick={change} />
      {id && !required && <button onClick={() => change(null)}>Remove</button>}
    </div>
  </section>;
}

function GalleryOrder({ title, ids, galleries, change }: {
  title: string; ids: string[]; galleries: Gallery[]; change: (ids: string[]) => void;
}) {
  return <section className="studio-panel studio-stack">
    <h2>{title}</h2>
    <OrderedList ids={ids} label={title} onChange={change} render={(id) => {
      const current = galleries.find((gallery) => gallery.id === id);
      return <span className="studio-photo-row">
        {current?.coverId && <AssignedThumbnail id={current.coverId} />}{current?.title ?? "Gallery"}{current?.state === "draft" && " · Draft"}
      </span>;
    }} />
    <label>Add gallery<select value="" onChange={(event) => { if (event.target.value) change([...ids, event.target.value]); }}>
      <option value="">Choose gallery</option>
      {galleries.filter((gallery) => !ids.includes(gallery.id)).map((gallery) => <option key={gallery.id} value={gallery.id}>{gallery.title}</option>)}
    </select></label>
  </section>;
}

function WebsiteForm({ data, manage }: { data: LibraryData; manage: Manage }) {
  const [value, setValue] = useState(data.assignments);
  const [revision, setRevision] = useState(data.revision);
  const labels = usePhotoLabels(value.selectedWork);
  const update = <T extends keyof Assignments>(key: T, next: Assignments[T]) => setValue((old) => ({ ...old, [key]: next }));
  const signature = data.galleries.find((gallery) => gallery.id === value.signatureGalleryId);
  const dirty = JSON.stringify(data.assignments) !== JSON.stringify(value);
  const discard = () => { setValue(data.assignments); setRevision(data.revision); };
  return <div className="studio-stack">
    {dirty && <div className="studio-row studio-wrap">
      <button className="studio-primary" onClick={async () => {
        const result = await manage(() => studioPost<{ revision: number }>("edit", { revision, edit: { type: "website-save", value } }), "Website assignments saved.");
        if (result) setRevision(result.revision);
      }}>Save website assignments</button>
      <button type="button" onClick={discard}>Discard</button>
    </div>}
    {!dirty && revision !== data.revision && <button onClick={discard}>Reload current assignments</button>}
    <div className="studio-website-grid">
      <section className="studio-panel studio-stack studio-two-columns">
        <h2>Selected Work</h2>
        {value.selectedWork.length === 0 && <p className="studio-muted">No photographs assigned.</p>}
        <OrderedList ids={value.selectedWork} label="Selected Work order" render={(id) => <PhotoRow id={id} title={labels[id]} />} onChange={(ids) => update("selectedWork", ids)} />
        <PhotoPicker label="Add photographs" published selected={value.selectedWork} pick={(id) => update("selectedWork", [...value.selectedWork, id])} multiple />
      </section>
      <section className="studio-panel studio-stack">
        <h2>Signature Project</h2>
        {signature?.coverId ? <div className="studio-assignment-preview"><AssignedThumbnail id={signature.coverId} /></div> : <p className="studio-muted">No gallery assigned.</p>}
        <label>Gallery<select aria-label="Signature gallery" value={value.signatureGalleryId ?? ""} onChange={(event) => update("signatureGalleryId", event.target.value || null)}>
          <option value="">No gallery</option>
          {data.galleries.filter((gallery) => gallery.state === "published" && gallery.visibility === "listed" && gallery.coverId).map((gallery) => <option key={gallery.id} value={gallery.id}>{gallery.title}</option>)}
        </select></label>
      </section>
      <PhotoAssignment label="Automotive tile" id={value.automotivePhotoId} change={(id) => update("automotivePhotoId", id)} />
      <PhotoAssignment label="About portrait · Home and About" id={value.aboutPhotoId} required={Boolean(data.assignments.aboutPhotoId)} change={(id) => update("aboutPhotoId", id)} />
      <GalleryOrder title="Portfolio order" ids={value.portfolio} galleries={data.galleries} change={(ids) => update("portfolio", ids)} />
      <GalleryOrder title="Albums order" ids={value.albums} galleries={data.galleries.filter((gallery) => gallery.kind === "albums")} change={(ids) => update("albums", ids)} />
    </div>
  </div>;
}

export function Website({ counter, manage }: { counter: number; manage: Manage }) {
  const { data, busy, error } = useStudioData<LibraryData>("library", counter);
  return <>
    <Feedback busy={busy} error={error} />
    {data && !error && <WebsiteForm data={data} manage={manage} />}
  </>;
}
