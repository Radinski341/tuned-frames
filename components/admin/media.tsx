"use client";

import { useState, type FormEvent } from "react";
import { CheckSquare, Folder, FolderPlus, Grid2X2, Image as ImageIcon, List, Search, X, ZoomIn } from "lucide-react";
import type { LibraryData } from "@/lib/media/admin-data";
import type { Photo } from "@/lib/media/schema";
import { bytes, date, studioPost, useStudioData } from "./client";
import { Feedback, Overlay, queryId, ResponsiveDetails, Thumbnail, type Manage } from "./shared";
import { UploadPanel } from "./uploads";
import { PhotoPicker } from "./photo-picker";

type FolderItem = LibraryData["folders"][number];
type Action = "publish" | "unpublish" | "archive" | "restore" | "delete";
type Filter = { q: string; folder: string; gallery: string; state: string; orientation: string; since: string; sort: string; page: string };
const initialFilters = { q: "", folder: "all", gallery: "", state: "", orientation: "", since: "", sort: "recent", page: "1" };
const states = ["draft", "published", "archived"];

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
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const result = await manage(() => studioPost("edit", { revision: baseRevision, edit: {
      type: "folder-save", id: current?.id, value: { title: fields.get("title"), parentId: fields.get("parent") || null },
    } }), current ? "Folder saved." : "Folder created.");
    if (result) close();
  }
  return <Overlay title={current ? "Edit folder" : "New folder"} close={close}>
    <form className="studio-stack" onSubmit={submit}>
      <label>Name <input name="title" defaultValue={current?.title} maxLength={120} required /></label>
      <label>Parent folder<select name="parent" defaultValue={current ? current.parentId ?? "" : parent ?? ""}>
        <option value="">Library root</option>
        <FolderOptions folders={data.folders} exclude={current?.id} />
      </select></label>
      <button className="studio-primary" type="submit">Save folder</button>
    </form>
    {current && <div className="studio-stack studio-separator">
      {confirm && <p>Delete this empty folder?</p>}
      <button className="studio-danger" type="button" onClick={async () => {
        if (!confirm) return setConfirm(true);
        const result = await manage(() => studioPost("edit", { revision: baseRevision, edit: { type: "folder-delete", id: current.id } }), "Folder deleted.");
        if (result) close();
      }}>{confirm ? "Confirm folder deletion" : "Delete folder"}</button>
    </div>}
  </Overlay>;
}

function ActionDialog({ action, ids, data, manage, close }: { action: Action; ids: string[]; data: LibraryData; manage: Manage; close: () => void }) {
  const [replacement, setReplacement] = useState("");
  const [operationId] = useState(() => crypto.randomUUID());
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
  const label = action.charAt(0).toUpperCase() + action.slice(1);
  return <Overlay title={`${label} ${ids.length === 1 ? "photograph" : `${ids.length} photographs`}`} close={close}>
    <div className="studio-stack">
      {action === "publish" && <p>Publish optimized copies to the CDN. Every draft in this selection needs alternative text.</p>}
      {action === "restore" && <p>Move the photographs back to drafts.</p>}
      {destructive && sections.length > 0 && <p>Website sections affected: {sections.join(", ")}.</p>}
      {destructive && galleries.length > 0 && <p>Galleries affected: {galleries.map((gallery) => gallery.title).join(", ")}. A removed cover is replaced by the first remaining photograph.</p>}
      {action === "delete" && <p>Remove the selected records and current stored copies.</p>}
      {about && <>
        <p>Choose a published replacement for the shared About portrait.</p>
        <PhotoPicker label="Choose About portrait" published selected={ids} pick={setReplacement} />
        {replacement && <p role="status">Replacement selected.</p>}
      </>}
      <div className="studio-row studio-wrap">
        <button type="button" onClick={close}>Cancel</button>
        <button type="button" className={action === "delete" ? "studio-danger" : "studio-primary"} disabled={Boolean(about && !replacement)}
          onClick={async () => {
            const result = await manage(() => studioPost<{ pending: boolean }>("change", {
              revision: data.revision, operationId,
              change: { action, photoIds: ids, aboutReplacementId: replacement || undefined, confirm: destructive },
            }), (result) => result.pending ? "The change was saved. Cleanup is pending in Settings." : "Photograph status updated.");
            if (result) close();
          }}>{label}</button>
      </div>
    </div>
  </Overlay>;
}

