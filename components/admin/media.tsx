"use client";

import { useContext, useRef, useState, type FormEvent } from "react";
import { CheckSquare, Folder, FolderPlus, Grid2X2, Image as ImageIcon, List, Search, X, ZoomIn } from "lucide-react";
import type { LibraryData } from "@/lib/media/admin-data";
import { MAX_PHOTO_CHANGE_BATCH, MAX_PHOTO_MOVE_BATCH } from "@/lib/media/limits";
import type { Photo } from "@/lib/media/schema";
import { bytes, date, studioGet, studioPost, useStudioData } from "./client";
import { Feedback, Overlay, queryId, ResponsiveDetails, StudioNotice, Thumbnail, type Manage } from "./shared";
import { UploadPanel } from "./uploads";
import { PhotoPicker } from "./photo-picker";

type FolderItem = LibraryData["folders"][number];
type Action = "publish" | "unpublish" | "archive" | "restore" | "delete";
type Filter = { q: string; folder: string; gallery: string; state: string; orientation: string; since: string; sort: string; page: string };
const initialFilters = { q: "", folder: "all", gallery: "", state: "", orientation: "", since: "", sort: "recent", page: "1" };
const stateLabels = { draft: "Draft", published: "Published", archived: "Archived" };

function folderName(folder: FolderItem, folders: FolderItem[]) {
  const path = [folder.title];
  for (let parent = folders.find((item) => item.id === folder.parentId); parent; parent = folders.find((item) => item.id === parent?.parentId)) {
    path.unshift(parent.title);
  }
  return path.join(" / ");
}

export function FolderOptions({ folders, exclude }: { folders: FolderItem[]; exclude?: string }) {
  const choices = folders.filter((folder) => {
    for (let item: FolderItem | undefined = folder; item; item = folders.find((parent) => parent.id === item?.parentId)) {
      if (item.id === exclude) return false;
    }
    return true;
  });
  return choices.map((folder) => ({ id: folder.id, name: folderName(folder, folders) }))
    .sort((a, b) => a.name.localeCompare(b.name)).map((folder) => <option key={folder.id} value={folder.id}>{folder.name}</option>);
}

function FolderEditor({ data, current, parent, manage, close }: {
  data: LibraryData; current: FolderItem | null; parent: string | null; manage: Manage; close: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const [baseRevision] = useState(data.revision);
  const [title, setTitle] = useState(current?.title ?? "");
  const [parentId, setParentId] = useState(current ? current.parentId : parent);
  const dirty = !current || title !== current.title || parentId !== current.parentId;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dirty) return;
    const result = await manage(() => studioPost("edit", { revision: baseRevision, edit: {
      type: "folder-save", id: current?.id, value: { title, parentId },
    } }), current ? "Folder saved." : "Folder created.");
    if (result) close();
  }
  return <Overlay title={current ? "Edit folder" : "New folder"} close={dirty ? undefined : close}>
    {!confirm && <form className="studio-stack" onSubmit={submit}>
      <label>Name <input name="title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} required /></label>
      <label>Parent folder<select name="parent" value={parentId ?? ""} onChange={(event) => setParentId(event.target.value || null)}>
        <option value="">Library root</option>
        <FolderOptions folders={data.folders} exclude={current?.id} />
      </select></label>
      {dirty && <div className="studio-row studio-wrap">
        <button className="studio-primary" type="submit">Save folder</button>
        <button type="button" onClick={() => {
          if (!current) close();
          else { setTitle(current.title); setParentId(current.parentId); }
        }}>Discard</button>
      </div>}
    </form>}
    {current && !dirty && <div className="studio-stack">
      {confirm && <p>Delete this empty folder?</p>}
      <div className="studio-row studio-wrap">
        {confirm && <button type="button" onClick={() => setConfirm(false)}>Cancel</button>}
        <button className="studio-danger" type="button" onClick={async () => {
          if (!confirm) return setConfirm(true);
          const result = await manage(() => studioPost("edit", { revision: baseRevision, edit: { type: "folder-delete", id: current.id } }), "Folder deleted.");
          if (result) close();
        }}>{confirm ? "Confirm folder deletion" : "Delete folder"}</button>
      </div>
    </div>}
  </Overlay>;
}

