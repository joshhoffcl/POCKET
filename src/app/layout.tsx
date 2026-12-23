import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import "./globals.css";

// Geist includes the ₱ glyph and tabular figures. Check both before changing the typeface.
const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin", "latin-ext"],
});

export const metadata: Metadata = {
  title: { default: "POCKET", template: "%s · POCKET" },
  description: "Every peso has a purpose. Track spending, save toward goals and manage money together.",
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
      <body>{children}</body>
    </html>
  );
}