function PhotoDetails({ photo, data, close, action, manage, refresh }: {
  photo: Photo; data: LibraryData; close: () => void; action: (type: Action) => void; manage: Manage; refresh: (id: string) => void;
}) {
  const [full, setFull] = useState(false);
  const [useFocal, setUseFocal] = useState(Boolean(photo.focal));
  const [focal, setFocal] = useState(photo.focal ?? { x: 50, y: 50 });
  const galleries = data.galleries.filter((gallery) => gallery.photos.includes(photo.id));
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    await manage(() => studioPost("edit", { revision: data.revision, edit: {
      type: "photo-save", id: photo.id, updatedAt: photo.updatedAt, value: {
        title: fields.get("title"), alt: fields.get("alt"), description: fields.get("description"),
        folderId: fields.get("folder") || null, focal: useFocal ? focal : null,
      },
    } }), "Photograph details saved.");
  };

  return <ResponsiveDetails close={close}><aside className="studio-photo-details" aria-label="Photograph details">
    <div className="studio-row studio-between"><h2>Photograph details</h2><button aria-label="Close photograph details" onClick={close}><X size={18} /></button></div>
    <button className="studio-large-preview" aria-label="View full-screen preview" onClick={() => setFull(true)}>
      <Thumbnail photo={photo} full /><span><ZoomIn size={17} /> Full screen</span>
    </button>
    {full && <Overlay title={photo.title} close={() => setFull(false)}><Thumbnail photo={photo} full className="studio-full-image" /></Overlay>}
    <div className="studio-row studio-wrap"><span className="studio-state" data-state={photo.state}>{photo.state}</span><span className="studio-muted">{date(photo.uploadedAt)}</span></div>
    <dl className="studio-metadata">
      <div><dt>Original</dt><dd>{photo.asset.inputWidth} × {photo.asset.inputHeight} · {bytes(photo.asset.originalBytes)}</dd></div>
      <div><dt>Optimized</dt><dd>{photo.asset.width} × {photo.asset.height} · {bytes(photo.asset.masterBytes)}</dd></div>
      <div><dt>Galleries</dt><dd>{galleries.map((gallery) => gallery.title).join(", ") || "Unassigned"}</dd></div>
    </dl>
    <form className="studio-stack" onSubmit={save}>
      <label>Title<input name="title" defaultValue={photo.title} maxLength={120} required /></label>
      <label>Alternative text<input name="alt" defaultValue={photo.alt} maxLength={250} required={photo.state === "published"} /></label>
      <label>Description<textarea name="description" rows={3} maxLength={2000} defaultValue={photo.description} /></label>
      <label>Folder<select name="folder" defaultValue={photo.folderId ?? ""}><option value="">Library root</option><FolderOptions folders={data.folders} /></select></label>
      <label className="studio-check"><input type="checkbox" checked={useFocal} onChange={(event) => setUseFocal(event.target.checked)} /> Custom focal point</label>
      {useFocal && <div className="studio-stack">
        <div className="studio-focal-preview" style={{ "--focal-x": `${focal.x}%`, "--focal-y": `${focal.y}%` } as React.CSSProperties}><Thumbnail photo={photo} /></div>
        <label>Horizontal position ({focal.x}%)<input type="range" min="0" max="100" value={focal.x} onChange={(event) => setFocal({ ...focal, x: +event.target.value })} /></label>
        <label>Vertical position ({focal.y}%)<input type="range" min="0" max="100" value={focal.y} onChange={(event) => setFocal({ ...focal, y: +event.target.value })} /></label>
      </div>}
      <button type="submit">Save details</button>
    </form>
    <div className="studio-stack studio-separator">
      <div className="studio-row studio-wrap">
        {photo.state === "draft" && <button className="studio-primary" onClick={() => action("publish")}>Publish</button>}
        {photo.state === "published" && <button onClick={() => action("unpublish")}>Unpublish</button>}
        {photo.state === "archived" ? <button onClick={() => action("restore")}>Restore</button> : <button onClick={() => action("archive")}>Archive</button>}
      </div>
      <UploadPanel folderId={photo.folderId} replaceId={photo.id} onComplete={refresh} />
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
  </aside></ResponsiveDetails>;
}

