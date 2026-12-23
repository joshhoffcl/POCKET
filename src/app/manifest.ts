import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "POCKET",
    short_name: "POCKET",
    description: "Every peso has a purpose.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: "#F3FAF5",
    theme_color: "#153B2E",
    categories: ["finance"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
