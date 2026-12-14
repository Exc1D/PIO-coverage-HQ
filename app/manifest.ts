import type { MetadataRoute } from "next";

// Lets staff add the app to their Home Screen: it opens full screen, and on
// iPhone that's what allows alerts (iOS only sends web push to installed apps).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "PIO Production",
    short_name: "PIO",
    description: "Coverage tracking for the Provincial Information Office of Camarines Norte.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f6f6f8",
    theme_color: "#fdfdff",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      // The mark sits inside the middle 55%, so the same art works when Android masks it.
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
