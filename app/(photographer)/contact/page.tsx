import { ContactForm } from "@/components/photography/contact-form";
import { ContactAddress, SocialLinks } from "@/components/photography/editorial";
import { SectionHeader } from "@/components/photography/section-header";
import { LOCATION, pageMetadata } from "@/lib/photography/site";

export const metadata = pageMetadata(
  "Contact",
  "Get in touch with Mofko Frames for photography, filmmaking, and creative collaborations worldwide.",
  "/contact",
);

export default function ContactPage() {
  return (
    <div className="editorial-container page-shell">
      <SectionHeader title="Get in touch" description="Tell me what you’re making, where it’s happening, and when you need it." />
      <div className="contact-layout">
        <section className="contact-details" aria-labelledby="contact-details">
          <h2 className="display section-title" id="contact-details">Work with <span className="accent-text">Mofko</span></h2>
          <p className="muted">Based in {LOCATION}. Available worldwide.</p>
          <ContactAddress />
          <div className="footer-socials"><SocialLinks /></div>
        </section>
        <ContactForm />
      </div>
    </div>
  );
}
