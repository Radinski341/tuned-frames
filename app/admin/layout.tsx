import type { Metadata } from "next";
import "./admin.css";

export const metadata: Metadata = {
  title: "Mofko Frames Studio",
  robots: { index: false, follow: false, noarchive: true },
};
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <div className="studio">{children}</div>;
}
