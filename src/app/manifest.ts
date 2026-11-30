import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "FamDocs",
    short_name: "FamDocs",
    description: "Encrypted family document vault",
    start_url: "/",
    scope: "/",
    display: "standalone",
    theme_color: "#1b2a4e",
    background_color: "#ffffff",
    // Icons are full-bleed blue with the glyph inside the safe zone, so they serve as "any" and "maskable".
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
