"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { GripVertical, ChevronDown, ChevronUp, X } from "lucide-react";
import { studioGet, type StudioError } from "./client";
import type { Photo } from "@/lib/media/schema";

export const StudioNotice = createContext("");

export type Manage = <T>(task: () => Promise<T>, success: string | ((result: T) => string)) => Promise<T | undefined>;

export function Feedback({ busy, error }: { busy: boolean; error?: Error }) {
  if (error) {
    const studioError = error as StudioError;
    return <p className="studio-error" role="alert">{error.message} {studioError.code === "initialize" && <a href="/admin/settings">Open Settings</a>}
      {studioError.status === 401 && <a href="/admin/login"> Sign in</a>}</p>;
  }
  return busy ? <p className="studio-muted" role="status">Loading…</p> : null;
}

export function Thumbnail({ photo, full = false, className }: { photo: Pick<Photo, "id" | "asset" | "title">; full?: boolean; className?: string }) {
  // Private images use an authenticated redirect. Next's shared image optimizer must not cache them.
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img className={className} src={`/api/admin/photo/${photo.id}/${full ? "preview" : "thumbnail"}?r=${photo.asset.revisionId}`}
      alt={full ? photo.title : ""} loading={full ? "eager" : "lazy"} decoding="async" referrerPolicy="no-referrer" />
  );
}

export function Overlay({ title, children, close }: { title: string; children: ReactNode; close?: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const notice = useContext(StudioNotice);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => { element?.close(); };
  }, []);
  return (
    <dialog ref={dialog} className="studio-dialog" aria-label={title} onCancel={(event) => { event.preventDefault(); event.stopPropagation(); close?.(); }}
      onClick={(event) => { if (event.currentTarget === event.target) close?.(); }}>
      <div className="studio-dialog-inner">
        <div className="studio-row studio-between"><h2>{title}</h2>{close && <button aria-label="Close dialog" onClick={close}><X size={18} /></button>}</div>
        {notice && <p className="studio-error" role="alert">{notice}</p>}
        {children}
      </div>
    </dialog>
  );
}


export function queryId(value: string | null) {
  return value && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value) ? value : undefined;
}

export function ResponsiveDetails({ children, close }: { children: ReactNode; close: () => void }) {
  const [compact, setCompact] = useState(false);
  const drawer = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 1079px)");
    const update = () => setCompact(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    if (!compact) return;
    const dialog = drawer.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, [compact]);
  return compact ? (
    <dialog ref={drawer} className="studio-details-drawer" aria-label="Photograph details"
      onCancel={(event) => { event.preventDefault(); event.stopPropagation(); close(); }}
      onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
      {children}
    </dialog>
  ) : children;
}

export function usePhotoLabels(ids: string[]) {
  const [labels, setLabels] = useState<Record<string, string>>({});
  const key = Array.from(new Set(ids)).sort().join(",");
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    const ids = key.split(",");
    async function read() {
      for (let offset = 0; offset < ids.length; offset += 80) {
        const query = new URLSearchParams();
        for (const id of ids.slice(offset, offset + 80)) query.append("id", id);
        const result = await studioGet<Record<string, string>>(`labels?${query}`, controller.signal);
        if (!controller.signal.aborted) setLabels((previous) => ({ ...previous, ...result }));
      }
    }
    void read().catch(() => {});
    return () => controller.abort();
  }, [key]);
  return labels;
}

export function OrderedList({
  ids, label, onChange, render, disabled = false,
}: {
  ids: string[];
  label: string;
  onChange: (ids: string[]) => void;
  render: (id: string) => ReactNode;
  disabled?: boolean;
}) {
  const dragged = useRef<number | null>(null);
  function move(from: number, to: number) {
    if (disabled || to < 0 || to >= ids.length || from === to) return;
    const copy = [...ids];
    const [item] = copy.splice(from, 1);
    copy.splice(to, 0, item);
    onChange(copy);
  }
  return <ol className="studio-order" aria-label={label}>
    {ids.map((id, index) => (
      <li key={id} draggable={!disabled}
        onDragStart={(event) => {
          dragged.current = index;
          event.dataTransfer.setData("text/plain", id);
          event.dataTransfer.effectAllowed = "move";
        }}
        onDragEnd={() => { dragged.current = null; }}
        onDragOver={(event) => { if (dragged.current !== null) event.preventDefault(); }}
        onDrop={(event) => {
          event.preventDefault();
          if (dragged.current !== null) move(dragged.current, index);
          dragged.current = null;
        }}>
        <GripVertical size={17} aria-hidden /><span>{render(id)}</span>
        <div className="studio-row studio-tight">
          <button type="button" aria-label={`Move item ${index + 1} up`} disabled={disabled || index === 0} onClick={() => move(index, index - 1)}><ChevronUp size={16} /></button>
          <button type="button" aria-label={`Move item ${index + 1} down`} disabled={disabled || index === ids.length - 1} onClick={() => move(index, index + 1)}><ChevronDown size={16} /></button>
          <button type="button" aria-label={`Remove item ${index + 1}`} disabled={disabled} onClick={() => onChange(ids.filter((item) => item !== id))}><X size={16} /></button>
        </div>
      </li>
    ))}
  </ol>;
}
