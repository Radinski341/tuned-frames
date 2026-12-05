import type { CSSProperties, ReactNode } from "react";
import { motionTiming } from "@/lib/motion/presets";

interface HeadlinePart {
  text: string;
  muted?: boolean;
  accent?: boolean;
}

export function HeroEntrance({ parts, children }: { parts: HeadlinePart[]; children: ReactNode }) {
  const headline = parts.map(({ text }) => text).join("");
  let characterIndex = 0;

  return (
    <section className="home-hero editorial-container">
      <div className="hero-content" style={{
        "--hero-typing-finish": `${Array.from(headline).length * motionTiming.heroLetterMs}ms`,
      } as CSSProperties}>
        <h1 className="display" aria-label={headline}>
          <span aria-hidden="true">
            {parts.map(({ text, muted, accent }) => (
              <span className={accent ? "accent-text" : muted ? "muted" : undefined} key={text}>
                {Array.from(text, (character, index) => (
                  <span
                    key={index}
                    className="hero-letter"
                    style={{ animationDelay: `${characterIndex++ * motionTiming.heroLetterMs}ms` }}
                  >{character}</span>
                ))}
              </span>
            ))}
          </span>
        </h1>
        <div className="hero-actions">{children}</div>
      </div>
    </section>
  );
}
