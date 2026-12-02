"use client";

import { useState } from "react";
import { Check, Plus } from "lucide-react";
import type { LibraryData } from "@/lib/media/admin-data";
import { useStudioData } from "./client";
import { Feedback, Thumbnail } from "./shared";

export function PhotoPicker({
  label, published = false, selected, pick, multiple = false, disabled,
}: {
  label: string;
  published?: boolean;
  selected: string[];
  pick: (id: string) => void;
  multiple?: boolean;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const query = new URLSearchParams({ q, page: String(page) });
  if (published) query.set("state", "published");
  const { data, error, busy } = useStudioData<LibraryData>(open ? `library?${query}` : null);
  return (
    <div className="studio-picker">
      <button type="button" disabled={disabled} aria-expanded={open} onClick={() => setOpen(!open)}><Plus size={16} />{open ? "Close photo picker" : label}</button>
      {open && <div className="studio-picker-results studio-stack">
        <label>Find photographs<input type="search" maxLength={120} value={q} onChange={(event) => { setQ(event.target.value); setPage(1); }} /></label>
        <Feedback busy={busy} error={error} />
        {data && !error && <>
          {data.photos.length === 0 && <p className="studio-muted">No photographs match.</p>}
          <div className="studio-picker-grid">
            {data.photos.map((photo) => <button type="button" key={photo.id} disabled={disabled || selected.includes(photo.id)} onClick={() => {
              pick(photo.id);
              if (!multiple) setOpen(false);
            }}>
              <Thumbnail photo={photo} /><span>{photo.title}</span>{selected.includes(photo.id) && <Check size={14} aria-label="Selected" />}
            </button>)}
          </div>
          {data.matchCount > data.pageSize && <nav aria-label="Photo picker pages" className="studio-row">
            <button type="button" disabled={data.page <= 1 || busy} onClick={() => setPage(data.page - 1)}>Previous</button>
            <span>Page {data.page}</span>
            <button type="button" disabled={data.page * data.pageSize >= data.matchCount || busy} onClick={() => setPage(data.page + 1)}>Next</button>
          </nav>}
        </>}
      </div>}
    </div>
  );
}
