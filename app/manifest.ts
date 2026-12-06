// Lets the office be added to an iPad's (or phone's) Home Screen and open full screen, like an app.
import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Virtual Office",
    short_name: "Kantor",
    description: "A visual office for AI agents on Multica",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#FFF1F5",
    theme_color: "#FF69B4",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
