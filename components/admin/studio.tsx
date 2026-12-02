"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { Camera, CircleAlert, ExternalLink, GalleryHorizontalEnd, Images, LayoutDashboard, LogOut, PanelsTopLeft, RotateCw, Settings as SettingsIcon, Upload } from "lucide-react";
import type { LibraryData } from "@/lib/media/admin-data";
import { bytes, date, message, studioPost, useStudioData } from "./client";
import { Feedback, StudioNotice, Thumbnail, type Manage } from "./shared";
import { Galleries, Website } from "./editorial";
import { MediaLibrary } from "./media";

const pages = [
  ["dashboard", "/admin", "Dashboard", LayoutDashboard],
  ["media", "/admin/media", "Media", Images],
  ["galleries", "/admin/galleries", "Galleries", GalleryHorizontalEnd],
  ["website", "/admin/website", "Website", PanelsTopLeft],
  ["settings", "/admin/settings", "Settings", SettingsIcon],
] as const;
export type StudioPage = (typeof pages)[number][0];

type Operation = LibraryData["operations"][number];
function Operations({ operations, manage }: { operations: Operation[]; manage: Manage }) {
  const [discard, setDiscard] = useState("");
  return <section className="studio-panel studio-stack">
    <h2>Pending operations</h2>
    {operations.length === 0 && <p className="studio-muted">No operations need attention.</p>}
    {operations.map((operation) => <article className="studio-operation" key={operation.id}>
      <CircleAlert size={18} aria-hidden />
      <div><h3>{operation.label}</h3>
        <p>{operation.error || (operation.kind === "migration" ? "Resume with the migration command." :
          operation.phase === "awaiting" ? "Awaiting upload." : "Ready to retry.")}</p>
      </div>
      {operation.kind !== "migration" && <div className="studio-row studio-wrap">
        {operation.phase !== "awaiting" && <button onClick={() => void manage(() => studioPost<{ pending: boolean }>("retry", { id: operation.id }),
          (result) => result.pending ? "The operation still needs cleanup." : "Operation completed.")}><RotateCw size={15} /> Retry</button>}
        {operation.phase !== "committed" && <button className="studio-danger" onClick={async () => {
          if (discard !== operation.id) return setDiscard(operation.id);
          const result = await manage(() => studioPost<{ pending: boolean }>("discard", { id: operation.id }),
            (result) => result.pending ? "Discarded. Cleanup is pending." : "Operation discarded.");
          if (result) setDiscard("");
        }}>{discard === operation.id ? "Confirm discard" : "Discard"}</button>}
      </div>}
    </article>)}
  </section>;
}

function Dashboard({ counter, manage, liveUrl }: { counter: number; manage: Manage; liveUrl: string }) {
  const { data, busy, error } = useStudioData<LibraryData>("library", counter);
  return <div className="studio-stack">
    <div className="studio-row studio-wrap">
      <Link className="studio-button studio-primary" href="/admin/media"><Upload size={17} /> Upload photographs</Link>
      <Link className="studio-button" href="/admin/galleries?create=1">Create gallery</Link>
      <Link className="studio-button" href="/admin/website">Manage website</Link>
      <a className="studio-button" href={liveUrl} target="_blank" rel="noreferrer"><ExternalLink size={16} /> Live website</a>
    </div>
    <Feedback busy={busy} error={error} />
    {data && !error && <>
      <dl className="studio-counts">
        {[
          ["Photographs", data.totalPhotos], ["Published", data.counts.published], ["Drafts", data.counts.draft],
          ["Archived", data.counts.archived], ["Folders", data.folders.length], ["Galleries", data.galleries.length],
          ["Managed storage", bytes(data.counts.bytes)],
        ].map(([label, count]) => <div key={label}><dt>{label}</dt><dd>{count}</dd>
          {label === "Managed storage" && <span>Current assets only</span>}</div>)}
      </dl>
      <section className="studio-panel studio-stack">
        <h2>Recent uploads</h2>
        {data.recentUploads.length === 0 && <p className="studio-muted">Upload a photograph to start your library.</p>}
        <div className="studio-recent">{data.recentUploads.map((photo) => <Link href={`/admin/media?photo=${photo.id}`} key={photo.id}><Thumbnail photo={photo} /><span>{photo.title}</span></Link>)}</div>
      </section>
      <section className="studio-panel studio-stack">
        <h2>Recently updated galleries</h2>
        {data.recentGalleries.length === 0 && <p className="studio-muted">No galleries yet.</p>}
        {data.recentGalleries.map((gallery) => <Link className="studio-row studio-between" href={`/admin/galleries?gallery=${gallery.id}`} key={gallery.id}>
          <span>{gallery.title}</span><span className="studio-muted">{date(gallery.updatedAt)}</span>
        </Link>)}
      </section>
      <Operations operations={data.operations} manage={manage} />
    </>}
  </div>;
}

