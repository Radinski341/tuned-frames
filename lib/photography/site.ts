import type { Metadata } from "next";

export const SITE_NAME = "Mofko Frames";
export const SITE_URL = "https://www.mofkoframes.com";
export const SITE_TITLE = "Mofko Frames — Photographer, Filmmaker & Visual Creator";
export const SITE_DESCRIPTION =
  "Mofko Frames is a photography and filmmaking portfolio based in North Macedonia and Bulgaria, working worldwide across automotive, weddings, real estate and commercial media.";
export const LOCATION = "North Macedonia & Bulgaria";
export const CONTACT_EMAIL = "mofkoframes@gmail.com";
export const INSTAGRAM_URL = "https://www.instagram.com/mofkoframes";
export const YOUTUBE_URL = "https://www.youtube.com/@MoffWizz";

export const PRIMARY_LINKS = [
  { href: "/", label: "Home" },
  { href: "/portfolio", label: "Portfolio" },
  { href: "/about", label: "About" },
  { href: "/gear", label: "Gear" },
  { href: "/contact", label: "Contact" },
];

export const CLIENTS = [
  "Green House Mountain",
  "Hestia Apartaments",
  "ArtCraft INK",
  "InkAfterInk",
  "Kamenitsa Trail",
  "HAP",
];

export const ABOUT_INTRO =
  "Mofko is a photographer, videographer, and the creative force behind Mofko Frames, operating around the world while stationed between North Macedonia and Bulgaria.";

export const ABOUT_PHOTO = {
  src: "/about-me-selica.jpg",
  width: 4000,
  height: 5333,
  alt: "Mofko looking up at the camera beside an orange car on a paved courtyard",
};

export function pageMetadata(
  title: string,
  description: string,
  pathname: string,
  image = "/mofko-social.jpg",
  imageAlt = "Nighttime portrait beside an open orange car door",
): Metadata {
  const fullTitle = pathname === "/" ? title : `${title} — ${SITE_NAME}`;
  return {
    title: { absolute: fullTitle },
    description,
    alternates: { canonical: pathname },
    openGraph: {
      title: fullTitle,
      description,
      siteName: SITE_NAME,
      type: "website",
      url: pathname,
      images: [{ url: image, alt: imageAlt }],
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
      images: [{ url: image, alt: imageAlt }],
    },
  };
}
