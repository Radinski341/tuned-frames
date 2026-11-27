import { HeroEntrance } from "@/components/motion/hero-entrance";
import { ImageReveal } from "@/components/motion/image-reveal";
import { getGalleryBySlug } from "@/lib/photography/gallery";
import Link from "next/link";
import { AboutImage, ActionLink, ClientWall, Closing } from "@/components/photography/editorial";
import { GalleryGrid } from "@/components/photography/gallery-grid";
import { ResponsiveImage } from "@/components/photography/responsive-image";
import { getSelectedWork } from "@/lib/photography/featured";
import { ABOUT_INTRO, SITE_DESCRIPTION, SITE_TITLE, pageMetadata } from "@/lib/photography/site";

const HERO_HEADLINE = [
  { text: "HI, I’M MOFKO, " },
  { text: "SONY PHOTOGRAPHER, FILMMAKER & VISUAL CREATOR", muted: true },
  { text: " BASED IN NORTH MACEDONIA & BULGARIA — WORKING WORLDWIDE." },
];

const EDITORIAL_STATEMENT = "Driven by atmosphere, precision, and movement.";

export const revalidate = 3600;
export const metadata = pageMetadata(SITE_TITLE, SITE_DESCRIPTION, "/");

export default async function HomePage() {
  const [selectedWork, signature] = await Promise.all([getSelectedWork(), getGalleryBySlug("albums", "Car-Meet-Prilep")]);
  const automotiveCover = selectedWork.find((image) => image.src.endsWith("/cupra_1.jpg"));

  return (
    <>
      <HeroEntrance parts={HERO_HEADLINE}>
        <ActionLink href="/portfolio">View portfolio</ActionLink>
        <ActionLink href="/contact" solid>Get in touch</ActionLink>
      </HeroEntrance>

      <section className="editorial-container selected-work" aria-labelledby="selected-work">
        <h2 className="display section-title" id="selected-work" data-motion-heading>Selected work</h2>
        <GalleryGrid images={selectedWork} featured />
        <div className="work-action"><ActionLink href="/portfolio">View full portfolio</ActionLink></div>
      </section>

      {signature?.coverImage && (
        <section className="signature-project section-rule" aria-labelledby="signature-heading">
          <div className="editorial-container">
            <ImageReveal className="signature-photo" parallax="project" slide>
              <ResponsiveImage image={signature.coverImage} sizes="(min-width: 1344px) 1248px, 94vw" />
            </ImageReveal>
            <div className="signature-copy">
              <div data-motion-project-title>
                <p className="signature-category muted">Automotive photography</p>
                <h2 className="display section-title" id="signature-heading" data-motion-heading>{signature.title}</h2>
              </div>
              <ActionLink href={signature.href}>View project</ActionLink>
            </div>
          </div>
        </section>
      )}

      <section className="editorial-section section-rule">
        <div className="editorial-container split-layout">
          <Link prefetch={false} href="/portfolio#automotive" className="discipline-link">
            {automotiveCover && (
              <ImageReveal className="discipline-image" parallax="editorial" slide>
                <ResponsiveImage image={automotiveCover} sizes="(max-width: 767px) 94vw, (max-width: 1344px) 45vw, 580px" />
              </ImageReveal>
            )}
            <span className="display discipline-title">Automotive portfolio</span>
            <span className="discipline-note muted">Cars, bikes and automotive culture</span>
          </Link>
          <div className="split-copy">
            <h2 className="display section-title" data-motion-heading>Creative disciplines</h2>
            <ul className="discipline-services">
              <li>Portraits &amp; weddings</li>
              <li>Real estate &amp; aerial photography</li>
              <li>Commercial photography</li>
              <li>Filmmaking &amp; post-production</li>
            </ul>
          </div>
        </div>
      </section>

      <section className="editorial-section section-rule">
        <div className="editorial-container split-layout">
          <AboutImage slide />
          <div className="split-copy">
            <h2 className="display section-title" data-motion-heading>Behind the lens</h2>
            <div data-motion-group>
              <p className="prose-copy" data-motion-step>{ABOUT_INTRO}</p>
              <div data-motion-step><ActionLink href="/about">More about me</ActionLink></div>
            </div>
          </div>
        </div>
      </section>
      <section className="editorial-container editorial-statement">
        <p className="display">
          <span className="sr-only">{EDITORIAL_STATEMENT}</span>
          <span aria-hidden data-motion-words>{EDITORIAL_STATEMENT}</span>
        </p>
      </section>
      <ClientWall />
      <Closing />
    </>
  );
}
