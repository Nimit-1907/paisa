import { ImageResponse } from "next/og";

import { MarkSvg } from "@/components/shared/brand-mark";
import { BRAND } from "@/lib/brand";
import { isKnownSplash } from "@/lib/splash";

/**
 * One iOS launch screen, at the size that was asked for.
 *
 * The same mark and wordmark as the app icon on the app's own background, so
 * the moment between tapping the icon and the first screen looks like part of
 * the app rather than a gap in it. Sizes are checked against the list this
 * app actually links to: an open image generator is a way to spend somebody
 * else's CPU.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const width = Number(params.get("w"));
  const height = Number(params.get("h"));

  if (!isKnownSplash(width, height)) {
    return new Response("Unknown size", { status: 404 });
  }

  const unit = Math.round(width / 6);

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: unit / 3,
        // The light theme's page, written out: this is rendered at the
        // edge, where no stylesheet exists. It was still slate.
        background: "#ffffff",
        fontFamily: "sans-serif",
      }}
    >
      <MarkSvg size={unit} fill={BRAND.fill} on={BRAND.on} />

      <div
        style={{
          fontSize: unit / 3,
          fontWeight: 600,
          letterSpacing: -1,
          color: "#16131f",
        }}
      >
        Paisa
      </div>
    </div>,
    { width, height },
  );
}
