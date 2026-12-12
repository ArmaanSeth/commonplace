import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Commonplace",
    short_name: "Commonplace",
    description: "Your personal word catalogue and quiz",
    start_url: "/",
    display: "standalone",
    background_color: "#f7f5f8",
    theme_color: "#f7f5f8",
    icons: [
      { src: "/icons/192", sizes: "192x192", type: "image/png" },
      { src: "/icons/512", sizes: "512x512", type: "image/png" },
    ],
  };
}