function ActionDialog({ action, ids, data, manage, refresh, close, done }: {
  action: Action; ids: string[]; data: LibraryData; manage: Manage; refresh: () => void; close: () => void; done: () => void;
}) {
  const [replacement, setReplacement] = useState("");
  const [batches] = useState(() => Array.from({ length: Math.ceil(ids.length / MAX_PHOTO_CHANGE_BATCH) }, (_, index) => ({
    photoIds: ids.slice(index * MAX_PHOTO_CHANGE_BATCH, (index + 1) * MAX_PHOTO_CHANGE_BATCH),
    operationId: crypto.randomUUID(),
  })));
  const [baseRevision] = useState(data.revision);
  const [submitting, setSubmitting] = useState(false);
  const [completed, setCompleted] = useState(0);
  const retried = useRef(false);
  const selected = new Set(ids);
  const destructive = action === "delete" || action === "unpublish" || action === "archive";
  const about = destructive && data.assignments.aboutPhotoId && selected.has(data.assignments.aboutPhotoId);
  const sections = [
    data.assignments.selectedWork.some((id) => selected.has(id)) ? "Selected Work" : "",
    data.assignments.automotivePhotoId && selected.has(data.assignments.automotivePhotoId) ? "Automotive tile" : "",
    about ? "About portrait" : "",
  ].filter(Boolean);
  const galleries = data.galleries.filter((gallery) => (gallery.state === "published" || action === "delete") &&
    gallery.photos.some((id) => selected.has(id)));
  const signature = galleries.find((gallery) => gallery.id === data.assignments.signatureGalleryId);
  if (signature?.coverId && selected.has(signature.coverId)) sections.push("Signature Project");
  const label = actionLabel(action);

  async function submit() {
    setSubmitting(true);
    const result = await manage(async () => {
      let pending = false;
      for (let index = completed; index < batches.length; index += 1) {
        const { operationId, photoIds } = batches[index];
        const revision = action === "publish" && (index > 0 || retried.current) ?
          (await studioGet<Pick<LibraryData, "revision">>("library")).revision : baseRevision;
        const result = await studioPost<{ pending: boolean }>("change", {
          revision, operationId,
          change: { action, photoIds, aboutReplacementId: replacement || undefined, confirm: destructive },
        });
        pending ||= result.pending;
        setCompleted(index + 1);
      }
      return { pending };
    }, (result) => result.pending ? "The change was saved. Cleanup is pending in Settings." :
      action === "publish" ? `${ids.length} ${ids.length === 1 ? "photograph" : "photographs"} published.` : "Photograph status updated.");
    setSubmitting(false);
    if (result) done();
    else {
      retried.current = true;
      refresh();
    }
  }

  return <Overlay title={`${label} ${ids.length === 1 ? "photograph" : `${ids.length} photographs`}`} close={submitting ? undefined : close}>
    <div className="studio-stack">
      {action === "publish" && <p>Publish optimized copies to the website.</p>}
      {action === "restore" && <p>Move the photographs back to drafts.</p>}
      {destructive && sections.length > 0 && <p>Website sections affected: {sections.join(", ")}.</p>}
      {destructive && galleries.length > 0 && <p>Galleries affected: {galleries.map((gallery) => gallery.title).join(", ")}. A removed cover is replaced by the first remaining photograph.</p>}
      {action === "delete" && <p>Remove the selected records and current stored copies.</p>}
      {about && !submitting && <>
        <p>Choose a published replacement for the shared About portrait.</p>
        <PhotoPicker label="Choose About portrait" published selected={ids} pick={setReplacement} />
        {replacement && <p role="status">Replacement selected.</p>}
      </>}
      {submitting && <p role="status">{action === "publish" && batches.length > 1 ?
        `${Math.min(completed * MAX_PHOTO_CHANGE_BATCH, ids.length)} of ${ids.length} photographs published…` : "Updating photographs…"}</p>}
      {!submitting && completed > 0 && completed < batches.length && <p role="status">{completed * MAX_PHOTO_CHANGE_BATCH} of {ids.length} photographs published.</p>}
      {!submitting && <div className="studio-row studio-wrap">
        <button type="button" onClick={close}>Cancel</button>
        {(!about || replacement) && <button type="button" className={action === "delete" ? "studio-danger" : "studio-primary"}
          onClick={() => void submit()}>{label}</button>}
      </div>}
    </div>
  </Overlay>;
}

