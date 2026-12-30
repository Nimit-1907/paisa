import type { Metadata, Viewport } from "next";

import { ShareWorker } from "@/components/pwa/share-worker";
import { BAR, PLAIN_PAGES } from "@/lib/brand";
import { body } from "@/lib/fonts";
import { StatusBar } from "@/components/status-bar";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { SITE, siteOrigin } from "@/lib/site";
import { SPLASHES, splashHref, splashMedia } from "@/lib/splash";

import "./globals.css";

export const metadata: Metadata = {
  // Absolute URLs for the canonical links, the sitemap and the OG card are
  // resolved against this; without it Next warns and falls back to localhost.
  metadataBase: new URL(siteOrigin()),
  title: {
    default: `${SITE.name}: ${SITE.tagline}`,
    template: `%s · ${SITE.name}`,
  },
  description: SITE.description,
  applicationName: "Paisa",
  appleWebApp: {
    capable: true,
    title: "Paisa",
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      { url: "/brand/favicon-48.png", sizes: "48x48", type: "image/png" },
      { url: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/brand/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/brand/apple-touch-icon.png", sizes: "180x180" }],
  },
  // Phone numbers in amounts/notes should not become tel: links on iOS.
  formatDetection: { telephone: false },
};

/**
 * Reads the stored choice, falls back to the system, and sets the class and
 * the status bar's colour (see status-bar.tsx, which keeps it after this).
 *
 * Wrapped in try/catch because localStorage throws rather than returning null
 * in a locked-down browser, and a theme is not worth a blank page.
 */
const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem("theme")||"system";var d=t==="dark"||(t==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d);document.documentElement.style.colorScheme=d?"dark":"light";var m=document.createElement("meta");m.name="theme-color";m.setAttribute("data-status-bar","");m.content=d?"${BAR.ground.dark}":${PLAIN_PAGES}.test(location.pathname)?"${BAR.page.light}":"${BAR.ground.light}";document.head.prepend(m)}catch(e){}})()`;

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Lets the layout paint under the notch/home bar; `env(safe-area-inset-*)`
  // keeps the nav, FAB and sheets clear of them.
  viewportFit: "cover",
  // Only for a browser with scripts off: StatusBar keeps the real one.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: BAR.ground.light },
    { media: "(prefers-color-scheme: dark)", color: BAR.ground.dark },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    // The font variable lives on <html> so the `font-sans` utility (applied
    // to html in globals.css) can resolve it.
    <html lang="en" className={`${body.variable} `} suppressHydrationWarning>
      <head>
        {/*
          Written here rather than left to `metadata.manifest`, which Next
          streams into the body: Chrome only resolves <link rel="manifest">
          from inside <head>, so the streamed one leaves the app
          uninstallable, the manifest is fetchable, and the browser never
          asks for it.
        */}
        {/*
          The theme, decided before anything paints.

          next-themes ships this same logic, but it renders where the provider
          is, inside <body>, after the element carrying the background
          colour. Running it here makes the first paint already the right
          theme rather than a white flash corrected a moment later. The
          provider re-applies the same value afterwards, which is a no-op.

          Passed as a text child rather than as raw inner HTML: React writes a
          script's children out unescaped, so no HTML sink is involved.
        */}
        <script>{THEME_SCRIPT}</script>

        <link rel="manifest" href="/manifest.webmanifest" />

        {/*
          iOS launch screens. Safari matches on exact device dimensions, so
          each size needs its own link; the images are generated rather than
          committed. Without them an installed app opens on a white gap.
        */}
        {SPLASHES.map((splash) => (
          <link
            key={splashHref(splash)}
            rel="apple-touch-startup-image"
            media={splashMedia(splash)}
            href={splashHref(splash)}
          />
        ))}
      </head>
      <body className="antialiased">
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          {children}
          {/* Above the dock, where the thumb already is. */}
          <Toaster
            position="bottom-center"
            offset={{ bottom: "calc(5.75rem + env(safe-area-inset-bottom))" }}
            mobileOffset={{
              bottom: "calc(5.75rem + env(safe-area-inset-bottom))",
              left: "1rem",
              right: "1rem",
            }}
          />
          <StatusBar />
          <ShareWorker />
        </ThemeProvider>
      </body>
    </html>
  );
}
