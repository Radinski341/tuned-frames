import { AboutImage, ActionLink, ClientWall, Closing } from "@/components/photography/editorial";
import { SectionHeader } from "@/components/photography/section-header";
import { ABOUT_INTRO, ABOUT_PHOTO, INSTAGRAM_URL, SITE_URL, pageMetadata } from "@/lib/photography/site";

import { websiteAbout } from "@/lib/media/public";

export const metadata = pageMetadata(
  "About Mofko",
  "Meet Mofko, the Sony photographer and filmmaker behind Mofko Frames, based between North Macedonia and Bulgaria.",
  "/about",
  "/mofko-about-social.jpg",
  ABOUT_PHOTO.alt,
);

export default async function AboutPage() {
  const about = await websiteAbout();
  const [first, last] = ABOUT_INTRO.split("Mofko Frames");
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: "Mofko",
    jobTitle: "Photographer and filmmaker",
    url: `${SITE_URL}/about`,
    image: about ? new URL(about.src, SITE_URL).href : undefined,
    sameAs: [INSTAGRAM_URL],
  };

  return (
    <>
      <div className="editorial-container page-shell">
        <SectionHeader title="About Mofko" />
        <div className="split-layout">
          {about && <AboutImage image={about} priority />}
          <div className="about-bio prose-copy">
            <p>{first}<strong className="accent-text">Mofko Frames</strong>{last} Shaped by a deep appreciation for visual storytelling, motion, and raw mechanical beauty, Mofko’s journey evolved from capturing spontaneous moments into building a distinct visual identity across automotive culture, weddings, real estate, and commercial media.</p>
            <p>Whether framing the aggressive lines of a modified car at dusk, documenting the quiet emotion of a wedding day, or bringing architectural spaces to life from the air and ground, his work is driven by atmosphere, precision, and movement. Rooted in a love for JDM car culture and dynamic cinematography, Mofko blends technical discipline with an intuitive eye for light, contrast, and color—transforming everyday scenes and machines into compelling visual narratives.</p>
            <p>Shooting primarily on his Sony Alpha system alongside aerial cinema platforms, his process bridges the gap between photography, filmmaking, and deliberate post-production. For Mofko, picking up the camera is more than just capturing an image—it is a constant pursuit of craft, adrenaline, and translating energy into frames that last.</p>
            <ActionLink href="/gear">See my gear</ActionLink>
          </div>
        </div>
      </div>
      <ClientWall />
      <Closing />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
    </>
  );
}
