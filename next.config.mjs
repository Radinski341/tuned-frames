import rehypePrism from "@mapbox/rehype-prism";
import nextMDX from "@next/mdx";
import remarkGfm from "remark-gfm";
import { mediaCdnOrigin } from "./lib/media/cdn.mjs";

const cdn = mediaCdnOrigin(process.env.MEDIA_CDN_BASE_URL);
const privateHeaders = [
  { key: "Cache-Control", value: "private, no-store, max-age=0, must-revalidate" },
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
  { key: "Referrer-Policy", value: "no-referrer" },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    remotePatterns: cdn ? [{ protocol: "https", hostname: new URL(cdn).hostname, port: "", pathname: "/public/images/**", search: "" }] : [],
    localPatterns: ["/*", "/albums/**", "/events/**", "/mofko-media/**", "/logos/**"].map((pathname) => ({ pathname, search: "" })),
  },
  async headers() {
    return [{
      source: "/admin/:path*", headers: privateHeaders,
    }, {
      source: "/api/admin/:path*", headers: privateHeaders,
    }, {
      source: "/mofko-media/:path*",
      headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=86400" }],
    }];
  },
  pageExtensions: ["ts", "tsx", "mdx"],
};

const withMDX = nextMDX({
  extension: /\.mdx?$/,
  options: {
    remarkPlugins: [remarkGfm],
    rehypePlugins: [rehypePrism],
  },
});

export default withMDX(nextConfig);