function actionLabel(action: Action) {
  return action.charAt(0).toUpperCase() + action.slice(1);
}

type PhotoFields = Pick<Photo, "title" | "alt" | "description" | "folderId" | "focal">;

function PhotoDetails({ photo, data, close, action, manage, refresh, setEditing }: {
  photo: Photo; data: LibraryData; close: () => void; action: (type: Action) => void; manage: Manage; refresh: (id: string) => void;
  setEditing: (value: boolean) => void;
}) {
  const [full, setFull] = useState(false);
  const [draft, setDraft] = useState<{ fields: PhotoFields; updatedAt: string }>();
  const [saving, setSaving] = useState(false);
  const notice = useContext(StudioNotice);
  const saved = { title: photo.title, alt: photo.alt, description: photo.description, folderId: photo.folderId, focal: photo.focal };
  const { title, alt, description, folderId, focal } = draft?.fields ?? saved;
  const galleries = data.galleries.filter((gallery) => gallery.photos.includes(photo.id));
  function discard() {
    setDraft(undefined);
    setEditing(false);
  }
  function update(patch: Partial<PhotoFields>) {
    const fields = { ...(draft?.fields ?? saved), ...patch };
    if (JSON.stringify(fields) === JSON.stringify(saved)) discard();
    else {
      setDraft({ fields, updatedAt: draft?.updatedAt ?? photo.updatedAt });
      setEditing(true);
    }
  }
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft || saving) return;
    setSaving(true);
    const result = await manage(() => studioPost("edit", { revision: data.revision, edit: {
      type: "photo-save", id: photo.id, updatedAt: draft.updatedAt, value: draft.fields,
    } }), "Photograph details saved.");
    setSaving(false);
    if (result) discard();
  };

  return <ResponsiveDetails close={() => { if (!draft) close(); }}><aside className="studio-photo-details" aria-label="Photograph details">
    <div className="studio-row studio-between"><h2>Photograph details</h2>{!draft && <button aria-label="Close photograph details" onClick={close}><X size={18} /></button>}</div>
    {draft ? <div className="studio-large-preview"><Thumbnail photo={photo} full /></div> :
      <button className="studio-large-preview" aria-label="View full-screen preview" onClick={() => setFull(true)}>
        <Thumbnail photo={photo} full /><span><ZoomIn size={17} /> Full screen</span>
      </button>}
    {full && <Overlay title={photo.title} close={() => setFull(false)}><Thumbnail photo={photo} full className="studio-full-image" /></Overlay>}
    <div className="studio-row studio-wrap"><span className="studio-state" data-state={photo.state}>{stateLabels[photo.state]}</span><span className="studio-muted">{date(photo.uploadedAt)}</span></div>
    <dl className="studio-metadata">
      <div><dt>Original</dt><dd>{photo.asset.inputWidth} × {photo.asset.inputHeight} · {bytes(photo.asset.originalBytes)}</dd></div>
      <div><dt>Optimized</dt><dd>{photo.asset.width} × {photo.asset.height} · {bytes(photo.asset.masterBytes)}</dd></div>
      <div><dt>Galleries</dt><dd>{galleries.map((gallery) => gallery.title).join(", ") || "Unassigned"}</dd></div>
    </dl>
    <form className="studio-stack" onSubmit={save}>
      <fieldset className="studio-stack studio-photo-fields" disabled={saving}>
        <label>Title<input name="title" value={title} onChange={(event) => update({ title: event.target.value })} maxLength={120} required /></label>
        <label>Alternative text (optional)<input name="alt" value={alt} onChange={(event) => update({ alt: event.target.value })} maxLength={250} /></label>
        <label>Description<textarea name="description" rows={3} maxLength={2000} value={description} onChange={(event) => update({ description: event.target.value })} /></label>
        <label>Folder<select name="folder" value={folderId ?? ""} onChange={(event) => update({ folderId: event.target.value || null })}>
          <option value="">Library root</option><FolderOptions folders={data.folders} />
        </select></label>
        <label className="studio-check"><input type="checkbox" checked={Boolean(focal)} onChange={(event) => update({ focal: event.target.checked ? { x: 50, y: 50 } : null })} /> Custom focal point</label>
        {focal && <div className="studio-stack">
          <div className="studio-focal-preview" style={{ "--focal-x": `${focal.x}%`, "--focal-y": `${focal.y}%` } as React.CSSProperties}><Thumbnail photo={photo} /></div>
          <label>Horizontal position ({focal.x}%)<input type="range" min="0" max="100" value={focal.x} onChange={(event) => update({ focal: { ...focal, x: +event.target.value } })} /></label>
          <label>Vertical position ({focal.y}%)<input type="range" min="0" max="100" value={focal.y} onChange={(event) => update({ focal: { ...focal, y: +event.target.value } })} /></label>
        </div>}
      </fieldset>
      {draft && notice && <p className="studio-error studio-photo-edit-error" role="alert">{notice}</p>}
      {saving ? <p role="status">Saving details…</p> : draft && <div className="studio-row studio-wrap">
        <button type="submit" className="studio-primary">Save details</button>
        <button type="button" onClick={discard}>Discard</button>
      </div>}
    </form>
    <div hidden={Boolean(draft)}>
      <div className="studio-stack studio-separator">
        <div className="studio-row studio-wrap">
          {photo.state === "draft" && <button className="studio-primary" onClick={() => action("publish")}>Publish</button>}
          {photo.state === "published" && <button onClick={() => action("unpublish")}>Unpublish</button>}
          {photo.state === "archived" ? <button onClick={() => action("restore")}>Restore</button> : <button onClick={() => action("archive")}>Archive</button>}
        </div>
        <UploadPanel folderId={photo.folderId} replaceId={photo.id} maxUploadMB={data.maxUploadMB} onComplete={refresh} />
        <div className="studio-row studio-wrap">
          <button type="button" onClick={async () => {
            const result = await manage(() => studioPost<{ url: string }>("download", { id: photo.id }), "Download authorized.");
            if (!result) return;
            const link = document.createElement("a");
            link.href = result.url;
            link.referrerPolicy = "no-referrer";
            link.click();
          }}>Download original</button>
          <button className="studio-danger" onClick={() => action("delete")}>Delete</button>
        </div>
      </div>
    </div>
  </aside></ResponsiveDetails>;
}

