import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import "./globals.css";

// Geist includes the ₱ glyph and tabular figures. Check both before changing the typeface.
const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin", "latin-ext"],
});

const description = "Every peso has a purpose.";

// The picture for shared links is `opengraph-image.png`. Vercel supplies the address in front of it.
export const metadata: Metadata = {
  title: { default: "POCKET", template: "%s · POCKET" },
  description,
  applicationName: "POCKET",
  icons: { icon: { url: "/brand/pocket-mark.svg", type: "image/svg+xml", sizes: "any" }, apple: "/icons/apple-icon.png" },
  openGraph: { type: "website", siteName: "POCKET", title: "POCKET", description, locale: "en_PH" },
  twitter: { card: "summary_large_image" },
  appleWebApp: { capable: true, title: "POCKET", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f7f7" },
    { media: "(prefers-color-scheme: dark)", color: "#0e0e0e" },
  ],
  viewportFit: "cover",
};

// Runs before first paint so a dark theme never flashes light. `ThemeToggle` writes the saved choice.
const themeScript = `(function(){var m=matchMedia("(prefers-color-scheme: dark)");function apply(){var t;try{t=localStorage.getItem("pocket-theme")}catch(e){}document.documentElement.classList.toggle("dark",t?t==="dark":m.matches)}apply();m.addEventListener("change",apply)})()`;

// Chrome may offer to install the app before React runs. The section in Settings uses this.
const installScript = `addEventListener("beforeinstallprompt",function(e){window.pocketInstall=e;dispatchEvent(new Event("pocket-install"))})`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-PH" className={`${geistSans.variable} antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `${themeScript};${installScript}` }} />
      </head>
      {/* Extensions such as Grammarly add attributes to the body before React runs. */}
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