export function MediaLibrary({ counter, manage, refresh }: { counter: number; manage: Manage; refresh: () => void }) {
  const [filter, setFilter] = useState<Filter>(initialFilters);
  const [view, setView] = useState<"grid" | "list">("grid");
  const [selection, setSelection] = useState<string[]>([]);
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

  function set(key: keyof Filter, value: string) {
    setFilter((old) => ({ ...old, [key]: value, page: key === "page" ? value : "1" }));
  }

  return <>
    <Feedback busy={busy} error={error} />
    {data && !error && <div className={`studio-media-layout ${photoId ? "studio-has-details" : ""}`}>
      <section className="studio-stack studio-media-main" aria-label="Media library">
        <UploadPanel folderId={uploadFolder} onComplete={(id) => { setPhotoId(id); refresh(); }}>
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
            <label>Status<select value={filter.state} onChange={(event) => set("state", event.target.value)}><option value="">All statuses</option>{states.map((state) => <option key={state}>{state}</option>)}</select></label>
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
          {selection.length > 0 && <div className="studio-bulk studio-row studio-wrap">
            <span><CheckSquare size={16} /> {selection.length} selected</span>
            {selection.length > 12 && <span className="studio-muted">Select up to 12 for a status change.</span>}
            {(["publish", "unpublish", "archive"] as const).map((action) => (
              <button key={action} disabled={selection.length > 12} onClick={() => setOperation({ action, ids: selection })}>{action}</button>
            ))}
            <select aria-label="Bulk destination folder" value={bulkFolder} onChange={(event) => setBulkFolder(event.target.value)}><option value="">Library root</option><FolderOptions folders={folders} /></select>
            <button onClick={() => void manage(() => studioPost("edit", { revision: data.revision, edit: { type: "photo-move", ids: selection, folderId: bulkFolder || null } }), "Selected photographs moved.")}>Move</button>
            <button onClick={() => setSelection([])}>Clear</button>
          </div>}
          {data.photos.length === 0 && <div className="studio-empty"><ImageIcon size={28} /><h2>No photographs here</h2><p>Upload photos or adjust the library filters.</p></div>}
          <div className={`studio-photo-${view}`}>
            {data.photos.map((photo) => <article key={photo.id} className="studio-photo" data-open={photoId === photo.id}>
              <button type="button" className="studio-photo-hit" onClick={() => setPhotoId(photo.id)} aria-label={`Open ${photo.title}`}>
                <Thumbnail photo={photo} /><span><strong>{photo.title}</strong><small>{photo.state} · {date(photo.uploadedAt)}</small></span>
              </button>
              <label className="studio-select-photo"><input type="checkbox" aria-label={`Select ${photo.title}`} checked={selection.includes(photo.id)} onChange={(event) => {
                if (event.target.checked) setSelection([...selection, photo.id].slice(0, 100));
                else setSelection(selection.filter((id) => id !== photo.id));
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
      {photoId && (selectedPhoto ? <PhotoDetails key={`${selectedPhoto.id}/${selectedPhoto.updatedAt}`} photo={selectedPhoto} data={data}
        close={() => setPhotoId("")} action={(action) => setOperation({ action, ids: [photoId] })} manage={manage} refresh={refresh} /> :
        <aside className="studio-photo-details"><button onClick={() => setPhotoId("")}>Close details</button><Feedback busy={detailBusy} error={detailError} /></aside>)}
      {folderEditor !== undefined && <FolderEditor data={data} current={folderEditor} parent={uploadFolder} manage={manage}
        close={() => { if (folderEditor?.id === filter.folder) set("folder", "all"); setFolderEditor(undefined); }} />}
      {operation && <ActionDialog {...operation} data={data} manage={manage} close={() => {
        setOperation(undefined);
      }} />}
    </div>}
  </>;
}