export function MediaLibrary({ counter, manage, refresh }: { counter: number; manage: Manage; refresh: () => void }) {
  const [filter, setFilter] = useState<Filter>(initialFilters);
  const [view, setView] = useState<"grid" | "list">("grid");
  const [selection, setSelection] = useState<string[]>([]);
  const [editing, setEditing] = useState(false);
  const editingRef = useRef(false);
  const [photoId, setPhotoId] = useState(() => typeof window === "undefined" ? "" : queryId(new URLSearchParams(location.search).get("photo")) || "");
  const [folderEditor, setFolderEditor] = useState<FolderItem | null | undefined>();
  const [operation, setOperation] = useState<{ action: Action; ids: string[] }>();
  const [bulkFolder, setBulkFolder] = useState("");
  const query = new URLSearchParams(Object.entries(filter).filter(([, value]) => value));
  const { data, error, busy } = useStudioData<LibraryData>(`library?${query}`, counter);
  const shown = data?.photos.find((photo) => photo.id === photoId);
  const { data: other, error: detailError, busy: detailBusy } = useStudioData<Photo>(photoId && !shown ? `photo/${photoId}` : null, counter);
  const selectedPhoto = shown ?? (other?.id === photoId ? other : undefined);
  const folders = data?.folders ?? [];
  const folderMatches = folders.filter((folder) => filter.q ? folderName(folder, folders).toLowerCase().includes(filter.q.toLowerCase()) :
    filter.folder === "all" ? folder.parentId === null : folder.parentId === (filter.folder === "root" ? null : filter.folder));
  const uploadFolder = filter.folder === "root" || filter.folder === "all" ? null : filter.folder;
  const page = data?.page ?? 1;
  const matchingPhotos = data?.matchingPhotos ?? [];
  const selectedIds = new Set(selection);
  const selected = matchingPhotos.filter(({ id }) => selectedIds.has(id));
  const movable = selected.filter(({ folderId }) => folderId !== (bulkFolder || null));
  const bulkActions = [
    { action: "publish", photos: selected.filter(({ state }) => state === "draft") },
    { action: "unpublish", photos: selected.filter(({ state }) => state === "published") },
    { action: "archive", photos: selected.filter(({ state }) => state !== "archived") },
  ] as const;

  function set(key: keyof Filter, value: string) {
    if (key !== "page" && key !== "sort") setSelection([]);
    setFilter((old) => ({ ...old, [key]: value, page: key === "page" ? value : "1" }));
  }

  return <>
    <Feedback busy={busy} error={error} />
    {data && !error && <div className={`studio-media-layout ${photoId ? "studio-has-details" : ""}`}>
      <section className="studio-stack studio-media-main" aria-label="Media library" ref={(element) => { if (element) element.inert = editing; }}>
        <UploadPanel folderId={uploadFolder} maxUploadMB={data.maxUploadMB} onComplete={(id) => {
          if (!editingRef.current) setPhotoId(id);
          refresh();
        }}>
          <div className="studio-row studio-wrap studio-search">
            <label className="studio-search-field"><Search size={17} /><input type="search" maxLength={120} aria-label="Search photos and folders" placeholder="Search photos and folders" value={filter.q} onChange={(event) => set("q", event.target.value)} /></label>
            <button type="button" onClick={() => setFolderEditor(null)}><FolderPlus size={17} /> New folder</button>
            <div className="studio-row studio-tight" role="group" aria-label="Library view">
              <button type="button" aria-label="Grid view" aria-pressed={view === "grid"} onClick={() => setView("grid")}><Grid2X2 size={17} /></button>
              <button type="button" aria-label="List view" aria-pressed={view === "list"} onClick={() => setView("list")}><List size={17} /></button>
            </div>
          </div>
          <div className="studio-filters">
            <label>Folder<select value={filter.folder} onChange={(event) => set("folder", event.target.value)}><option value="all">All folders</option><option value="root">Library root</option><FolderOptions folders={folders} /></select></label>
            <label>Status<select value={filter.state} onChange={(event) => set("state", event.target.value)}><option value="">All statuses</option>{Object.entries(stateLabels).map(([state, label]) => <option key={state} value={state}>{label}</option>)}</select></label>
            <label>Gallery<select value={filter.gallery} onChange={(event) => set("gallery", event.target.value)}><option value="">All galleries</option>{data.galleries.map((gallery) => <option key={gallery.id} value={gallery.id}>{gallery.title}</option>)}</select></label>
            <label>Orientation<select value={filter.orientation} onChange={(event) => set("orientation", event.target.value)}><option value="">Any orientation</option><option>landscape</option><option>portrait</option><option>square</option></select></label>
            <label>Uploaded since<input type="date" value={filter.since} onChange={(event) => set("since", event.target.value)} /></label>
            <label>Sort<select value={filter.sort} onChange={(event) => set("sort", event.target.value)}><option value="recent">Newest</option><option value="oldest">Oldest</option><option value="title">Title</option><option value="gallery" disabled={!filter.gallery}>Gallery order</option></select></label>
          </div>
          {(folderMatches.length > 0 || uploadFolder) && <div className="studio-folder-list" aria-label="Folders">
            {uploadFolder && folders.some((item) => item.id === uploadFolder) && <button onClick={() => setFolderEditor(folders.find((item) => item.id === uploadFolder))}>Edit current folder</button>}
            {folderMatches.map((folder) => <div key={folder.id}>
              <button onClick={() => set("folder", folder.id)}><Folder size={17} />{folder.title}</button>
              <button aria-label={`Edit folder ${folder.title}`} onClick={() => setFolderEditor(folder)}>Edit</button>
            </div>)}
          </div>}
          {!busy && matchingPhotos.length > 0 && <div className="studio-bulk studio-row studio-wrap">
            <span><CheckSquare size={16} aria-hidden /> {selected.length} selected</span>
            {selected.length < matchingPhotos.length && <button type="button" onClick={() => setSelection(matchingPhotos.map(({ id }) => id))}>Select all {matchingPhotos.length}</button>}
            {selected.length > 0 && <button type="button" onClick={() => setSelection([])}>Clear selection</button>}
            {bulkActions.map(({ action, photos }) => photos.length > 0 &&
              (action === "publish" || photos.length <= MAX_PHOTO_CHANGE_BATCH) && (
                <button key={action} type="button" className={action === "publish" ? "studio-primary" : undefined}
                  onClick={() => setOperation({ action, ids: photos.map(({ id }) => id) })}>
                  {actionLabel(action)} {photos.length}{action === "publish" ? (photos.length === 1 ? " draft" : " drafts") : ""}
                </button>
              ))}
            {selected.length > 0 && selected.length <= MAX_PHOTO_MOVE_BATCH && <>
              <select aria-label="Bulk destination folder" value={bulkFolder} onChange={(event) => setBulkFolder(event.target.value)}><option value="">Library root</option><FolderOptions folders={folders} /></select>
              {movable.length > 0 && <button type="button" onClick={() => void manage(() => studioPost("edit", { revision: data.revision, edit: {
                type: "photo-move", ids: movable.map(({ id }) => id), folderId: bulkFolder || null,
              } }), "Selected photographs moved.")}>Move</button>}
            </>}
          </div>}
          {data.photos.length === 0 && <div className="studio-empty"><ImageIcon size={28} /><h2>No photographs here</h2><p>Upload photos or adjust the library filters.</p></div>}
          <div className={`studio-photo-${view}`}>
            {data.photos.map((photo) => <article key={photo.id} className="studio-photo" data-open={photoId === photo.id}>
              <button type="button" className="studio-photo-hit" onClick={() => setPhotoId(photo.id)} aria-label={`Open ${photo.title}`}>
                <Thumbnail photo={photo} /><span><strong>{photo.title}</strong><span className="studio-photo-status">
                  <span className="studio-state" data-state={photo.state}>{stateLabels[photo.state]}</span>
                  <small>{date(photo.uploadedAt)}</small>
                </span></span>
              </button>
              <label className="studio-select-photo"><input type="checkbox" aria-label={`Select ${photo.title}`} checked={selectedIds.has(photo.id)} onChange={(event) => {
                const checked = event.target.checked;
                setSelection((previous) => checked ? [...previous, photo.id] : previous.filter((id) => id !== photo.id));
              }} /></label>
            </article>)}
          </div>
          {data.matchCount > data.pageSize && <nav aria-label="Library pages" className="studio-row">
            <button disabled={page <= 1 || busy} onClick={() => set("page", String(page - 1))}>Previous</button>
            <span>Page {page} of {Math.ceil(data.matchCount / data.pageSize)}</span>
            <button disabled={page * data.pageSize >= data.matchCount || busy} onClick={() => set("page", String(page + 1))}>Next</button>
          </nav>}
        </UploadPanel>
      </section>
      {photoId && (selectedPhoto ? <PhotoDetails key={selectedPhoto.id} photo={selectedPhoto} data={data}
        close={() => setPhotoId("")} action={(action) => setOperation({ action, ids: [photoId] })} manage={manage} refresh={refresh} setEditing={(value) => {
          editingRef.current = value;
          setEditing(value);
        }} /> :
        <aside className="studio-photo-details"><button onClick={() => setPhotoId("")}>Close details</button><Feedback busy={detailBusy} error={detailError} /></aside>)}
      {folderEditor !== undefined && <FolderEditor data={data} current={folderEditor} parent={uploadFolder} manage={manage}
        close={() => { if (folderEditor?.id === filter.folder) set("folder", "all"); setFolderEditor(undefined); }} />}
      {operation && <ActionDialog {...operation} data={data} manage={manage} refresh={refresh} close={() => setOperation(undefined)} done={() => {
        const changed = new Set(operation.ids);
        setSelection((previous) => previous.filter((id) => !changed.has(id)));
        setOperation(undefined);
      }} />}
    </div>}
  </>;
}
