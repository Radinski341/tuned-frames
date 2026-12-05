"use client";

import { useEffect, useMemo, useState } from "react";
import type { GallerySummary } from "@/lib/photography/gallery";
import { AlbumCards } from "./album-cards";

export function PortfolioGrid({ collections }: { collections: GallerySummary[] }) {
  const [filter, setFilter] = useState("all");
  const categories = useMemo(() => [...new Map(collections.flatMap((collection) => collection.categories)
    .map((category) => [category.id, category])).values()].sort((a, b) => a.name.localeCompare(b.name)), [collections]);

  useEffect(() => {
    function selectLinkedCategory() {
      const slug = window.location.hash.slice(1);
      setFilter(categories.some((category) => category.slug === slug) ? slug : "all");
    }
    selectLinkedCategory();
    window.addEventListener("hashchange", selectLinkedCategory);
    window.addEventListener("popstate", selectLinkedCategory);
    return () => {
      window.removeEventListener("hashchange", selectLinkedCategory);
      window.removeEventListener("popstate", selectLinkedCategory);
    };
  }, [categories]);

  const active = categories.some((category) => category.slug === filter) ? filter : "all";
  const visible = active === "all" ? collections : collections.filter((collection) => collection.categories.some((category) => category.slug === active));
  const filters = [{ value: "all", label: "All work" }, ...categories.map(({ slug, name }) => ({ value: slug, label: name }))];

  return (
    <section aria-label="Portfolio collections" id="automotive">
      <div className="collection-tools" role="group" aria-label="Filter collections">
        {filters.map(({ value, label }) => (
          <button key={value} type="button" className="action" aria-pressed={active === value} onClick={() => {
            setFilter(value);
            window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}${value === "all" ? "" : `#${value}`}`);
          }}>{label}</button>
        ))}
      </div>
      <p className="sr-only" role="status">{visible.length} {visible.length === 1 ? "collection" : "collections"}</p>
      <AlbumCards collections={visible} />
    </section>
  );
}
