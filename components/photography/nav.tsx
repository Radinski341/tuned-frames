"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { Moon, Sun } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { BrandLogo, SocialLinks } from "./editorial";
import { PRIMARY_LINKS } from "@/lib/photography/site";
import { useModal } from "./use-modal";
import { gsap, useGSAP } from "@/lib/motion/gsap";
import { motionEase, motionQueries, motionTiming } from "@/lib/motion/presets";

function ThemeSwitch() {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <button
      type="button" className="icon-control theme-switch" aria-label="Toggle light and dark theme"
      onClick={() => setTheme(resolvedTheme === "light" ? "dark" : "light")}
    >
      <Sun aria-hidden size={18} className="theme-sun" />
      <Moon aria-hidden size={18} className="theme-moon" />
    </button>
  );
}

function ThemeRail() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => { setMounted(true); }, []);

  return (
    <div className="home-rail theme-rail" role="group" aria-label="Color theme">
      <button type="button" className="theme-option" data-theme-option="dark" aria-pressed={mounted && resolvedTheme === "dark"} onClick={() => setTheme("dark")}>
        Dark <Moon aria-hidden size={12} fill="currentColor" />
      </button>
      <button type="button" className="theme-option" data-theme-option="light" aria-pressed={mounted && resolvedTheme === "light"} onClick={() => setTheme("light")}>
        Light <Sun aria-hidden size={12} />
      </button>
    </div>
  );
}

export function PhotographerNav() {
  const pathname = usePathname();
  const home = pathname === "/";
  const { ref: dialog, isOpen, open, close, afterClose } = useModal();
  const trigger = useRef<HTMLButtonElement>(null);
  const menuTimeline = useRef<gsap.core.Timeline | null>(null);

  useGSAP(() => {
    const overlay = dialog.current;
    if (!isOpen || !overlay) return;
    const media = gsap.matchMedia();
    media.add(motionQueries.allowed, () => {
      const panel = overlay.querySelector(".menu-inner");
      if (!panel) return;
      const timeline = gsap.timeline({ defaults: { ease: motionEase.reveal } });
      menuTimeline.current = timeline;
      timeline
        .from(overlay, { "--menu-backdrop-opacity": 0, duration: motionTiming.menu }, 0)
        .fromTo(panel, { clipPath: "inset(0 0 100% 0)" }, {
          clipPath: "inset(0 0 0% 0)", duration: motionTiming.menu, ease: motionEase.overlay,
        }, 0)
        .from(overlay.querySelectorAll(".mobile-nav a"), {
          y: 16, opacity: .35, duration: motionTiming.menuItem, stagger: motionTiming.menuStagger,
        }, .17)
        .from(overlay.querySelectorAll(".menu-extras a"), {
          y: 8, opacity: .45, duration: .29, stagger: .04,
        }, .36);
      return () => {
        if (timeline.reversed()) close();
        menuTimeline.current = null;
      };
    });
    return () => media.revert();
  }, { scope: dialog, dependencies: [isOpen, close], revertOnUpdate: true });

  function closeAnimated() {
    const timeline = menuTimeline.current;
    if (!timeline || timeline.time() < .02) {
      close();
      return;
    }
    timeline.eventCallback("onReverseComplete", close).timeScale(motionTiming.closeRate).reverse();
  }

  useEffect(() => { close(); }, [pathname, close]);
  useEffect(() => {
    const breakpoints = [window.matchMedia("(min-width: 56rem)"), window.matchMedia("(min-width: 80rem)")];
    const closeWhenTriggerIsHidden = () => {
      if (trigger.current && getComputedStyle(trigger.current).display === "none") close();
    };
    breakpoints.forEach((breakpoint) => breakpoint.addEventListener("change", closeWhenTriggerIsHidden));
    return () => breakpoints.forEach((breakpoint) => breakpoint.removeEventListener("change", closeWhenTriggerIsHidden));
  }, [close]);

  const links = PRIMARY_LINKS.map(({ href, label }) => {
    const current = href === pathname;
    const withinPortfolio = href === "/portfolio" && /^\/(portfolio|albums|events)(\/|$)/.test(pathname);
    return { href, label, active: current || withinPortfolio, current };
  });

  return (
    <header className={home ? "site-header site-header-home" : "site-header"}>
      <div className="editorial-container header-layout">
        <BrandLogo header />
        <nav className="desktop-nav" aria-label="Primary">
          {links.map(({ href, label, active, current }) => (
            <Link prefetch={false} key={href} href={href} data-active={active} aria-current={current ? "page" : undefined}>{label}</Link>
          ))}
        </nav>
        <div className="header-tools">
          <ThemeSwitch />
          <button
            ref={trigger} type="button" className="icon-control menu-trigger" aria-label="Open menu"
            aria-haspopup="dialog" aria-controls="mobile-menu" aria-expanded={isOpen}
            onClick={() => open(trigger.current)}
          ><span className="menu-glyph" aria-hidden /></button>
        </div>
      </div>
      {home && (
        <>
          <ThemeRail />
          <nav className="home-rail social-rail" aria-label="Social media">
            <SocialLinks icons />
          </nav>
        </>
      )}
      <dialog ref={dialog} id="mobile-menu" className="menu-dialog" aria-labelledby="mobile-menu-title" onClose={afterClose}
        onCancel={(event) => { event.preventDefault(); closeAnimated(); }}>
        <div className="menu-inner">
          <h2 id="mobile-menu-title" className="sr-only">Site navigation</h2>
          <div className="menu-top">
            <BrandLogo />
            <button type="button" className="icon-control menu-cancel" aria-label="Close menu" onClick={closeAnimated} autoFocus>
              <span className="menu-glyph" aria-hidden />
            </button>
          </div>
          <nav className="mobile-nav" aria-label="Primary">
            {links.map(({ href, label, active, current }) => (
              <Link prefetch={false} key={href} href={href} data-active={active} aria-current={current ? "page" : undefined} onClick={close}>{label}</Link>
            ))}
          </nav>
          <div className="menu-extras">
            <Link prefetch={false} href="/albums" onClick={close}>Albums</Link>
            <Link prefetch={false} href="/gear" onClick={close}>Gear</Link>
            <SocialLinks />
          </div>
        </div>
      </dialog>
    </header>
  );
}
