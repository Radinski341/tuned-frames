"use client";

import { useRef, useState, type ChangeEvent, type DragEvent, type ReactNode } from "react";
import { FolderUp, Upload } from "lucide-react";
import { message, studioPost, StudioError } from "./client";

type UploadTask = {
  id: string;
  file: File;
  directory: string[];
  state: "Queued" | "Authorizing" | "Uploading" | "Waiting to process" | "Processing" | "Complete" | "Failed";
  progress: number;
  detail?: string;
  intentId?: string;
  version?: string;
  folderId: string | null;
  replaceId?: string;
};
type Authorization = { intentId: string; authorization: { url: string; fields: Record<string, string> } };

function transfer({ authorization }: Authorization, file: File, progress: (value: number) => void) {
  return new Promise<string>((resolve, reject) => {
    const form = new FormData();
    for (const [key, value] of Object.entries(authorization.fields)) form.append(key, value);
    form.append("file", file);
    const request = new XMLHttpRequest();
    request.open("POST", authorization.url);
    request.timeout = 300_000;
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) progress(Math.min(99, Math.round(event.loaded * 100 / event.total)));
    };
    request.onerror = () => reject(new Error("The transfer was interrupted. Check your connection and upload again."));
    request.ontimeout = () => reject(new Error("The transfer timed out."));
    request.onload = () => {
      const version = request.getResponseHeader("x-amz-version-id");
      if (request.status >= 200 && request.status < 300 && version && version !== "null") resolve(version);
      else reject(new Error(request.status < 300 ?
        "Storage did not return an object version. Check bucket versioning and CORS." :
        "Storage rejected the upload. Check the file and try again."));
    };
    request.send(form);
  });
}

function uploadType(file: File) {
  if (["image/jpeg", "image/png", "image/webp"].includes(file.type)) return file.type;
  const extension = file.name.split(".").at(-1)?.toLowerCase();
  if (extension === "jpeg" || extension === "jpg") return "image/jpeg";
  if (extension === "png" || extension === "webp") return `image/${extension}`;
  return file.type;
}

async function complete(task: UploadTask) {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    try {
      return await studioPost<{ pending: boolean; photoId: string }>("complete", { intentId: task.intentId, version: task.version });
    } catch (error) {
      if (!(error instanceof StudioError) || error.status !== 409 || !error.message.includes("in progress") || attempt === 5) throw error;
      await new Promise((resolve) => setTimeout(resolve, (attempt + 1) * 750));
    }
  }
  throw new Error("Try processing the upload again.");
}

export function UploadPanel({ folderId, replaceId, maxUploadMB, onComplete, children }: {
  folderId: string | null; replaceId?: string; maxUploadMB: number; onComplete: (id: string) => void; children?: ReactNode;
}) {
  const [tasks, setTasks] = useState<UploadTask[]>([]);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement | null>(null);
  const pending = useRef<UploadTask[]>([]);
  const uploading = useRef(0);
  const processing = useRef<Promise<void>>(Promise.resolve());

  function update(task: UploadTask, patch: Partial<UploadTask>) {
    Object.assign(task, patch);
    setTasks((list) => list.map((item) => item.id === task.id ? { ...task } : item));
  }

  function pump() {
    while (uploading.current < 2 && pending.current.length) {
      const task = pending.current.shift()!;
      uploading.current += 1;
      void prepare(task).finally(() => {
        uploading.current -= 1;
        pump();
      });
    }
  }

  async function prepare(task: UploadTask) {
    try {
      if (!task.version) {
        if (task.intentId) {
          await studioPost("discard", { id: task.intentId });
          update(task, { intentId: undefined });
        }
        const mime = uploadType(task.file);
        if (!["image/jpeg", "image/png", "image/webp"].includes(mime) || task.file.size > maxUploadMB * 1024 ** 2) {
          throw new Error(`Choose a JPEG, PNG or WebP of up to ${maxUploadMB} MB.`);
        }
        update(task, { state: "Authorizing", detail: undefined, progress: 0 });
        const auth = await studioPost<Authorization>("upload", {
          filename: task.file.name, mime, bytes: task.file.size, folderId: task.folderId,
          directory: task.directory, replaceId: task.replaceId,
        });
        update(task, { state: "Uploading", intentId: auth.intentId });
        const version = await transfer(auth, task.file, (progress) => update(task, { progress }));
        update(task, { version, progress: 100 });
      }
      update(task, { state: "Waiting to process", detail: undefined });
      processing.current = processing.current.then(async () => {
        update(task, { state: "Processing" });
        try {
          const outcome = await complete(task);
          update(task, { state: "Complete", detail: outcome.pending ? "Cleanup is pending in Settings." : undefined });
          onComplete(outcome.photoId);
        } catch (error) {
          update(task, { state: "Failed", detail: message(error) });
        }
      });
    } catch (error) {
      update(task, { state: "Failed", detail: message(error) });
    }
  }

  function add(files: FileList | File[]) {
    const additions: UploadTask[] = Array.from(files).slice(0, replaceId ? 1 : undefined).map((file) => ({
      file, id: crypto.randomUUID(), directory: file.webkitRelativePath.split("/").filter(Boolean).slice(0, -1),
      state: "Queued", progress: 0, folderId, replaceId,
    }));
    if (!additions.length) return;
    setTasks((current) => [...additions, ...current]);
    pending.current.push(...additions);
    pump();
  }

  function select(event: ChangeEvent<HTMLInputElement>) {
    if (event.target.files) add(event.target.files);
    event.target.value = "";
  }

  function drop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    add(event.dataTransfer.files);
  }

  return <div className="studio-upload-region" onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
    onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false); }} onDrop={drop} data-dragging={dragging}>
    <div className="studio-row studio-wrap studio-upload-tools">
      <input ref={input} hidden type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" multiple={!replaceId} onChange={select} />
      <button type="button" className={replaceId ? "" : "studio-primary"} onClick={() => input.current?.click()}><Upload size={17} />{replaceId ? "Replace photograph" : "Upload photos"}</button>
      {!replaceId && <>
        <input hidden ref={(element) => { folderInput.current = element; element?.setAttribute("webkitdirectory", ""); }}
          type="file" multiple onChange={select} />
        <button type="button" onClick={() => folderInput.current?.click()}><FolderUp size={17} />Upload folder</button>
        <span className="studio-muted">{dragging ? "Drop photos to upload" : `JPEG, PNG or WebP · Up to ${maxUploadMB} MB`}</span>
      </>}
    </div>
    {tasks.length > 0 && <ul className="studio-upload-list" aria-label="Uploads" aria-live="polite">
      {tasks.map((task) => <li key={task.id}>
        <div><strong>{task.file.name}</strong><span>{task.state}{task.detail ? ` · ${task.detail}` : ""}</span></div>
        {task.state === "Uploading" && <progress max={100} value={task.progress} aria-label={`Upload progress for ${task.file.name}`} />}
        {task.state === "Failed" && <button type="button" onClick={() => {
          update(task, { state: "Queued", detail: undefined });
          pending.current.push(task);
          pump();
        }}>Retry</button>}
      </li>)}
    </ul>}
    {children}
  </div>;
}
