import type { MetadataRoute } from "next";

/** Served at /manifest.webmanifest. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Paisa Expense Tracker",
    short_name: "Paisa",
    description:
      "Track expenses, income and transfers across accounts, set monthly budgets and see where your money goes.",
    lang: "en-IN",
    start_url: "/home",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    // The light theme's page. A manifest is static JSON, so these are the
    // one place the palette is written out rather than read.
    background_color: "#ffffff",
    theme_color: "#ffffff",
    categories: ["finance", "productivity"],
    // Paisa in the phone's share sheet (installed, Android): a UPI SMS or a
    // payment app's receipt shared here opens Add Record filled in.
    // A POST, which is what can carry the picture: public/sw.js catches it.
    share_target: {
      action: "/share/receive",
      method: "POST",
      enctype: "multipart/form-data",
      params: {
        title: "title",
        text: "text",
        url: "url",
        files: [{ name: "receipt", accept: ["image/*"] }],
      },
    },
    icons: [
      {
        src: "/brand/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/brand/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/brand/icon-maskable-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/brand/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
