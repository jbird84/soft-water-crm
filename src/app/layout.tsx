import type { Metadata } from "next";
import { IBM_Plex_Sans } from "next/font/google";
import "./globals.css";

const plexSans = IBM_Plex_Sans({
  variable: "--font-plex-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: { default: "Soft Water Pros CRM", template: "%s · Soft Water Pros CRM" },
  robots: { index: false, follow: false },
  manifest: "/crm.webmanifest",
  appleWebApp: { capable: true, title: "SWP CRM", statusBarStyle: "default" },
  icons: { icon: "/logo.png", apple: "/crm-icon-180.png" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${plexSans.variable} h-full antialiased`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
