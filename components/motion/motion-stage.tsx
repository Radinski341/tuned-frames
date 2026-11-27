"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useSyncExternalStore, useRef, type ReactNode } from "react";
import { useHomePhotoReveal } from "./use-home-photo-reveal";
import { motionQueries } from "@/lib/motion/presets";

const MotionRuntime = dynamic(() => import("./motion-runtime").catch(() => () => null), { ssr: false });

function subscribe(onChange: () => void) {
  const query = window.matchMedia(motionQueries.reduced);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

export function MotionStage({ children }: { children: ReactNode }) {
  const scope = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  useHomePhotoReveal(scope, pathname === "/");
  const reduced = useSyncExternalStore(subscribe, () => window.matchMedia(motionQueries.reduced).matches, () => true);

  return (
    <div className="editorial-site" ref={scope}>
      {children}
      {!reduced && <MotionRuntime scope={scope} pathname={pathname} />}
    </div>
  );
}
