import { SectionHeader } from "@/components/photography/section-header";
import { pageMetadata } from "@/lib/photography/site";

export const metadata = pageMetadata("Gear", "The Sony cameras, lenses, stabilisers and post-production tools used by Mofko Frames.", "/gear");

const CORE_GEAR = [
  { label: "Main Camera", value: "Sony A7 IV" },
  { label: "Second Body", value: "Sony A7 IV" },
  { label: "Wide Lens", value: "17-28mm F/2.8 Di III RXD" },
  { label: "Main Lens", value: "Tamron 35-150mm f/2-2.8 DI III VXD" },
  { label: "Camera Gimbal", value: "DJI Ronin SC" },
  { label: "Drone", value: "DJI Mini 4 Pro" },
  { label: "Action", value: "Insta360 X4" },
];

const OTHER_GEAR = [
  { label: "Sony", value: "50mm - SEL 50F18F" },
];

const TOOLKIT = [
  {
    title: "Car Photography",
    items: [
      "Polarising filters for clean reflections",
      "Rig mounts for rolling shots",
      "LED light bars for dramatic accents",
    ],
  },
  {
    title: "Portrait Sessions",
    items: [
      "Portable strobe kit",
      "Collapsible scrims and reflectors",
      "Tethered capture to review live edits",
    ],
  },
  {
    title: "Video Production",
    items: [
      "Fully built camera rig",
      "DJI Ronin SC gimbal",
      "Atomos Ninja monitor/recorder",
      "Directional and lav mics for crisp audio",
    ],
  },
  {
    title: "Post-Production",
    items: [
      "DaVinci Resolve Studio",
      "Adobe Lightroom & Photoshop",
      "Custom LUT library tuned for cars and portraits",
    ],
  },
];

function GearList({ items }: { items: typeof CORE_GEAR }) {
  return (
    <dl className="gear-list">
      {items.map(({ label, value }) => (
        <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
      ))}
    </dl>
  );
}

export default function GearPage() {
  return (
    <div className="editorial-container page-shell">
      <SectionHeader title="Gear" description="The cameras and tools I use for photography, filmmaking and post-production." />
      <div className="gear-layout">
        <div>
          <section>
            <h2 className="display section-title">Core kit</h2>
            <GearList items={CORE_GEAR} />
          </section>
          <section>
            <h2 className="display section-title">Additional lenses</h2>
            <GearList items={OTHER_GEAR} />
          </section>
        </div>
        <section>
          <h2 className="display section-title">Production toolkit</h2>
          {TOOLKIT.map(({ title, items }) => (
            <div className="gear-group" key={title}>
              <h3 className="display">{title}</h3>
              <ul>{items.map((item) => <li key={item}>{item}</li>)}</ul>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
