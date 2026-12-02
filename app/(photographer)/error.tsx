"use client";

import { SectionHeader } from "@/components/photography/section-header";

export default function PhotographerError({ reset }: { reset: () => void }) {
  return <section className="editorial-container page-shell">
    <SectionHeader title="This page is temporarily unavailable" description="Please try again in a moment." />
    <button type="button" className="action" onClick={reset}>Try again</button>
  </section>;
}
