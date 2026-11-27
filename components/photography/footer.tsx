import Link from "next/link";
import { BrandLogo, ContactAddress, SocialLinks } from "./editorial";
import { LOCATION, PRIMARY_LINKS, SITE_NAME } from "@/lib/photography/site";

export function PhotographerFooter() {
  return (
    <footer className="editorial-footer section-rule">
      <div className="editorial-container">
        <div className="footer-layout" data-motion-group>
          <div data-motion-step>
            <BrandLogo />
            <p className="muted">Photography, filmmaking and visual storytelling.</p>
          </div>
          <nav aria-label="Footer" className="footer-links" data-motion-step>
            {PRIMARY_LINKS.map(({ href, label }) => <Link prefetch={false} key={href} href={href}>{label}</Link>)}
            <Link prefetch={false} href="/albums">Albums</Link>
            <Link prefetch={false} href="/gear">Gear</Link>
          </nav>
          <div className="footer-contact" data-motion-step>
            <ContactAddress />
            <p className="muted">{LOCATION}</p>
            <div className="footer-socials"><SocialLinks /></div>
          </div>
        </div>
        <p className="footer-copyright muted">© {new Date().getFullYear()} {SITE_NAME}</p>
      </div>
    </footer>
  );
}
