import Link from "next/link";
import { ArrowUpRight, Instagram, Mail, Youtube } from "lucide-react";
import { BrandLogo, ContactAddress, SocialLinks } from "./editorial";
import { CONTACT_EMAIL, INSTAGRAM_URL, PRIMARY_LINKS, SITE_NAME, YOUTUBE_URL } from "@/lib/photography/site";
import { websiteHome } from "@/lib/media/public";
import { MediaImage } from "./media-image";
import { FooterBackToTop, FooterHeadline, FooterReveal } from "./footer-motion";

export async function PhotographerFooter() {
  const { signature } = await websiteHome();

  return (
    <FooterReveal>
      <div className="footer-body">
        <div className="editorial-container">
          <FooterHeadline />
          <div className="footer-layout">
            <section className="footer-column">
              <h3 className="footer-label">About</h3>
              <div className="footer-about">
                <p className="display footer-name">Mofko Frames</p>
                <p className="muted">Photography, filmmaking and visual storytelling.</p>
                <p className="muted footer-location">Sofia, Bulgaria</p>
              </div>
            </section>
            <nav aria-label="Footer" className="footer-column">
              <h3 className="footer-label">Explore</h3>
              <div className="footer-links">
                {PRIMARY_LINKS.map(({ href, label }) => <Link prefetch={false} key={href} href={href}>{label}</Link>)}
                <Link prefetch={false} href="/albums">Albums</Link>
              </div>
            </nav>
            <section className="footer-column">
              <h3 className="footer-label">Selected work</h3>
              {signature ? <Link prefetch={false} className="footer-project" href={signature.href}>
                {signature.coverImage && <MediaImage image={signature.coverImage} sizes="(min-width: 1024px) 110px, 100px" />}
                <span><span className="display footer-project-title">{signature.title}</span><span className="muted">Automotive photography</span><span className="display footer-project-action">View project <ArrowUpRight size={16} aria-hidden="true" /></span></span>
              </Link> : <Link prefetch={false} className="display footer-project-action" href="/portfolio">View portfolio <ArrowUpRight size={16} aria-hidden="true" /></Link>}
            </section>
            <section className="footer-column footer-contact">
              <h3 className="footer-label">Contact</h3>
              <p className="muted">Available for photography, filmmaking and creative collaborations worldwide.</p>
              <ContactAddress />
              <div className="footer-socials"><SocialLinks /></div>
            </section>
          </div>
          <div className="footer-bottom">
            <div className="footer-identity"><BrandLogo /><p className="footer-copyright muted">© {new Date().getFullYear()} {SITE_NAME}</p></div>
            <div className="footer-utilities">
              <a className="footer-icon" href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer" aria-label="Instagram"><Instagram size={19} aria-hidden="true" /></a>
              <a className="footer-icon" href={YOUTUBE_URL} target="_blank" rel="noopener noreferrer" aria-label="YouTube"><Youtube size={20} aria-hidden="true" /></a>
              <a className="footer-icon" href={`mailto:${CONTACT_EMAIL}`} aria-label="Email Mofko Frames"><Mail size={19} aria-hidden="true" /></a>
              <FooterBackToTop />
            </div>
          </div>
        </div>
      </div>
    </FooterReveal>
  );
}

export async function PhotographerPhotoBanner() {
  const { selectedWork } = await websiteHome();
  return (
    <>
      {selectedWork.length > 0 && <div className="footer-photo-strip" aria-label="Selected photography">
        {selectedWork.slice(0, 8).map((image) => <div className="footer-photo" key={image.src}>
          <MediaImage image={image} sizes="(min-width: 1280px) 12.5vw, (min-width: 1024px) 16.7vw, (min-width: 640px) 25vw, 33.4vw" />
        </div>)}
      </div>}
    </>
  );
}
