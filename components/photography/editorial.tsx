import Image from "next/image";
import { Instagram, Youtube } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ImageReveal } from "@/components/motion/image-reveal";
import { MediaImage } from "./media-image";
import type { GalleryImage } from "@/lib/photography/gallery";
import { CLIENTS, CONTACT_EMAIL, INSTAGRAM_URL, YOUTUBE_URL } from "@/lib/photography/site";

export function BrandLogo({ header = false }: { header?: boolean }) {
  return (
    <Link prefetch={false} href="/" className="brand-logo" aria-label="Mofko Frames home">
      <picture>
        <source type="image/webp" srcSet="/mofko-logo-88.webp 88w, /mofko-logo-176.webp 176w" sizes={header ? "(min-width: 896px) 83px, 63px" : "(min-width: 1400px) 59px, 54px"} />
        <Image src="/Logo.svg" width={2525} height={3041} alt="" unoptimized loading="eager" />
      </picture>
    </Link>
  );
}

export function ActionLink({ href, solid, children }: { href: string; solid?: boolean; children: ReactNode }) {
  return <Link prefetch={false} href={href} className={solid ? "action action-solid" : "action"}>{children}</Link>;
}

export function SocialLinks({ icons = false }: { icons?: boolean }) {
  return (
    <>
      <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer">{icons && <Instagram aria-hidden size={16} />}Instagram</a>
      <a href={YOUTUBE_URL} target="_blank" rel="noopener noreferrer">{icons && <Youtube aria-hidden size={16} />}YouTube</a>
    </>
  );
}

export function ContactAddress() {
  return <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>;
}

export function AboutImage({ image, priority = false, slide = false }: { image: GalleryImage; priority?: boolean; slide?: boolean }) {
  return (
    <ImageReveal className="about-photo" parallax="editorial" slide={slide}>
      <MediaImage
        image={image}
        sizes="(max-width: 767px) calc(100vw - 32px), (max-width: 1320px) 43vw, 520px"
        priority={priority}
      />
    </ImageReveal>
  );
}

export function ClientWall() {
  return (
    <section className="editorial-section section-rule" aria-labelledby="client-heading">
      <div className="editorial-container">
        <h2 className="display section-title" id="client-heading" data-motion-heading>Selected clients</h2>
        <ul className="client-wall" data-motion-group>
          {CLIENTS.map((client) => <li className="display" key={client} data-motion-step>{client}</li>)}
        </ul>
      </div>
    </section>
  );
}

export function Closing() {
  return (
    <section className="closing section-rule" aria-labelledby="closing-heading">
      <div className="editorial-container closing-layout" data-motion-group>
        <div>
          <h2 className="display section-title" id="closing-heading" data-motion-heading>Let’s create something that lasts.</h2>
          <p className="muted" data-motion-step>Available for photography, filmmaking and creative collaborations worldwide.</p>
        </div>
        <div data-motion-step><ActionLink href="/contact" solid>Get in touch</ActionLink></div>
      </div>
    </section>
  );
}
