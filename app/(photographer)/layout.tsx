import { MotionStage } from "@/components/motion/motion-stage";
import { Analytics } from "@vercel/analytics/next";
import { PhotographerNav } from "@/components/photography/nav";
import { PhotographerFooter, PhotographerPhotoBanner } from "@/components/photography/footer";

export default function PhotographerLayout({ children }: { children: React.ReactNode }) {
  return (
    <MotionStage>
      {process.env.VERCEL && <Analytics />}
      <a className="skip-link" href="#main-content">Skip to content</a>
      <PhotographerNav />
      <main id="main-content" tabIndex={-1} className="site-main">{children}<PhotographerPhotoBanner /></main>
      <PhotographerFooter />
    </MotionStage>
  );
}
