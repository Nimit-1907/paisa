import { ImageResponse } from "next/og";

import { MarkSvg } from "@/components/shared/brand-mark";
import { BRAND } from "@/lib/brand";
import { SITE } from "@/lib/site";

export const alt = `${SITE.name}: ${SITE.tagline}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/**
 * The card a shared link shows.
 *
 * Drawn here rather than shipped as a PNG so the words stay in one place with
 * the rest of the copy, and built from system fonts only, fetching a webfont
 * at build time makes the build need the network to succeed.
 */
export default function OpengraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "80px",
        // The dark theme's own page and text. Hexes because this is
        // rendered at the edge, where no stylesheet exists.
        background: "#0e0c15",
        color: "#f2f0f7",
        fontFamily: "sans-serif",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
        <MarkSvg size={72} fill={BRAND.fill} on={BRAND.on} />
        <div style={{ fontSize: 40, fontWeight: 600, letterSpacing: -1 }}>
          {SITE.name}
        </div>
      </div>

      <div
        style={{
          marginTop: 48,
          fontSize: 76,
          fontWeight: 700,
          letterSpacing: -2,
          lineHeight: 1.05,
        }}
      >
        Know where your money goes.
      </div>

      <div
        style={{
          marginTop: 28,
          fontSize: 32,
          color: "#a9a3ba",
          maxWidth: 900,
          lineHeight: 1.3,
        }}
      >
        Log a spend in seconds. Set a budget per category. See where your money
        goes.
      </div>
    </div>,
    size,
  );
}
