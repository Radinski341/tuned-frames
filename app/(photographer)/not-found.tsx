import { ActionLink } from "@/components/photography/editorial";
import { SectionHeader } from "@/components/photography/section-header";

export default function PhotographerNotFound() {
  return (
    <div className="editorial-container page-shell">
      <SectionHeader title="Frame not found" description="This page may have moved. Keep exploring the portfolio or return home." />
      <div className="error-actions">
        <ActionLink href="/portfolio" solid>Explore portfolio</ActionLink>
        <ActionLink href="/">Back to home</ActionLink>
      </div>
    </div>
  );
}
