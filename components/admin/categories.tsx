"use client";

import { useState, type FormEvent } from "react";
import type { LibraryData } from "@/lib/media/admin-data";
import { studioPost } from "./client";
import { Overlay, type Manage } from "./shared";

export function CategoryManager({ data, manage, close }: { data: LibraryData; manage: Manage; close: () => void }) {
  const [editing, setEditing] = useState<string>();
  const [name, setName] = useState("");
  const [confirm, setConfirm] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const reset = () => { setEditing(undefined); setName(""); setConfirm(undefined); setError(""); };
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!name.trim() || data.categories.some((category) => category.id !== editing && category.name.toLowerCase() === name.trim().toLowerCase())) {
      setError("Enter a unique category name."); return;
    }
    setBusy(true);
    try {
      const result = await manage(() => studioPost("edit", { revision: data.revision, edit: { type: "category-save", id: editing, value: { name } } }), "Category saved.");
      if (result) reset();
    } finally { setBusy(false); }
  }
  return <Overlay title="Manage categories" close={busy ? undefined : close}>
    <div className="studio-stack">
      <p className="studio-muted">Create reusable categories, then assign them when editing a gallery.</p>
      <form className="studio-stack" onSubmit={submit}>
        <label>{editing ? "Rename category" : "New category"}<input value={name} onChange={(event) => { setName(event.target.value); setError(""); }} maxLength={120} required disabled={busy} /></label>
        {error && <p className="studio-error" role="alert">{error}</p>}
        <div className="studio-row studio-wrap">
          <button className="studio-primary" disabled={busy} type="submit">{editing ? "Save name" : "Create category"}</button>
          {editing && <button type="button" disabled={busy} onClick={reset}>Cancel rename</button>}
        </div>
      </form>
      {data.categories.length === 0 && <p>No categories yet.</p>}
      {data.categories.map((category) => {
        const count = data.galleries.filter((gallery) => gallery.categoryIds.includes(category.id)).length;
        return <section className="studio-stack studio-separator" key={category.id}>
          <p><strong>{category.name}</strong> · {count} {count === 1 ? "gallery" : "galleries"}</p>
          {confirm === category.id && <p>Delete “{category.name}” and remove it from {count} {count === 1 ? "gallery" : "galleries"}? Photographs and galleries will be kept.</p>}
          <div className="studio-row studio-wrap">
            <button type="button" disabled={busy} onClick={() => { setEditing(category.id); setName(category.name); setConfirm(undefined); setError(""); }}>Rename</button>
            <button type="button" className="studio-danger" disabled={busy} onClick={async () => {
              if (confirm !== category.id) return setConfirm(category.id);
              setBusy(true);
              try {
                const result = await manage(() => studioPost("edit", { revision: data.revision, edit: { type: "category-delete", id: category.id } }), "Category deleted.");
                if (result) reset();
              } finally { setBusy(false); }
            }}>{confirm === category.id ? "Confirm deletion" : "Delete"}</button>
            {confirm === category.id && <button type="button" disabled={busy} onClick={() => setConfirm(undefined)}>Cancel deletion</button>}
          </div>
        </section>;
      })}
    </div>
  </Overlay>;
}
