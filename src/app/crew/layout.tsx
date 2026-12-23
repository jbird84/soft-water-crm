import type { Metadata, Viewport } from "next";

/** The contractor app: a phone web app contractors add to their home screen. */
export const metadata: Metadata = {
  title: { default: "Soft Water Pros", template: "%s · Soft Water Pros" },
  manifest: "/crew/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Soft Water Pros", statusBarStyle: "default" },
  icons: { icon: "/crew/icon-192.png", apple: "/crew/icon-180.png" },
};

export const viewport: Viewport = {
  themeColor: "#f4f7f6",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function CrewLayout({ children }: { children: React.ReactNode }) {
  return children;
}
