"use client";

import { useEffect, useState } from "react";
import type { GallerySummary } from "@/lib/photography/gallery";
import { AlbumCards } from "./album-cards";

export function PortfolioGrid({ collections }: { collections: GallerySummary[] }) {
  const [filter, setFilter] = useState("all");
  const tags = [...new Set(collections.flatMap((collection) => collection.tags))].sort();

  useEffect(() => {
    function selectLinkedDiscipline() {
      if (window.location.hash === "#automotive" && collections.some((collection) => collection.tags.includes("automotive"))) {
        setFilter("automotive");
      }
    }
    selectLinkedDiscipline();
    window.addEventListener("hashchange", selectLinkedDiscipline);
    return () => window.removeEventListener("hashchange", selectLinkedDiscipline);
  }, [collections]);

  const visible = filter === "all" ? collections : collections.filter((collection) => collection.tags.includes(filter));
  const filters = [{ value: "all", label: "All work" }, ...tags.map((tag) => ({ value: tag, label: tag.replace(/-/g, " ") }))];

  return (
    <section aria-label="Portfolio collections" id="automotive">
      {tags.length > 0 && (
        <div className="collection-tools" role="group" aria-label="Filter collections">
          {filters.map(({ value, label }) => (
            <button key={value} type="button" className="action" aria-pressed={filter === value} onClick={() => setFilter(value)}>
              {label}
            </button>
          ))}
        </div>
      )}
      <p className="sr-only" role="status">{visible.length} {visible.length === 1 ? "collection" : "collections"}</p>
      <AlbumCards collections={visible} />
    </section>
  );
}