type SettingsData = {
  initialized: boolean; region: string; cdn: string; credentials: string; maxUploadMB: number;
  maxPixels: number; maxEdge: number; quality: number; cacheSeconds: number; operations: Operation[];
};
function Settings({ counter, manage }: { counter: number; manage: Manage }) {
  const { data, busy, error } = useStudioData<SettingsData>("settings", counter);
  const [initializing, setInitializing] = useState(false);
  return <div className="studio-stack">
    <Feedback busy={busy} error={error} />
    {data && !error && <>
      <section className="studio-stack studio-panel">
        <h2>Media configuration</h2>
        <dl className="studio-metadata">
          {[
            ["Manifest", data.initialized ? "Initialized" : "Waiting for initialization"], ["AWS region", data.region], ["Image delivery", data.cdn],
            ["Credential source", data.credentials], ["Upload limit", `${data.maxUploadMB} MB · ${data.maxPixels / 1e6} MP`],
            ["WebP master", `${data.maxEdge}px longest edge · Quality ${data.quality}`], ["Data revalidation", `${data.cacheSeconds} seconds`],
          ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>
        {!data.initialized && <div className="studio-stack studio-separator">
          <p>Run the migration to import the existing website photographs, or initialize an empty library.</p>
          <div><button onClick={async () => {
            if (!initializing) return setInitializing(true);
            await manage(() => studioPost("initialize"), "Empty library initialized.");
          }}>{initializing ? "Confirm empty library" : "Initialize empty library"}</button></div>
        </div>}
      </section>
      <Operations operations={data.operations} manage={manage} />
    </>}
  </div>;
}

export function Studio({ page, liveUrl }: { page: StudioPage; liveUrl: string }) {
  const [counter, setCounter] = useState(0);
  const [notice, setNotice] = useState<{ text: string; error: boolean }>();
  const [busy, setBusy] = useState(false);
  const active = useRef(false);
  const refresh = () => setCounter((value) => value + 1);
  const manage: Manage = async (task, success) => {
    if (active.current) return;
    active.current = true;
    setBusy(true);
    setNotice(undefined);
    try {
      const result = await task();
      setNotice({ text: typeof success === "function" ? success(result) : success, error: false });
      refresh();
      return result;
    } catch (error) {
      setNotice({ text: message(error), error: true });
    } finally {
      active.current = false;
      setBusy(false);
    }
  };

  return <StudioNotice.Provider value={notice?.error ? notice.text : ""}>
    <a className="studio-skip" href="#studio-main">Skip to content</a>
    <aside className="studio-sidebar">
      <Link className="studio-logo" href="/admin"><Camera size={24} aria-hidden /><span>Mofko Frames Studio</span></Link>
      <nav aria-label="Studio">
        {pages.map(([key, href, label, Icon]) => <Link href={href} key={key} aria-current={page === key ? "page" : undefined}><Icon size={19} aria-hidden />{label}</Link>)}
      </nav>
      <button className="studio-sign-out" disabled={busy} onClick={async () => {
        const result = await manage(() => studioPost("logout"), "Signed out.");
        if (result) window.location.replace("/admin/login");
      }}><LogOut size={18} /> Sign out</button>
    </aside>
    <main id="studio-main" className="studio-main" tabIndex={-1}>
      <header className="studio-title">
        <h1>{pages.find(([key]) => key === page)?.[2]}</h1>
        <button type="button" aria-label="Refresh page data" title="Refresh page data" disabled={busy} onClick={refresh}><RotateCw size={17} /></button>
      </header>
      {busy && <p className="studio-muted" role="status">Saving…</p>}
      {notice && <p className={notice.error ? "studio-error" : "studio-success"} role={notice.error ? "alert" : "status"}>{notice.text}</p>}
      {page === "dashboard" && <Dashboard counter={counter} manage={manage} liveUrl={liveUrl} />}
      {page === "media" && <MediaLibrary counter={counter} manage={manage} refresh={refresh} />}
      {page === "galleries" && <Galleries counter={counter} manage={manage} />}
      {page === "website" && <Website counter={counter} manage={manage} />}
      {page === "settings" && <Settings counter={counter} manage={manage} />}
    </main>
  </StudioNotice.Provider>;
}
