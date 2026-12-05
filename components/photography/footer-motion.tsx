"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronUp } from "lucide-react";

const ENDINGS = ["THAT LASTS.", "WITH ATMOSPHERE.", "WITH MOVEMENT."];

export function FooterReveal({ children }: { children: ReactNode }) {
  const footer = useRef<HTMLElement>(null);

  useEffect(() => {
    const element = footer.current;
    if (!element) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const measure = () => {
      element.style.setProperty("--footer-height", `${element.offsetHeight}px`);
      element.dataset.reveal = String(!reduced.matches);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    window.addEventListener("resize", measure);
    reduced.addEventListener("change", measure);
    measure();
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      reduced.removeEventListener("change", measure);
    };
  }, []);

  return <footer ref={footer} className="editorial-footer" onFocusCapture={(event) => {
    if (footer.current?.dataset.reveal !== "true") return;
    const mainBottom = document.getElementById("main-content")?.getBoundingClientRect().bottom ?? 0;
    const targetTop = (event.target as HTMLElement).getBoundingClientRect().top;
    if (mainBottom > targetTop) window.scrollBy({ top: mainBottom - targetTop + 16, behavior: "instant" });
  }}>{children}</footer>;
}

export function FooterHeadline() {
  const heading = useRef<HTMLHeadingElement>(null);
  const [text, setText] = useState(ENDINGS[0]);

  useEffect(() => {
    const element = heading.current;
    if (!element) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let timer: ReturnType<typeof setTimeout> | undefined;
    let running = false;
    let index = 0;
    let length = ENDINGS[0].length;
    let phase: "hold" | "erase" | "pause" | "type" = "hold";
    const delay = () => phase === "hold" ? 2500 : phase === "erase" ? 45 : phase === "pause" ? 250 : 75;
    const tick = () => {
      if (phase === "hold") phase = "erase";
      if (phase === "erase") {
        length--;
        if (length === 0) phase = "pause";
      } else if (phase === "pause") {
        index = (index + 1) % ENDINGS.length;
        phase = "type";
      } else if (phase === "type") {
        length++;
        if (length === ENDINGS[index].length) phase = "hold";
      }
      setText(ENDINGS[index].slice(0, length));
      timer = setTimeout(tick, delay());
    };
    const sync = () => {
      const bounds = element.getBoundingClientRect();
      const mainBottom = document.getElementById("main-content")?.getBoundingClientRect().bottom ?? 0;
      const visible = bounds.bottom > Math.max(0, mainBottom) && bounds.top < window.innerHeight;
      const shouldRun = visible && !document.hidden && !reduced.matches;
      if (shouldRun === running && !reduced.matches) return;
      running = shouldRun;
      clearTimeout(timer);
      if (reduced.matches) {
        index = 0; length = ENDINGS[0].length; phase = "hold";
        setText(ENDINGS[0]);
      } else if (shouldRun) timer = setTimeout(tick, delay());
    };
    const observer = new IntersectionObserver(sync);
    observer.observe(element);
    window.addEventListener("scroll", sync, { passive: true });
    document.addEventListener("visibilitychange", sync);
    reduced.addEventListener("change", sync);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
      window.removeEventListener("scroll", sync);
      document.removeEventListener("visibilitychange", sync);
      reduced.removeEventListener("change", sync);
    };
  }, []);

  return (
    <h2 className="display footer-headline" ref={heading}>
      <span className="sr-only">Let’s create something that lasts.</span>
      <span aria-hidden="true">LET’S CREATE SOMETHING <span className="footer-typewriter"><span className="footer-typewriter-space">WITH ATMOSPHERE.</span><span className="footer-typewriter-text">{text}<span className="footer-caret" /></span></span></span>
    </h2>
  );
}

export function FooterBackToTop() {
  return <button type="button" className="footer-top" aria-label="Back to top" onClick={() => {
    window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    document.querySelector<HTMLElement>(".skip-link")?.focus({ preventScroll: true });
  }}><ChevronUp size={20} aria-hidden="true" /></button>;
}
